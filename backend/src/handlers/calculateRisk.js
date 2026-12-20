import { getConfig } from '../config/index.js';
import { calculateConnectionRisk, isRiskWorsening } from '../riskEngine/riskCalculator.js';
import { generateRiskExplanation } from '../services/bedrockService.js';
import {
  getJourneyRecord,
  recordRiskHistoryEntry,
  updateJourneyRecord,
} from '../services/dynamodbService.js';
import { dispatchRiskTransitionAlert } from '../services/snsService.js';
import { getJourneyTrainStatuses } from '../services/trainDataService.js';
import { assessJourneyAgainstTrainInfo } from '../services/trainInfoService.js';
import { requireAuth } from '../utils/auth.js';
import { logger } from '../utils/logger.js';
import { badRequest, getPathParam, notFound, ok, parseBody, serverError } from '../utils/response.js';
import { validateJourneyInput } from '../utils/validation.js';

export async function handler(event) {
  try {
    const { user, errorResponse } = requireAuth(event);
    if (errorResponse) return errorResponse;

    const { data: body, error: parseErr } = parseBody(event);
    if (parseErr) return badRequest(parseErr);

    const pathJourneyId = getPathParam(event, 'journeyId');
    const journeyId = pathJourneyId || body.journeyId;
    const config = getConfig();
    const customThresholds = body.thresholds || config.riskThresholds;
    const skipCache = Boolean(body.skipCache);

    if (journeyId) {
      const journey = await getJourneyRecord(user.sub, journeyId);
      if (!journey) return notFound(`Journey "${journeyId}" was not found.`);

      const previousRiskLevel = journey.currentRiskLevel || 'UNKNOWN';
      const trainStatus = await getJourneyTrainStatuses(journey, { skipCache });
      const riskResult = {
        ...calculateConnectionRisk(journey, trainStatus, customThresholds),
        datasetAssessment: assessJourneyAgainstTrainInfo(journey),
      };
      const aiExplanation = await generateRiskExplanation(journey, riskResult, trainStatus);
      const nowIso = new Date().toISOString();

      const updatedJourney = await updateJourneyRecord(user.sub, journey.journeyId, {
        currentRiskLevel: riskResult.riskLevel,
        dataSource: riskResult.dataSource,
        sourceLabel: trainStatus.sourceLabel,
        lastEvaluatedAt: nowIso,
        lastSuccessfulUpdateAt: trainStatus.lastSuccessfulUpdateAt || journey.lastSuccessfulUpdateAt || null,
        lastTrainStatus: trainStatus,
        lastRiskResult: riskResult,
        lastAiExplanation: aiExplanation,
      });

      const riskChanged = previousRiskLevel !== riskResult.riskLevel;
      await recordRiskHistoryEntry({
        journeyId: journey.journeyId,
        userId: user.sub,
        recordedAt: nowIso,
        previousRiskLevel,
        riskLevel: riskResult.riskLevel,
        firstTrainDelayMinutes: riskResult.firstTrainDelayMinutes,
        connectingTrainDelayMinutes: riskResult.connectingTrainDelayMinutes,
        availableTransferMinutes: riskResult.availableTransferMinutes,
        dataSource: riskResult.dataSource,
        triggerSource: skipCache ? 'MANUAL_REFRESH' : 'MANUAL_ANALYSIS',
        note: riskChanged
          ? `Manual analysis detected transition ${previousRiskLevel} → ${riskResult.riskLevel}.`
          : riskResult.explanation,
      });

      let alert = null;
      if (isRiskWorsening(previousRiskLevel, riskResult.riskLevel)) {
        alert = await dispatchRiskTransitionAlert({
          journey: updatedJourney,
          previousRiskLevel,
          riskResult,
          dataSource: riskResult.dataSource,
        });
      }

      return ok({
        journey: updatedJourney,
        trainStatus,
        riskResult,
        aiExplanation,
        riskTransition: {
          previousRiskLevel,
          newRiskLevel: riskResult.riskLevel,
          changed: riskChanged,
          worsened: isRiskWorsening(previousRiskLevel, riskResult.riskLevel),
          alert,
        },
      });
    }

    const validation = validateJourneyInput(body);
    if (!validation.valid) {
      return badRequest('Invalid input for risk calculation.', validation.errors);
    }

    const trainStatus =
      body.trainStatusOverride || (await getJourneyTrainStatuses(body, { skipCache }));
    const riskResult = {
      ...calculateConnectionRisk(body, trainStatus, customThresholds),
      datasetAssessment: assessJourneyAgainstTrainInfo(body),
    };
    const aiExplanation = await generateRiskExplanation(body, riskResult, trainStatus);

    return ok({
      journey: body,
      trainStatus,
      riskResult,
      aiExplanation,
    });
  } catch (err) {
    logger.error('calculateRisk failed', { error: err.message });
    if (err.message?.startsWith('Invalid ')) return badRequest(err.message);
    return serverError('Unable to calculate connection risk.');
  }
}
