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
import { requireAuth } from '../utils/auth.js';
import { logger } from '../utils/logger.js';
import { badRequest, getPathParam, notFound, ok, parseBody, serverError } from '../utils/response.js';
import { sanitizeJourneyInput, validateJourneyInput } from '../utils/validation.js';

export async function handler(event) {
  try {
    const { user, errorResponse } = requireAuth(event);
    if (errorResponse) return errorResponse;

    const journeyId = getPathParam(event, 'journeyId');
    if (!journeyId) return badRequest('journeyId path parameter is required.');

    const { data: body, error: parseErr } = parseBody(event);
    if (parseErr) return badRequest(parseErr);

    const existing = await getJourneyRecord(user.sub, journeyId);
    if (!existing) return notFound(`Journey "${journeyId}" was not found.`);

    const { userId: _ignoredUid, passengerId: _ignoredPid, ...safeBody } = body;
    const validation = validateJourneyInput(safeBody, { partial: true });
    if (!validation.valid) {
      return badRequest('Invalid update fields.', validation.errors);
    }

    const clean = sanitizeJourneyInput(safeBody);
    delete clean.userId;
    const merged = { ...existing, ...clean };

    const fullCheck = validateJourneyInput(merged);
    if (!fullCheck.valid) {
      return badRequest('Updated journey configuration is invalid.', fullCheck.errors);
    }

    const config = getConfig();
    const trainStatus = await getJourneyTrainStatuses(merged);
    const riskResult = calculateConnectionRisk(merged, trainStatus, config.riskThresholds);
    const aiExplanation = await generateRiskExplanation(merged, riskResult, trainStatus);
    const previousRiskLevel = existing.currentRiskLevel || 'UNKNOWN';
    const nowIso = new Date().toISOString();

    const updated = await updateJourneyRecord(user.sub, existing.journeyId, {
      ...clean,
      currentRiskLevel: riskResult.riskLevel,
      dataSource: riskResult.dataSource,
      sourceLabel: trainStatus.sourceLabel,
      lastEvaluatedAt: nowIso,
      lastSuccessfulUpdateAt: trainStatus.lastSuccessfulUpdateAt || existing.lastSuccessfulUpdateAt || null,
      lastTrainStatus: trainStatus,
      lastRiskResult: riskResult,
      lastAiExplanation: aiExplanation,
    });

    await recordRiskHistoryEntry({
      journeyId: existing.journeyId,
      userId: user.sub,
      recordedAt: nowIso,
      previousRiskLevel,
      riskLevel: riskResult.riskLevel,
      firstTrainDelayMinutes: riskResult.firstTrainDelayMinutes,
      connectingTrainDelayMinutes: riskResult.connectingTrainDelayMinutes,
      availableTransferMinutes: riskResult.availableTransferMinutes,
      dataSource: riskResult.dataSource,
      triggerSource: 'JOURNEY_UPDATED',
      note: `Journey details updated. ${riskResult.explanation}`,
    });

    if (isRiskWorsening(previousRiskLevel, riskResult.riskLevel)) {
      await dispatchRiskTransitionAlert({
        journey: updated,
        previousRiskLevel,
        riskResult,
        dataSource: riskResult.dataSource,
      });
    }

    return ok(updated);
  } catch (err) {
    logger.error('updateJourney failed', { error: err.message });
    return serverError('Unable to update journey.');
  }
}
