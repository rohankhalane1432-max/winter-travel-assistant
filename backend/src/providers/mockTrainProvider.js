/**
 * Mock Train Data Provider (SAMPLE DATA ONLY).
 * Provides realistic winter fog delay scenarios across major northern Indian railway corridors.
 * Every returned record is explicitly tagged with dataSource: 'SAMPLE' and isLive: false.
 */

export const FOG_SCENARIOS = {
  clear: {
    id: 'clear',
    label: 'Clear Winter Morning',
    description: 'Normal visibility (>1500 m). Minimal delays across corridors.',
    multiplier: 0.25,
    extraDelayMin: 0,
    visibilityMeters: 1800,
    weatherCondition: 'Clear & Crisp',
  },
  moderate_fog: {
    id: 'moderate_fog',
    label: 'Moderate Fog',
    description: 'Patchy fog (300–600 m visibility). Speed restrictions active near junctions.',
    multiplier: 1.0,
    extraDelayMin: 0,
    visibilityMeters: 420,
    weatherCondition: 'Moderate Fog',
  },
  dense_fog: {
    id: 'dense_fog',
    label: 'Dense Fog Advisory',
    description: 'Dense northern plains fog (<150 m visibility). Significant cumulative delays.',
    multiplier: 1.45,
    extraDelayMin: 35,
    visibilityMeters: 110,
    weatherCondition: 'Dense Winter Fog',
  },
  severe_disruption: {
    id: 'severe_disruption',
    label: 'Severe Fog Disruption',
    description: 'Zero-visibility fog blanket (<50 m). Cascading rescheduling across major hubs.',
    multiplier: 1.85,
    extraDelayMin: 70,
    visibilityMeters: 35,
    weatherCondition: 'Severe Fog & Frost',
  },
};

