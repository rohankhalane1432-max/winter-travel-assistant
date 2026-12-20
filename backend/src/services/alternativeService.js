import { getConfig } from '../config/index.js';
import { getMockAlternativeCandidates } from '../providers/mockTrainProvider.js';
import { calculateConnectionRisk } from '../riskEngine/riskCalculator.js';
import { getTrainStatus } from './trainDataService.js';

/**
 * Alternative Connection Recommendations Service.
 * Uses the configured train data provider and evaluates every candidate through
 * the deterministic risk calculator. Never fabricates bookable availability.
 */
export async function findAlternativeConnections(journey, currentFirstTrainStatus = null, currentRisk = null) {
  const config = getConfig();

  // If live mode is selected without an external alternatives endpoint, stay transparent
  if (config.dataProviderMode === 'live' && (!config.railwayApi.url || !config.railwayApi.apiKey)) {
    return {
      journeyId: journey.journeyId,
      dataSource: 'UNAVAILABLE',
      sourceLabel: 'UNAVAILABLE',
      bookable: false,
      disclaimer:
        'Live railway API credentials are not configured. Alternative schedules cannot be fetched in live mode.',
      options: [],
    };
  }

  const firstStatus =
    currentFirstTrainStatus ||
    (await getTrainStatus(journey.firstTrainNumber, { journeyDate: journey.journeyDate }));

  const candidates = getMockAlternativeCandidates({
    connectingStation: journey.connectingStation,
    connectingCode: journey.connectingCode,
    destinationStation: journey.destinationStation,
    destinationCode: journey.destinationCode,
    excludeTrainNumber: journey.connectingTrainNumber,
  });

  const options = [];
  for (const candidate of candidates) {
    const candidateStatus = await getTrainStatus(candidate.trainNumber, {
      journeyDate: journey.journeyDate,
    });

    const syntheticJourney = {
      ...journey,
      connectingTrainNumber: candidate.trainNumber,
      connectingTrainName: candidate.trainName,
      connectingTrainScheduledDeparture: candidate.scheduledDeparture,
      connectingTrainDateOffset: candidate.dayOffset || 0,
    };

    const evaluatedRisk = calculateConnectionRisk(
      syntheticJourney,
      { firstTrain: firstStatus, connectingTrain: candidateStatus },
      config.riskThresholds
    );

    const bufferDelta =
      evaluatedRisk.availableTransferMinutes !== null &&
      currentRisk?.availableTransferMinutes !== null &&
      currentRisk?.availableTransferMinutes !== undefined
        ? evaluatedRisk.availableTransferMinutes - currentRisk.availableTransferMinutes
        : null;

    options.push({
      id: candidate.id,
      trainNumber: candidate.trainNumber,
      trainName: candidate.trainName,
      connectingStation: candidate.connectingStation,
      destinationStation: candidate.destinationStation,
      scheduledDeparture: candidate.scheduledDeparture,
      scheduledArrival: candidate.scheduledArrival,
      dayOffset: candidate.dayOffset || 0,
      platform: candidateStatus.platform || candidate.platform,
      delayMinutes: candidateStatus.delayMinutes,
      runningStatus: candidateStatus.runningStatus,
      weatherCondition: candidateStatus.weatherCondition,
      expectedDepartureTime: evaluatedRisk.expectedConnectingDepartureTime,
      availableTransferMinutes: evaluatedRisk.availableTransferMinutes,
      bufferDeltaMinutes: bufferDelta,
      riskLevel: evaluatedRisk.riskLevel,
      riskScore: evaluatedRisk.riskScore,
      connectionFeasible: evaluatedRisk.connectionFeasible,
      explanation: evaluatedRisk.explanation,
      dataSource: candidateStatus.dataSource === 'LIVE' ? 'LIVE' : 'SAMPLE',
      sourceLabel:
        candidateStatus.dataSource === 'LIVE'
          ? 'LIVE'
          : 'SAMPLE RECOMMENDATION',
      bookable: false,
      seatAvailabilityNote:
        candidateStatus.dataSource === 'LIVE'
          ? 'Check official railway portal to confirm live seat availability before rebooking.'
          : 'Sample schedule only — not verified for live booking.',
    });
  }

  // Sort by safest risk level first, then largest available transfer buffer
  const rank = { LOW: 3, MEDIUM: 2, HIGH: 1, UNKNOWN: 0 };
  options.sort((a, b) => {
    const riskDiff = (rank[b.riskLevel] || 0) - (rank[a.riskLevel] || 0);
    if (riskDiff !== 0) return riskDiff;
    return (b.availableTransferMinutes ?? -9999) - (a.availableTransferMinutes ?? -9999);
  });

  const allSample = options.every((o) => o.dataSource === 'SAMPLE');
  return {
    journeyId: journey.journeyId,
    dataSource: allSample ? 'SAMPLE' : 'LIVE',
    sourceLabel: allSample ? 'SAMPLE RECOMMENDATIONS' : 'LIVE',
    bookable: false,
    disclaimer:
      'Alternative options shown below are SAMPLE RECOMMENDATIONS for planning demonstration. Always verify availability and booking status on an official railway reservation portal.',
    options,
  };
}
