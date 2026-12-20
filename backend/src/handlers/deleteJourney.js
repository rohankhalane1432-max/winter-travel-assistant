import {
  deleteJourneyRecord,
  getJourneyRecord,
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

    const existing = await getJourneyRecord(user.sub, journeyId);
    if (!existing) return notFound(`Journey "${journeyId}" was not found.`);

    await deleteJourneyRecord(user.sub, existing.journeyId);

    logger.info('Deleted journey', {
      journeyId: existing.journeyId,
      userId: user.sub,
    });

    return ok({ deleted: true, journeyId: existing.journeyId });
  } catch (err) {
    logger.error('deleteJourney failed', { error: err.message });
    return serverError('Unable to delete journey.');
  }
}