// Realistic sample train catalog for winter corridor demonstrations
export const SAMPLE_TRAINS = {
  '12302': {
    trainNumber: '12302',
    trainName: 'Howrah Rajdhani Express',
    route: 'NDLS → CNB → PRYJ → HWH',
    baseDelayMinutes: 85,
    delayReason: 'Dense winter fog near Tundla–Kanpur section; signal speed restricted to 60 km/h.',
    platform: 'Platform 4',
    weatherCondition: 'Dense Winter Fog',
    visibilityMeters: 120,
    currentLocation: 'Approaching Etawah Jn (ETW)',
  },
  '12420': {
    trainNumber: '12420',
    trainName: 'Gomti Express',
    route: 'NDLS → CNB → LKO',
    baseDelayMinutes: 50,
    delayReason: 'Morning fog caution orders between Aligarh and Kanpur Central.',
    platform: 'Platform 2',
    weatherCondition: 'Moderate Fog',
    visibilityMeters: 380,
    currentLocation: 'Passed Aligarh Jn (ALJN)',
  },
  '12004': {
    trainNumber: '12004',
    trainName: 'Lucknow Shatabdi Express',
    route: 'NDLS → GZB → CNB → LKO',
    baseDelayMinutes: 10,
    delayReason: 'Minor departure congestion at New Delhi Yard.',
    platform: 'Platform 1',
    weatherCondition: 'Light Mist',
    visibilityMeters: 900,
    currentLocation: 'Running on time near Ghaziabad',
  },
  '12560': {
    trainNumber: '12560',
    trainName: 'Shiv Ganga Express',
    route: 'NDLS → CNB → PRYJ → BSB',
    baseDelayMinutes: 12,
    delayReason: 'Routine winter speed check.',
    platform: 'Platform 3',
    weatherCondition: 'Moderate Fog',
    visibilityMeters: 450,
    currentLocation: 'Departed Kanpur Outer',
  },
  '12418': {
    trainNumber: '12418',
    trainName: 'Prayagraj Express',
    route: 'NDLS → CNB → PRYJ',
    baseDelayMinutes: 18,
    delayReason: 'Light fog delay approaching Prayagraj.',
    platform: 'Platform 6',
    weatherCondition: 'Light Fog',
    visibilityMeters: 620,
    currentLocation: 'Near Fatehpur (FTP)',
  },
  '12014': {
    trainNumber: '12014',
    trainName: 'Amritsar Shatabdi Express',
    route: 'NDLS → UMB → LDH → JUC → ASR',
    baseDelayMinutes: 38,
    delayReason: 'Patchy fog across Ambala–Ludhiana stretch.',
    platform: 'Platform 2',
    weatherCondition: 'Moderate Fog',
    visibilityMeters: 310,
    currentLocation: 'Approaching Ambala Cantt (UMB)',
  },
  '12926': {
    trainNumber: '12926',
    trainName: 'Paschim Express',
    route: 'ASR → UMB → NDLS → BCT',
    baseDelayMinutes: 15,
    delayReason: 'Operational hold at Ambala siding.',
    platform: 'Platform 5',
    weatherCondition: 'Moderate Fog',
    visibilityMeters: 360,
    currentLocation: 'Platform ready at UMB',
  },
  '12230': {
    trainNumber: '12230',
    trainName: 'Lucknow Mail',
    route: 'NDLS → MB → LKO',
    baseDelayMinutes: 14,
    delayReason: 'Light mist; minor delay expected.',
    platform: 'Platform 3',
    weatherCondition: 'Light Mist',
    visibilityMeters: 850,
    currentLocation: 'Passed Bareilly (BE)',
  },
  '12556': {
    trainNumber: '12556',
    trainName: 'Gorakhdham Express',
    route: 'HSR → NDLS → CNB → LKO → GKP',
    baseDelayMinutes: 95,
    delayReason: 'Heavy winter fog in Haryana–UP corridor; cascading track occupancy.',
    platform: 'Platform 7',
    weatherCondition: 'Dense Winter Fog',
    visibilityMeters: 95,
    currentLocation: 'Delayed before Kanpur Central (CNB)',
  },
  '12310': {
    trainNumber: '12310',
    trainName: 'Tejas Rajdhani Express',
    route: 'NDLS → CNB → PRYJ → PNBE',
    baseDelayMinutes: 20,
    delayReason: 'Priority corridor clearance; mild fog impact.',
    platform: 'Platform 1',
    weatherCondition: 'Light Fog',
    visibilityMeters: 700,
    currentLocation: 'Crossing Kanpur Bridge',
  },
  '22436': {
    trainNumber: '22436',
    trainName: 'Vande Bharat Express',
    route: 'NDLS → CNB → PRYJ → BSB',
    baseDelayMinutes: 8,
    delayReason: 'Minimal winter fog impact; running nearly on schedule.',
    platform: 'Platform 1',
    weatherCondition: 'Light Mist',
    visibilityMeters: 950,
    currentLocation: 'High-speed section near Aligarh',
  },
  '14006': {
    trainNumber: '14006',
    trainName: 'Lichchavi Express',
    route: 'ANVT → CNB → BSB → SMI',
    baseDelayMinutes: 68,
    delayReason: 'Dense fog slowdown along Ghaziabad–Kanpur track.',
    platform: 'Platform 8',
    weatherCondition: 'Dense Winter Fog',
    visibilityMeters: 150,
    currentLocation: 'Holding at Tundla Jn (TDL)',
  },
  '12404': {
    trainNumber: '12404',
    trainName: 'Lal Quila Express',
    route: 'LKO → CNB → JHS → AGC',
    baseDelayMinutes: 22,
    delayReason: 'Moderate fog near Unnao.',
    platform: 'Platform 4',
    weatherCondition: 'Moderate Fog',
    visibilityMeters: 420,
    currentLocation: 'Approaching Kanpur Central',
  },
  '12002': {
    trainNumber: '12002',
    trainName: 'Bhopal Shatabdi Express',
    route: 'NDLS → AGC → GWL → JHS → BPL',
    baseDelayMinutes: 5,
    delayReason: 'Clear tracks near Mathura.',
    platform: 'Platform 1',
    weatherCondition: 'Clear & Crisp',
    visibilityMeters: 1600,
    currentLocation: 'On schedule past Faridabad',
  },
  '12138': {
    trainNumber: '12138',
    trainName: 'Punjab Mail',
    route: 'FZR → NDLS → AGC → BPL → CSMT',
    baseDelayMinutes: 28,
    delayReason: 'Patchy fog delay near Agra Cantt outer.',
    platform: 'Platform 3',
    weatherCondition: 'Moderate Fog',
    visibilityMeters: 340,
    currentLocation: 'Near Mathura Jn (MTJ)',
  },
  '12452': {
    trainNumber: '12452',
    trainName: 'Shram Shakti Express',
    route: 'NDLS → CNB',
    baseDelayMinutes: 42,
    delayReason: 'Overnight winter fog caution order.',
    platform: 'Platform 5',
    weatherCondition: 'Moderate Fog',
    visibilityMeters: 280,
    currentLocation: 'Approaching Kanpur Outer',
  },
};

