import { getConfig } from '../config/index.js';
import { calculateConnectionRisk, isRiskWorsening } from '../riskEngine/riskCalculator.js';
import { generateRiskExplanation } from '../services/bedrockService.js';
import {
  listActiveJourneysForMonitoring,
  recordRiskHistoryEntry,
  updateJourneyRecord,
} from '../services/dynamodbService.js';
import { dispatchRiskTransitionAlert } from '../services/snsService.js';
import { getTrainStatus } from '../services/trainDataService.js';
import { getCacheAndUsageStats } from '../services/trainDataCache.js';
import { requireAuth } from '../utils/auth.js';
import { logger } from '../utils/logger.js';
import { ok, parseBody, serverError } from '../utils/response.js';

/**
 * Automated EventBridge Monitoring Lambda Handler.
 * Also supports manual authenticated HTTP trigger via POST /monitor/run.
 *
 * Enhancements:
 * - Cross-user active journey query via StatusIndex GSI (no full-table scan).
 * - Deduplicates train status fetches across journeys within a single run
 *   AND respects persistent cache + API rate limits (`maxRequestsPerRun`).
 * - Tracks `lastSuccessfulUpdateAt` and `STALE` / `UNAVAILABLE` states honestly.
 */
export async function runMonitoringCycle(
  triggerSource = 'EVENTBRIDGE_SCHEDULE',
  { userIdFilter = null, skipCache = false } = {}
) {
  const config = getConfig();
  const startedAt = new Date().toISOString();
  let activeJourneys = await listActiveJourneysForMonitoring();

  // Manual user-initiated refresh scopes strictly to the authenticated user's journeys
  if (userIdFilter) {
    activeJourneys = activeJourneys.filter((j) => j.userId === userIdFilter);
  }

  const runTrainMemo = new Map(); // Deduplicates identical train+date lookups within one run
  let uniqueTrainLookups = 0;
  let rateBudgetReached = false;

  async function fetchDeduplicated(trainNumber, journeyDate) {
    const key = `${String(trainNumber).toUpperCase()}#${journeyDate || 'TODAY'}`;
    if (runTrainMemo.has(key)) {
      return runTrainMemo.get(key);
    }

    if (
      config.trainDataProvider === 'railway_api' &&
      uniqueTrainLookups >= config.railwayApi.maxRequestsPerRun
    ) {
      rateBudgetReached = true;
      return {
        trainNumber: String(trainNumber).toUpperCase(),
        journeyDate,
        delayMinutes: null,
        runningStatus: 'UNAVAILABLE',
        dataSource: 'UNAVAILABLE',
        sourceLabel: 'UNAVAILABLE',
        isLive: false,
        error: `Per-run API request budget (${config.railwayApi.maxRequestsPerRun}) reached.`,
        lastUpdated: new Date().toISOString(),
        lastSuccessfulUpdateAt: null,
      };
    }

    uniqueTrainLookups += 1;
    const status = await getTrainStatus(trainNumber, { journeyDate, skipCache });
    runTrainMemo.set(key, status);
    return status;
  }

  const report = {
    triggerSource,
    startedAt,
    completedAt: null,
    checkedCount: activeJourneys.length,
    updatedCount: 0,
    uniqueTrainLookups: 0,
    rateBudgetReached: false,
    transitionsDetected: 0,
    alertsSent: 0,
    duplicatesSkipped: 0,
    errors: [],
    results: [],
    cacheAndUsage: null,
  };

  for (const journey of activeJourneys) {
    try {
      const previousRiskLevel = journey.currentRiskLevel || 'UNKNOWN';
      const [firstTrain, connectingTrain] = await Promise.all([
        fetchDeduplicated(journey.firstTrainNumber, journey.journeyDate),
        fetchDeduplicated(journey.connectingTrainNumber, journey.journeyDate),
      ]);

      let combinedSource = 'SAMPLE';
      if (firstTrain.dataSource === 'LIVE' && connectingTrain.dataSource === 'LIVE') {
        combinedSource = 'LIVE';
      } else if (firstTrain.dataSource === 'STALE' || connectingTrain.dataSource === 'STALE') {
        combinedSource = 'STALE';
      } else if (firstTrain.dataSource === 'UNAVAILABLE') {
        combinedSource = 'UNAVAILABLE';
      } else if (firstTrain.dataSource === 'LIVE' || connectingTrain.dataSource === 'LIVE') {
        combinedSource = 'PARTIAL_LIVE';
      }

      const sourceLabelMap = {
        LIVE: 'LIVE',
        STALE: 'STALE',
        UNAVAILABLE: 'UNAVAILABLE',
        PARTIAL_LIVE: 'PARTIAL LIVE',
        SAMPLE: 'SAMPLE DATA',
      };

      const trainStatus = {
        firstTrain,
        connectingTrain,
        dataSource: combinedSource,
        sourceLabel: sourceLabelMap[combinedSource] || 'SAMPLE DATA',
        isLive: combinedSource === 'LIVE',
        isStale: combinedSource === 'STALE',
        lastSuccessfulUpdateAt:
          firstTrain.lastSuccessfulUpdateAt ||
          connectingTrain.lastSuccessfulUpdateAt ||
          journey.lastSuccessfulUpdateAt ||
          null,
      };

      const riskResult = calculateConnectionRisk(journey, trainStatus, config.riskThresholds);
      const aiExplanation = await generateRiskExplanation(journey, riskResult, trainStatus);
      const nowIso = new Date().toISOString();

      await updateJourneyRecord(journey.userId, journey.journeyId, {
        currentRiskLevel: riskResult.riskLevel,
        dataSource: riskResult.dataSource,
        sourceLabel: trainStatus.sourceLabel,
        lastEvaluatedAt: nowIso,
        lastSuccessfulUpdateAt: trainStatus.lastSuccessfulUpdateAt,
        lastTrainStatus: trainStatus,
        lastRiskResult: riskResult,
        lastAiExplanation: aiExplanation,
      });
      report.updatedCount += 1;

      const changed = previousRiskLevel !== riskResult.riskLevel;
      const worsened = isRiskWorsening(previousRiskLevel, riskResult.riskLevel);
      const prevDelay = journey.lastRiskResult?.firstTrainDelayMinutes;
      const delayChanged = prevDelay !== riskResult.firstTrainDelayMinutes;

      if (changed || delayChanged) {
        await recordRiskHistoryEntry({
          journeyId: journey.journeyId,
          userId: journey.userId,
          recordedAt: nowIso,
          previousRiskLevel,
          riskLevel: riskResult.riskLevel,
          firstTrainDelayMinutes: riskResult.firstTrainDelayMinutes,
          connectingTrainDelayMinutes: riskResult.connectingTrainDelayMinutes,
          availableTransferMinutes: riskResult.availableTransferMinutes,
          dataSource: riskResult.dataSource,
          triggerSource,
          note: changed
            ? `Risk transitioned ${previousRiskLevel} → ${riskResult.riskLevel}. ${riskResult.explanation}`
            : `Delay updated to ${riskResult.firstTrainDelayMinutes} min. ${riskResult.explanation}`,
        });
      }

      let alertOutcome = null;
      if (worsened) {
        report.transitionsDetected += 1;
        alertOutcome = await dispatchRiskTransitionAlert({
          journey,
          previousRiskLevel,
          riskResult,
          dataSource: riskResult.dataSource,
        });
        if (alertOutcome.sent) report.alertsSent += 1;
        if (alertOutcome.skippedDuplicate) report.duplicatesSkipped += 1;
      }

      report.results.push({
        journeyId: journey.journeyId,
        firstTrainNumber: journey.firstTrainNumber,
        previousRiskLevel,
        newRiskLevel: riskResult.riskLevel,
        availableTransferMinutes: riskResult.availableTransferMinutes,
        delayMinutes: riskResult.firstTrainDelayMinutes,
        changed,
        worsened,
        alertSent: Boolean(alertOutcome?.sent),
        duplicateSkipped: Boolean(alertOutcome?.skippedDuplicate),
        dataSource: riskResult.dataSource,
        lastSuccessfulUpdateAt: trainStatus.lastSuccessfulUpdateAt,
      });
    } catch (err) {
      logger.error('monitorConnections item failed', {
        journeyId: journey.journeyId,
        error: err.message,
      });
      report.errors.push({ journeyId: journey.journeyId, error: err.message });
    }
  }

  report.uniqueTrainLookups = uniqueTrainLookups;
  report.rateBudgetReached = rateBudgetReached;
  report.completedAt = new Date().toISOString();
  report.cacheAndUsage = getCacheAndUsageStats();

  logger.info('Monitoring cycle completed', {
    triggerSource,
    checkedCount: report.checkedCount,
    uniqueTrainLookups,
    alertsSent: report.alertsSent,
    duplicatesSkipped: report.duplicatesSkipped,
  });

  return report;
}

export async function handler(event) {
  try {
    const isHttpRequest = Boolean(event?.requestContext?.http || event?.httpMethod);

    if (isHttpRequest) {
      const { user, errorResponse } = requireAuth(event);
      if (errorResponse) return errorResponse;
      const { data: body } = parseBody(event);
      const report = await runMonitoringCycle('MANUAL_MONITOR_RUN', {
        userIdFilter: user.sub,
        skipCache: Boolean(body?.skipCache),
      });
      return ok(report);
    }

    // EventBridge scheduled invocation monitors all users' active journeys via GSI
    return await runMonitoringCycle('EVENTBRIDGE_SCHEDULE');
  } catch (err) {
    logger.error('monitorConnections failed', { error: err.message });
    if (event?.requestContext?.http || event?.httpMethod) {
      return serverError('Monitoring cycle failed.');
    }
    throw err;
  }
}
