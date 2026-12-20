import {
  addMinutesMs,
  diffMinutes,
  formatDuration,
  formatScheduleTime,
  isValidDateString,
  isValidTimeString,
  toScheduleEpochMs,
} from '../utils/time.js';

export const DEFAULT_RISK_THRESHOLDS = {
  lowMinBuffer: 45,
  mediumMinBuffer: 15,
};

export const RISK_SEVERITY_ORDER = {
  UNKNOWN: 0,
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
};

export function compareRiskLevels(prevRisk, nextRisk) {
  const prevRank = RISK_SEVERITY_ORDER[String(prevRisk || 'UNKNOWN').toUpperCase()] ?? 0;
  const nextRank = RISK_SEVERITY_ORDER[String(nextRisk || 'UNKNOWN').toUpperCase()] ?? 0;
  return nextRank - prevRank;
}

export function isRiskWorsening(prevRisk, nextRisk) {
  if (!nextRisk || String(nextRisk).toUpperCase() === 'UNKNOWN') return false;
  const prevUpper = String(prevRisk || '').toUpperCase();
  const nextUpper = String(nextRisk).toUpperCase();
  // First-time evaluation of a HIGH risk journey triggers an initial alert
  if (!prevUpper || prevUpper === 'UNKNOWN') {
    return nextUpper === 'HIGH';
  }
  return compareRiskLevels(prevUpper, nextUpper) > 0;
}

function normalizeDelay(rawDelay, label, warnings) {
  if (rawDelay === null || rawDelay === undefined || rawDelay === '') {
    return 0;
  }
  const num = Number(rawDelay);
  if (!Number.isFinite(num)) {
    warnings.push(`${label} delay value was invalid and treated as 0 min.`);
    return 0;
  }
  if (num < 0) {
    // Trains running slightly ahead of schedule can be represented up to -60 min
    return Math.max(-60, Math.round(num));
  }
  return Math.round(num);
}

/**
 * Deterministic Connection Risk Calculation Engine.
 * Zero dependency on AI or AWS infrastructure.
 *
 * Formulas:
 *   Expected Arrival = Scheduled Arrival + First Train Delay
 *   Expected Connecting Departure = Scheduled Connecting Departure + Connecting Train Delay
 *   Available Transfer Buffer = Expected Connecting Departure - Expected Arrival - Minimum Station Transfer Time
 */