// Sample alternative connecting train options keyed by connectingCode/destination corridor
export const SAMPLE_ALTERNATIVES = [
  {
    id: 'alt-cnb-bsb-1',
    connectingCode: 'CNB',
    connectingStation: 'Kanpur Central',
    destinationStation: 'Varanasi Jn',
    destinationCode: 'BSB',
    trainNumber: '22436',
    trainName: 'Vande Bharat Express',
    scheduledDeparture: '10:08',
    scheduledArrival: '14:00',
    platform: 'Platform 1',
    seatAvailabilityHint: 'Unverified sample schedule',
    dayOffset: 0,
  },
  {
    id: 'alt-cnb-bsb-2',
    connectingCode: 'CNB',
    connectingStation: 'Kanpur Central',
    destinationStation: 'Varanasi Jn',
    destinationCode: 'BSB',
    trainNumber: '12560',
    trainName: 'Shiv Ganga Express',
    scheduledDeparture: '11:45',
    scheduledArrival: '16:20',
    platform: 'Platform 3',
    seatAvailabilityHint: 'Unverified sample schedule',
    dayOffset: 0,
  },
  {
    id: 'alt-cnb-bsb-3',
    connectingCode: 'CNB',
    connectingStation: 'Kanpur Central',
    destinationStation: 'Varanasi Jn',
    destinationCode: 'BSB',
    trainNumber: '14006',
    trainName: 'Lichchavi Express',
    scheduledDeparture: '22:15',
    scheduledArrival: '04:05',
    platform: 'Platform 8',
    seatAvailabilityHint: 'Unverified sample schedule',
    dayOffset: 0,
  },
  {
    id: 'alt-cnb-pnbe-1',
    connectingCode: 'CNB',
    connectingStation: 'Kanpur Central',
    destinationStation: 'Patna Jn',
    destinationCode: 'PNBE',
    trainNumber: '12310',
    trainName: 'Tejas Rajdhani Express',
    scheduledDeparture: '01:55',
    scheduledArrival: '04:40',
    platform: 'Platform 1',
    seatAvailabilityHint: 'Unverified sample schedule',
    dayOffset: 1,
  },
  {
    id: 'alt-cnb-pnbe-2',
    connectingCode: 'CNB',
    connectingStation: 'Kanpur Central',
    destinationStation: 'Patna Jn',
    destinationCode: 'PNBE',
    trainNumber: '12302',
    trainName: 'Howrah Rajdhani Express',
    scheduledDeparture: '03:10',
    scheduledArrival: '06:20',
    platform: 'Platform 4',
    seatAvailabilityHint: 'Unverified sample schedule',
    dayOffset: 1,
  },
  {
    id: 'alt-cnb-lko-1',
    connectingCode: 'CNB',
    connectingStation: 'Kanpur Central',
    destinationStation: 'Lucknow NR',
    destinationCode: 'LKO',
    trainNumber: '12004',
    trainName: 'Lucknow Shatabdi Express',
    scheduledDeparture: '11:20',
    scheduledArrival: '12:55',
    platform: 'Platform 1',
    seatAvailabilityHint: 'Unverified sample schedule',
    dayOffset: 0,
  },
  {
    id: 'alt-cnb-lko-2',
    connectingCode: 'CNB',
    connectingStation: 'Kanpur Central',
    destinationStation: 'Lucknow NR',
    destinationCode: 'LKO',
    trainNumber: '12420',
    trainName: 'Gomti Express',
    scheduledDeparture: '19:45',
    scheduledArrival: '21:30',
    platform: 'Platform 2',
    seatAvailabilityHint: 'Unverified sample schedule',
    dayOffset: 0,
  },
  {
    id: 'alt-cnb-lko-3',
    connectingCode: 'CNB',
    connectingStation: 'Kanpur Central',
    destinationStation: 'Lucknow NR',
    destinationCode: 'LKO',
    trainNumber: '12230',
    trainName: 'Lucknow Mail',
    scheduledDeparture: '23:10',
    scheduledArrival: '00:50',
    platform: 'Platform 3',
    seatAvailabilityHint: 'Unverified sample schedule',
    dayOffset: 0,
  },
  {
    id: 'alt-umb-asr-1',
    connectingCode: 'UMB',
    connectingStation: 'Ambala Cantt',
    destinationStation: 'Amritsar Jn',
    destinationCode: 'ASR',
    trainNumber: '12014',
    trainName: 'Amritsar Shatabdi Express',
    scheduledDeparture: '19:55',
    scheduledArrival: '22:30',
    platform: 'Platform 2',
    seatAvailabilityHint: 'Unverified sample schedule',
    dayOffset: 0,
  },
  {
    id: 'alt-umb-asr-2',
    connectingCode: 'UMB',
    connectingStation: 'Ambala Cantt',
    destinationStation: 'Amritsar Jn',
    destinationCode: 'ASR',
    trainNumber: '12926',
    trainName: 'Paschim Express',
    scheduledDeparture: '22:45',
    scheduledArrival: '02:15',
    platform: 'Platform 5',
    seatAvailabilityHint: 'Unverified sample schedule',
    dayOffset: 0,
  },
  {
    id: 'alt-agc-bpl-1',
    connectingCode: 'AGC',
    connectingStation: 'Agra Cantt',
    destinationStation: 'Bhopal Jn',
    destinationCode: 'BPL',
    trainNumber: '12002',
    trainName: 'Bhopal Shatabdi Express',
    scheduledDeparture: '08:15',
    scheduledArrival: '14:25',
    platform: 'Platform 1',
    seatAvailabilityHint: 'Unverified sample schedule',
    dayOffset: 0,
  },
  {
    id: 'alt-agc-bpl-2',
    connectingCode: 'AGC',
    connectingStation: 'Agra Cantt',
    destinationStation: 'Bhopal Jn',
    destinationCode: 'BPL',
    trainNumber: '12138',
    trainName: 'Punjab Mail',
    scheduledDeparture: '10:30',
    scheduledArrival: '18:05',
    platform: 'Platform 3',
    seatAvailabilityHint: 'Unverified sample schedule',
    dayOffset: 0,
  },
  {
    id: 'alt-cnb-pryj-1',
    connectingCode: 'CNB',
    connectingStation: 'Kanpur Central',
    destinationStation: 'Prayagraj Jn',
    destinationCode: 'PRYJ',
    trainNumber: '12418',
    trainName: 'Prayagraj Express',
    scheduledDeparture: '06:25',
    scheduledArrival: '09:00',
    platform: 'Platform 6',
    seatAvailabilityHint: 'Unverified sample schedule',
    dayOffset: 0,
  },
  {
    id: 'alt-cnb-pryj-2',
    connectingCode: 'CNB',
    connectingStation: 'Kanpur Central',
    destinationStation: 'Prayagraj Jn',
    destinationCode: 'PRYJ',
    trainNumber: '12302',
    trainName: 'Howrah Rajdhani Express',
    scheduledDeparture: '08:40',
    scheduledArrival: '11:05',
    platform: 'Platform 4',
    seatAvailabilityHint: 'Unverified sample schedule',
    dayOffset: 0,
  },
];

