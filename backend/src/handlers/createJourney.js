import { getConfig } from '../config/index.js';
import { calculateConnectionRisk, isRiskWorsening } from '../riskEngine/riskCalculator.js';
import { generateRiskExplanation } from '../services/bedrockService.js';
import {
  createJourneyRecord,
  recordRiskHistoryEntry,
} from '../services/dynamodbService.js';
import { dispatchRiskTransitionAlert } from '../services/snsService.js';
import { getJourneyTrainStatuses } from '../services/trainDataService.js';
import { assessJourneyAgainstTrainInfo } from '../services/trainInfoService.js';
import { requireAuth } from '../utils/auth.js';
import { logger } from '../utils/logger.js';
import { badRequest, created, parseBody, serverError } from '../utils/response.js';
import { sanitizeJourneyInput, validateJourneyInput } from '../utils/validation.js';

export async function handler(event) {
  try {
    const { user, errorResponse } = requireAuth(event);
    if (errorResponse) return errorResponse;

    const { data: body, error: parseErr } = parseBody(event);
    if (parseErr) return badRequest(parseErr);

    // Strip any client-supplied ownership fields — userId ALWAYS comes from verified JWT sub
    const { userId: _ignoredUserId, passengerId: _ignoredPid, ...safeBody } = body;

    const validation = validateJourneyInput(safeBody);
    if (!validation.valid) {
      return badRequest('Invalid journey details.', validation.errors);
    }

    const config = getConfig();
    const clean = sanitizeJourneyInput(safeBody);
    clean.userId = user.sub;
    clean.timezone = clean.timezone || config.defaultTimezone;
    clean.status = clean.status || 'ACTIVE';

    const trainStatus = await getJourneyTrainStatuses(clean);
    const riskResult = {
      ...calculateConnectionRisk(clean, trainStatus, config.riskThresholds),
      datasetAssessment: assessJourneyAgainstTrainInfo(clean),
    };
    const aiExplanation = await generateRiskExplanation(clean, riskResult, trainStatus);

    const nowIso = new Date().toISOString();
    const saved = await createJourneyRecord({
      ...clean,
      currentRiskLevel: riskResult.riskLevel,
      dataSource: riskResult.dataSource,
      sourceLabel: trainStatus.sourceLabel,
      lastEvaluatedAt: nowIso,
      lastSuccessfulUpdateAt: trainStatus.lastSuccessfulUpdateAt || null,
      lastTrainStatus: trainStatus,
      lastRiskResult: riskResult,
      lastAiExplanation: aiExplanation,
    });

    await recordRiskHistoryEntry({
      journeyId: saved.journeyId,
      userId: saved.userId,
      recordedAt: nowIso,
      previousRiskLevel: 'UNKNOWN',
      riskLevel: riskResult.riskLevel,
      firstTrainDelayMinutes: riskResult.firstTrainDelayMinutes,
      connectingTrainDelayMinutes: riskResult.connectingTrainDelayMinutes,
      availableTransferMinutes: riskResult.availableTransferMinutes,
      dataSource: riskResult.dataSource,
      triggerSource: 'JOURNEY_CREATED',
      note: riskResult.explanation,
    });

    let alertResult = null;
    if (isRiskWorsening('UNKNOWN', riskResult.riskLevel)) {
      alertResult = await dispatchRiskTransitionAlert({
        journey: saved,
        previousRiskLevel: 'UNKNOWN',
        riskResult,
        dataSource: riskResult.dataSource,
      });
    }

    logger.info('Created journey', {
      journeyId: saved.journeyId,
      userId: saved.userId,
      riskLevel: riskResult.riskLevel,
      dataSource: riskResult.dataSource,
    });

    return created(saved, {
      meta: {
        dataSource: riskResult.dataSource,
        sourceLabel: trainStatus.sourceLabel,
        alertSent: Boolean(alertResult?.sent),
      },
    });
  } catch (err) {
    logger.error('createJourney failed', { error: err.message });
    return serverError('Unable to create journey.');
  }
}
