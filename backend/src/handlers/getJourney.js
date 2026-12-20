import {
  getJourneyRecord,
  getRiskHistoryByJourney,
} from '../services/dynamodbService.js';
import { requireAuth } from '../utils/auth.js';
import { logger } from '../utils/logger.js';
import { badRequest, getPathParam, notFound, ok, serverError } from '../utils/response.js';

export async function handler(event) {
  try {
    const { user, errorResponse } = requireAuth(event);
    if (errorResponse) return errorResponse;

    const journeyId = getPathParam(event, 'journeyId');
    if (!journeyId) return badRequest('journeyId path parameter is required.');

    // Strictly scoped to verified authenticated user.sub
    const journey = await getJourneyRecord(user.sub, journeyId);
    if (!journey) return notFound(`Journey "${journeyId}" was not found.`);

    const history = await getRiskHistoryByJourney(journey.journeyId, 25);

    return ok({
      ...journey,
      riskHistory: history,
    });
  } catch (err) {
    logger.error('getJourney failed', { error: err.message });
    return serverError('Unable to retrieve journey.');
  }
}