// Mutable runtime simulation state for local/mock demonstrations
let activeFogScenario = 'moderate_fog';
const manualDelayOverrides = new Map();

export function getActiveFogScenario() {
  return FOG_SCENARIOS[activeFogScenario] || FOG_SCENARIOS.moderate_fog;
}

export function setFogScenario(scenarioId) {
  if (!FOG_SCENARIOS[scenarioId]) {
    throw new Error(`Unknown fog scenario "${scenarioId}". Valid: ${Object.keys(FOG_SCENARIOS).join(', ')}`);
  }
  activeFogScenario = scenarioId;
  return FOG_SCENARIOS[scenarioId];
}

export function setTrainDelayOverride(trainNumber, delayMinutes, reason = null) {
  const key = String(trainNumber).trim().toUpperCase();
  if (delayMinutes === null || delayMinutes === undefined) {
    manualDelayOverrides.delete(key);
    return null;
  }
  const override = {
    delayMinutes: Math.max(-30, Math.min(480, Math.round(Number(delayMinutes)))),
    reason: reason || 'Simulated winter fog delay escalation (SAMPLE DATA).',
    updatedAt: new Date().toISOString(),
  };
  manualDelayOverrides.set(key, override);
  return override;
}

export function bumpTrainDelay(trainNumber, addMinutes = 30) {
  const key = String(trainNumber).trim().toUpperCase();
  const current = getMockTrainStatus(key);
  const nextDelay = Math.min(480, (current.delayMinutes || 0) + Math.round(Number(addMinutes)));
  return setTrainDelayOverride(
    key,
    nextDelay,
    `Simulated +${addMinutes} min winter fog escalation near outer signal (SAMPLE DATA).`
  );
}