export function calculateConnectionRisk(journey, trainStatus = {}, customThresholds = {}) {
  const warnings = [];
  const lowMinBuffer = Number.isFinite(Number(customThresholds.lowMinBuffer))
    ? Number(customThresholds.lowMinBuffer)
    : DEFAULT_RISK_THRESHOLDS.lowMinBuffer;
  const mediumMinBuffer = Number.isFinite(Number(customThresholds.mediumMinBuffer))
    ? Number(customThresholds.mediumMinBuffer)
    : DEFAULT_RISK_THRESHOLDS.mediumMinBuffer;

  if (mediumMinBuffer >= lowMinBuffer) {
    throw new Error('Invalid thresholds: mediumMinBuffer must be strictly less than lowMinBuffer.');
  }

  const thresholdsUsed = { lowMinBuffer, mediumMinBuffer };
  const timezone = journey?.timezone || 'Asia/Kolkata';

  // Validate required date and time fields
  const journeyDate = journey?.journeyDate;
  const firstArrivalTime = journey?.firstTrainScheduledArrival;
  const connectingDepartureTime = journey?.connectingTrainScheduledDeparture;
  const minimumTransferTime = Number(journey?.minimumTransferTimeMinutes);

  if (!isValidDateString(journeyDate)) {
    throw new Error(`Invalid journeyDate "${journeyDate}". Expected YYYY-MM-DD.`);
  }
  if (!isValidTimeString(firstArrivalTime)) {
    throw new Error(`Invalid firstTrainScheduledArrival "${firstArrivalTime}". Expected HH:mm.`);
  }
  if (!isValidTimeString(connectingDepartureTime)) {
    throw new Error(`Invalid connectingTrainScheduledDeparture "${connectingDepartureTime}". Expected HH:mm.`);
  }
  if (!Number.isFinite(minimumTransferTime) || minimumTransferTime < 0) {
    throw new Error(`Invalid minimumTransferTimeMinutes "${journey?.minimumTransferTimeMinutes}".`);
  }

  // Handle missing train status cleanly
  const firstStatus = trainStatus?.firstTrain || null;
  const connectingStatus = trainStatus?.connectingTrain || null;
  const firstStatusMissing =
    !firstStatus || firstStatus.dataSource === 'UNAVAILABLE' || firstStatus.delayMinutes === undefined || firstStatus.delayMinutes === null;
  const connectingStatusMissing =
    !connectingStatus || connectingStatus.dataSource === 'UNAVAILABLE' || connectingStatus.delayMinutes === undefined || connectingStatus.delayMinutes === null;

  // Determine overnight rollover based on SCHEDULED times (before applying delays)
  const scheduledArrivalMs = toScheduleEpochMs(journeyDate, firstArrivalTime, 0);
  const sameDayConnMs = toScheduleEpochMs(journeyDate, connectingDepartureTime, 0);
  const explicitOffset = journey?.connectingTrainDateOffset === 1 ? 1 : null;
  const inferredOvernight = sameDayConnMs < scheduledArrivalMs;
  const connectingDayOffset = explicitOffset !== null ? explicitOffset : inferredOvernight ? 1 : 0;
  const isOvernight = connectingDayOffset > 0;

  const scheduledConnectingDepartureMs = toScheduleEpochMs(
    journeyDate,
    connectingDepartureTime,
    connectingDayOffset
  );

  // If status is completely missing for the first train, return UNKNOWN honestly
  if (firstStatusMissing) {
    warnings.push('First train live/sample status is unavailable. Risk cannot be verified.');
    const schedArrFormatted = formatScheduleTime(scheduledArrivalMs, journeyDate);
    const schedDepFormatted = formatScheduleTime(scheduledConnectingDepartureMs, journeyDate);
    const scheduledBuffer = diffMinutes(scheduledConnectingDepartureMs, scheduledArrivalMs) - minimumTransferTime;

    return {
      riskLevel: 'UNKNOWN',
      riskScore: 50,
      connectionFeasible: scheduledBuffer >= 0,
      connectionFeasibilityLabel: 'UNVERIFIED',
      statusAvailable: false,
      timezone,
      isOvernight,
      scheduledArrivalTime: schedArrFormatted.display,
      scheduledArrivalDate: schedArrFormatted.date,
      expectedArrivalTime: schedArrFormatted.display,
      expectedArrivalDate: schedArrFormatted.date,
      expectedArrivalIso: schedArrFormatted.isoLocal,
      scheduledConnectingDepartureTime: schedDepFormatted.display,
      scheduledConnectingDepartureDate: schedDepFormatted.date,
      expectedConnectingDepartureTime: schedDepFormatted.display,
      expectedConnectingDepartureDate: schedDepFormatted.date,
      expectedConnectingDepartureIso: schedDepFormatted.isoLocal,
      firstTrainDelayMinutes: null,
      connectingTrainDelayMinutes: null,
      rawConnectionGapMinutes: diffMinutes(scheduledConnectingDepartureMs, scheduledArrivalMs),
      minimumTransferTimeMinutes: minimumTransferTime,
      availableTransferMinutes: null,
      scheduledBufferMinutes: scheduledBuffer,
      thresholdsUsed,
      warnings,
      explanation: `Train status data is currently unavailable for ${journey.firstTrainNumber || 'the first train'}. Based strictly on the original schedule, the buffer would be ${scheduledBuffer} minutes (${isOvernight ? 'overnight transfer' : 'same-day transfer'}), but actual delays are unverified.`,
      dataSource: 'UNAVAILABLE',
      calculatedAt: new Date().toISOString(),
    };
  }

  const firstTrainDelayMinutes = normalizeDelay(firstStatus.delayMinutes, 'First train', warnings);
  let connectingTrainDelayMinutes = 0;

  if (connectingStatusMissing) {
    warnings.push('Connecting train status is unavailable; assuming scheduled departure.');
  } else {
    connectingTrainDelayMinutes = normalizeDelay(
      connectingStatus.delayMinutes,
      'Connecting train',
      warnings
    );
  }

  const expectedArrivalMs = addMinutesMs(scheduledArrivalMs, firstTrainDelayMinutes);
  const expectedConnectingDepartureMs = addMinutesMs(
    scheduledConnectingDepartureMs,
    connectingTrainDelayMinutes
  );

  // Core deterministic formulas
  const rawConnectionGapMinutes = diffMinutes(expectedConnectingDepartureMs, expectedArrivalMs);
  const availableTransferMinutes = rawConnectionGapMinutes - minimumTransferTime;
  const scheduledBufferMinutes =
    diffMinutes(scheduledConnectingDepartureMs, scheduledArrivalMs) - minimumTransferTime;

  const arrivalCrossedMidnight =
    formatScheduleTime(expectedArrivalMs, journeyDate).dayShift > 0;

  if (isOvernight) {
    warnings.push('Overnight connection detected: connecting train departs the following calendar day.');
  } else if (arrivalCrossedMidnight) {
    warnings.push('First train delay pushes expected arrival past midnight into the next day.');
  }

  if (connectingTrainDelayMinutes > 0) {
    warnings.push(
      `Connecting train ${journey.connectingTrainNumber || ''} is also delayed by ${connectingTrainDelayMinutes} min, which temporarily extends the transfer window.`
    );
  } else if (connectingTrainDelayMinutes < 0) {
    warnings.push(
      `Connecting train appears ahead of schedule; verify departure platform closely.`
    );
  }

  if (firstTrainDelayMinutes >= 60) {
    warnings.push(`Significant arrival delay of ${formatDuration(firstTrainDelayMinutes)} reported.`);
  }

  // Determine risk level strictly from configured thresholds
  let riskLevel;
  let riskScore;
  if (availableTransferMinutes >= lowMinBuffer) {
    riskLevel = 'LOW';
    // Scale 5..35
    riskScore = Math.max(5, Math.min(35, Math.round(35 - (availableTransferMinutes - lowMinBuffer) * 0.4)));
  } else if (availableTransferMinutes >= mediumMinBuffer) {
    riskLevel = 'MEDIUM';
    // Scale 40..69
    const span = Math.max(1, lowMinBuffer - mediumMinBuffer);
    riskScore = Math.round(40 + ((lowMinBuffer - availableTransferMinutes) / span) * 29);
  } else {
    riskLevel = 'HIGH';
    // Scale 72..100
    if (availableTransferMinutes < 0) {
      riskScore = Math.min(100, Math.round(90 + Math.min(10, Math.abs(availableTransferMinutes) / 6)));
    } else {
      riskScore = Math.round(72 + ((mediumMinBuffer - availableTransferMinutes) / Math.max(1, mediumMinBuffer)) * 18);
    }
  }

  const connectionFeasible = availableTransferMinutes >= 0;
  let connectionFeasibilityLabel = 'FEASIBLE';
  if (availableTransferMinutes < 0) {
    connectionFeasibilityLabel = 'LIKELY_MISSED';
  } else if (availableTransferMinutes < mediumMinBuffer) {
    connectionFeasibilityLabel = 'CRITICAL_TIGHT';
  } else if (availableTransferMinutes < lowMinBuffer) {
    connectionFeasibilityLabel = 'TIGHT_TRANSFER';
  }

  const schedArr = formatScheduleTime(scheduledArrivalMs, journeyDate);
  const expArr = formatScheduleTime(expectedArrivalMs, journeyDate);
  const schedDep = formatScheduleTime(scheduledConnectingDepartureMs, journeyDate);
  const expDep = formatScheduleTime(expectedConnectingDepartureMs, journeyDate);

  // Build concise deterministic explanation
  let explanation;
  if (availableTransferMinutes < 0) {
    explanation = `Connection is likely missed by ${formatDuration(Math.abs(availableTransferMinutes))}. With a ${formatDuration(firstTrainDelayMinutes)} delay on ${journey.firstTrainNumber}, expected arrival is ${expArr.display}, leaving only ${rawConnectionGapMinutes} min before ${journey.connectingTrainNumber} departs at ${expDep.display} (requires ${minimumTransferTime} min transfer).`;
  } else if (riskLevel === 'HIGH') {
    explanation = `High risk connection: only ${availableTransferMinutes} min of transfer buffer remains after the ${minimumTransferTime} min minimum station transfer time (threshold: < ${mediumMinBuffer} min). Any further delay could cause a missed connection.`;
  } else if (riskLevel === 'MEDIUM') {
    explanation = `Medium risk connection: ${availableTransferMinutes} min of transfer buffer remains after deducting the ${minimumTransferTime} min minimum transfer time (threshold: ${mediumMinBuffer}-${lowMinBuffer - 1} min). Monitor closely for escalating winter fog delays.`;
  } else {
    explanation = `Low risk connection: ${availableTransferMinutes} min of comfortable transfer buffer remains after the ${minimumTransferTime} min minimum transfer time (threshold: >= ${lowMinBuffer} min). Expected arrival is ${expArr.display}.`;
  }

  const dataSource =
    firstStatus.dataSource === 'LIVE' && (connectingStatusMissing || connectingStatus.dataSource === 'LIVE')
      ? 'LIVE'
      : firstStatus.dataSource === 'STALE' || connectingStatus?.dataSource === 'STALE'
      ? 'STALE'
      : firstStatus.dataSource === 'LIVE'
      ? 'PARTIAL_LIVE'
      : 'SAMPLE';

  return {
    riskLevel,
    riskScore,
    connectionFeasible,
    connectionFeasibilityLabel,
    statusAvailable: true,
    timezone,
    isOvernight: isOvernight || arrivalCrossedMidnight,
    scheduledArrivalTime: schedArr.display,
    scheduledArrivalDate: schedArr.date,
    expectedArrivalTime: expArr.display,
    expectedArrivalDate: expArr.date,
    expectedArrivalIso: expArr.isoLocal,
    scheduledConnectingDepartureTime: schedDep.display,
    scheduledConnectingDepartureDate: schedDep.date,
    expectedConnectingDepartureTime: expDep.display,
    expectedConnectingDepartureDate: expDep.date,
    expectedConnectingDepartureIso: expDep.isoLocal,
    firstTrainDelayMinutes,
    connectingTrainDelayMinutes,
    rawConnectionGapMinutes,
    minimumTransferTimeMinutes: minimumTransferTime,
    availableTransferMinutes,
    scheduledBufferMinutes,
    thresholdsUsed,
    warnings,
    explanation,
    dataSource,
    calculatedAt: new Date().toISOString(),
  };
}
