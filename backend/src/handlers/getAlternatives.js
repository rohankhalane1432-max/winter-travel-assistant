import { getConfig } from '../config/index.js';
import { calculateConnectionRisk } from '../riskEngine/riskCalculator.js';
import { findAlternativeConnections } from '../services/alternativeService.js';
import { getJourneyRecord } from '../services/dynamodbService.js';
import { getJourneyTrainStatuses } from '../services/trainDataService.js';
import { requireAuth } from '../utils/auth.js';
import { logger } from '../utils/logger.js';
import { badRequest, getPathParam, notFound, ok, serverError } from '../utils/response.js';

export async function handler(event) {
  try {
    const { user, errorResponse } = requireAuth(event);
    if (errorResponse) return errorResponse;

    const journeyId = getPathParam(event, 'journeyId');
    if (!journeyId) return badRequest('journeyId path parameter is required.');

    const journey = await getJourneyRecord(user.sub, journeyId);
    if (!journey) return notFound(`Journey "${journeyId}" was not found.`);

    const config = getConfig();
    const trainStatus = await getJourneyTrainStatuses(journey);
    const currentRisk = calculateConnectionRisk(journey, trainStatus, config.riskThresholds);
    const alternatives = await findAlternativeConnections(
      journey,
      trainStatus.firstTrain,
      currentRisk
    );

    return ok({
      journey,
      currentRisk,
      trainStatus,
      alternatives,
    });
  } catch (err) {
    logger.error('getAlternatives failed', { error: err.message });
    return serverError('Unable to fetch alternative connections.');
  }
}