export function clearMockOverrides() {
  manualDelayOverrides.clear();
  activeFogScenario = 'moderate_fog';
}

export function getMockDelayOverrides() {
  return Object.fromEntries(manualDelayOverrides.entries());
}

/**
 * Deterministic hash for trains not in the preset catalog so custom trains still
 * behave consistently across refreshes.
 */
function deterministicBaseDelay(trainNumber) {
  let hash = 0;
  const s = String(trainNumber || '');
  for (let i = 0; i < s.length; i += 1) {
    hash = (hash * 31 + s.charCodeAt(i)) % 97;
  }
  return (hash % 4) * 12 + 5; // 5, 17, 29, or 41 min
}

export function getMockTrainStatus(trainNumber, { journeyDate } = {}) {
  const key = String(trainNumber || '').trim().toUpperCase();
  const scenario = getActiveFogScenario();
  const catalogEntry = SAMPLE_TRAINS[key];
  const override = manualDelayOverrides.get(key);

  let delayMinutes;
  let delayReason;
  let weatherCondition;
  let visibilityMeters;

  if (override) {
    delayMinutes = override.delayMinutes;
    delayReason = override.reason;
    weatherCondition = delayMinutes >= 60 ? 'Dense Winter Fog' : scenario.weatherCondition;
    visibilityMeters = delayMinutes >= 60 ? 110 : scenario.visibilityMeters;
  } else if (catalogEntry) {
    // Under moderate_fog (baseline), return the realistic curated delay directly
    if (scenario.id === 'moderate_fog') {
      delayMinutes = catalogEntry.baseDelayMinutes;
      weatherCondition = catalogEntry.weatherCondition;
      visibilityMeters = catalogEntry.visibilityMeters;
    } else {
      delayMinutes = Math.max(
        0,
        Math.round(catalogEntry.baseDelayMinutes * scenario.multiplier + scenario.extraDelayMin)
      );
      weatherCondition = scenario.weatherCondition;
      visibilityMeters = scenario.visibilityMeters;
    }
    delayReason =
      delayMinutes <= 10
        ? 'Running near schedule with normal winter operations.'
        : catalogEntry.delayReason;
  } else {
    const base = deterministicBaseDelay(key);
    delayMinutes = Math.max(0, Math.round(base * scenario.multiplier + scenario.extraDelayMin));
    weatherCondition = scenario.weatherCondition;
    visibilityMeters = scenario.visibilityMeters;
    delayReason =
      delayMinutes <= 10
        ? 'Simulated sample schedule — running on time.'
        : `Simulated winter fog delay (${scenario.label}).`;
  }

  let runningStatus = 'ON_TIME';
  if (delayMinutes >= 60) runningStatus = 'SEVERELY_DELAYED';
  else if (delayMinutes >= 20) runningStatus = 'DELAYED';
  else if (delayMinutes > 5) runningStatus = 'SLIGHT_DELAY';

  const nowIso = new Date().toISOString();
  const isCancelled = false;
  const isDiverted = false;

  return {
    trainNumber: key,
    trainName: catalogEntry?.trainName || `Express ${key}`,
    route: catalogEntry?.route || 'Sample Corridor',
    journeyDate: journeyDate || nowIso.slice(0, 10),
    currentStation: catalogEntry?.currentLocation || 'En route (simulated)',
    lastReportedStation: catalogEntry?.currentLocation || 'Outer Signal (simulated)',
    currentLocation: catalogEntry?.currentLocation || 'En route (simulated)',
    scheduledArrival: null,
    expectedArrival: null,
    scheduledDeparture: null,
    expectedDeparture: null,
    delayMinutes,
    runningStatus,
    isCancelled,
    isDiverted,
    disruptionStatus: isCancelled ? 'CANCELLED' : isDiverted ? 'DIVERTED' : 'NORMAL',
    delayReason,
    weatherCondition,
    visibilityMeters,
    platform: catalogEntry?.platform || 'TBD (Sample)',
    fogScenario: scenario.id,
    dataSource: 'SAMPLE',
    sourceLabel: 'SAMPLE DATA',
    isLive: false,
    isStale: false,
    providerName: 'MockTrainProvider',
    lastUpdated: nowIso,
    lastSuccessfulUpdateAt: nowIso,
  };
}

