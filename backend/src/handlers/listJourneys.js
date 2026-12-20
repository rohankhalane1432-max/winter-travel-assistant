import {
  getRiskHistoryByJourney,
  listJourneysByUser,
} from '../services/dynamodbService.js';
import { requireAuth } from '../utils/auth.js';
import { logger } from '../utils/logger.js';
import { getQueryParam, ok, serverError } from '../utils/response.js';

export async function handler(event) {
  try {
    const { user, errorResponse } = requireAuth(event);
    if (errorResponse) return errorResponse;

    const status = getQueryParam(event, 'status', 'ALL');
    const riskLevel = getQueryParam(event, 'riskLevel', 'ALL')?.toUpperCase();
    const search = (getQueryParam(event, 'search', '') || '').trim().toLowerCase();
    const includeHistory = getQueryParam(event, 'includeHistory', 'false') === 'true';

    // Always scoped strictly to authenticated Cognito sub (user.sub)
    let journeys = await listJourneysByUser(user.sub, { status });

    if (riskLevel && riskLevel !== 'ALL') {
      journeys = journeys.filter(
        (j) => (j.currentRiskLevel || j.lastRiskResult?.riskLevel || 'UNKNOWN').toUpperCase() === riskLevel
      );
    }

    if (search) {
      journeys = journeys.filter((j) =>
        [
          j.journeyId,
          j.sourceStation,
          j.destinationStation,
          j.connectingStation,
          j.firstTrainNumber,
          j.firstTrainName,
          j.connectingTrainNumber,
          j.connectingTrainName,
          j.journeyDate,
        ]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(search))
      );
    }

    if (includeHistory) {
      journeys = await Promise.all(
        journeys.map(async (j) => ({
          ...j,
          riskHistory: await getRiskHistoryByJourney(j.journeyId, 20),
        }))
      );
    }

    const lastSuccessfulUpdateAt = journeys.reduce((latest, j) => {
      const ts = j.lastSuccessfulUpdateAt || j.lastTrainStatus?.lastSuccessfulUpdateAt || null;
      if (!ts) return latest;
      return !latest || ts > latest ? ts : latest;
    }, null);

    const summary = {
      total: journeys.length,
      active: journeys.filter((j) => j.status === 'ACTIVE').length,
      low: journeys.filter((j) => (j.currentRiskLevel || 'UNKNOWN') === 'LOW').length,
      medium: journeys.filter((j) => (j.currentRiskLevel || 'UNKNOWN') === 'MEDIUM').length,
      high: journeys.filter((j) => (j.currentRiskLevel || 'UNKNOWN') === 'HIGH').length,
      unknown: journeys.filter((j) => (j.currentRiskLevel || 'UNKNOWN') === 'UNKNOWN').length,
      delayedTrains: journeys.filter(
        (j) => (j.lastRiskResult?.firstTrainDelayMinutes || 0) >= 15
      ).length,
      lastSuccessfulUpdateAt,
    };

    return ok(journeys, { summary });
  } catch (err) {
    logger.error('listJourneys failed', { error: err.message });
    return serverError('Unable to list journeys.');
  }
}