export function getMockAlternativeCandidates({ connectingStation, connectingCode, destinationStation, destinationCode, excludeTrainNumber }) {
  const connCode = String(connectingCode || '').trim().toUpperCase();
  const destCode = String(destinationCode || '').trim().toUpperCase();
  const connName = String(connectingStation || '').trim().toLowerCase();
  const destName = String(destinationStation || '').trim().toLowerCase();
  const exclude = String(excludeTrainNumber || '').trim().toUpperCase();

  const matches = SAMPLE_ALTERNATIVES.filter((item) => {
    if (item.trainNumber.toUpperCase() === exclude) return false;
    const connMatch =
      (connCode && item.connectingCode === connCode) ||
      (connName && item.connectingStation.toLowerCase().includes(connName.split(' ')[0]));
    const destMatch =
      (destCode && item.destinationCode === destCode) ||
      (destName && item.destinationStation.toLowerCase().includes(destName.split(' ')[0]));
    return connMatch && destMatch;
  });

  // Fallback: match at least connecting station if destination isn't in catalog
  if (matches.length === 0) {
    const connOnly = SAMPLE_ALTERNATIVES.filter((item) => {
      if (item.trainNumber.toUpperCase() === exclude) return false;
      return (
        (connCode && item.connectingCode === connCode) ||
        (connName && item.connectingStation.toLowerCase().includes(connName.split(' ')[0]))
      );
    });
    return connOnly.slice(0, 3);
  }

  return matches;
}
