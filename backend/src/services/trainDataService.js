import { getConfig } from '../config/index.js';
import {
  FOG_SCENARIOS,
  bumpTrainDelay,
  clearMockOverrides,
  getActiveFogScenario,
  getMockDelayOverrides,
  getMockTrainStatus,
  setFogScenario,
  setTrainDelayOverride,
} from '../providers/mockTrainProvider.js';
import {
  buildUnavailableStatus,
  fetchLiveTrainStatus,
} from '../providers/railwayApiProvider.js';
import {
  canMakeExternalApiRequest,
  clearTrainStatusCache,
  getCacheAndUsageStats,
  getCachedTrainStatus,
  recordExternalApiAttempt,
  setCachedTrainStatus,
} from './trainDataCache.js';

export function getProviderMetadata() {
  const config = getConfig();
  const liveConfigured = Boolean(config.railwayApi.url && config.railwayApi.apiKey);
  return {
    trainDataProvider: config.trainDataProvider,
    mode: config.trainDataProvider === 'railway_api' ? 'live' : 'mock',
    providerType: config.railwayApi.providerType,
    allowMockFallback: config.allowMockFallback,
    activeLabel:
      config.trainDataProvider === 'railway_api'
        ? liveConfigured
          ? `LIVE (Railway API · ${config.railwayApi.providerType})`
          : 'UNAVAILABLE (Live API Missing Credentials)'
        : 'SAMPLE DATA (Mock Provider)',
    liveConfigured,
    railwayApiUrlSet: Boolean(config.railwayApi.url),
    railwayApiKeySet: Boolean(config.railwayApi.apiKey),
    fogScenario: config.trainDataProvider === 'mock' ? getActiveFogScenario() : null,
    availableFogScenarios: Object.values(FOG_SCENARIOS),
    activeOverrides: config.trainDataProvider === 'mock' ? getMockDelayOverrides() : {},
    cacheAndUsage: getCacheAndUsageStats(),
  };
}

export async function getTrainStatus(trainNumber, options = {}) {
  const config = getConfig();
  const { journeyDate, skipCache = false } = options;

  // Mock provider mode (zero API credentials required)
  if (config.trainDataProvider === 'mock') {
    const sample = getMockTrainStatus(trainNumber, { journeyDate });
    return sample;
  }

  // Live Railway API mode with caching & rate-limit budget protection
  if (!skipCache) {
    const cached = getCachedTrainStatus(trainNumber, journeyDate);
    if (cached) {
      return cached;
    }
  }

  if (!canMakeExternalApiRequest()) {
    const stale = getCachedTrainStatus(trainNumber, journeyDate, { allowStale: true });
    if (stale) return stale;
    if (config.allowMockFallback) {
      const sample = getMockTrainStatus(trainNumber, { journeyDate });
      return {
        ...sample,
        fallbackReason: 'Daily Railway API limit reached; explicit ALLOW_MOCK_FALLBACK=true enabled.',
      };
    }
    return buildUnavailableStatus(
      trainNumber,
      `Daily Railway API request limit (${config.railwayApi.dailyLimit}) reached.`,
      journeyDate,
      'DAILY_LIMIT_REACHED'
    );
  }

  const result = await fetchLiveTrainStatus(trainNumber, options);
  recordExternalApiAttempt({
    success: result.dataSource === 'LIVE',
    errorMessage: result.error || null,
  });

  if (result.dataSource === 'LIVE') {
    setCachedTrainStatus(trainNumber, journeyDate, result);
    return result;
  }

  // On failure: return STALE cached value if available, never pretend it is LIVE
  const stale = getCachedTrainStatus(trainNumber, journeyDate, { allowStale: true });
  if (stale) {
    return {
      ...stale,
      fallbackReason: result.error,
    };
  }

  // Explicit opt-in fallback to clearly labeled SAMPLE DATA only
  if (config.allowMockFallback) {
    const sample = getMockTrainStatus(trainNumber, { journeyDate });
    return {
      ...sample,
      fallbackReason: `Railway API unavailable (${result.error}). Fell back to SAMPLE DATA because ALLOW_MOCK_FALLBACK=true.`,
    };
  }

  return result;
}

export async function getJourneyTrainStatuses(journey, options = {}) {
  const [firstTrain, connectingTrain] = await Promise.all([
    getTrainStatus(journey.firstTrainNumber, { journeyDate: journey.journeyDate, ...options }),
    getTrainStatus(journey.connectingTrainNumber, { journeyDate: journey.journeyDate, ...options }),
  ]);

  let dataSource = 'SAMPLE';
  if (firstTrain.dataSource === 'LIVE' && connectingTrain.dataSource === 'LIVE') {
    dataSource = 'LIVE';
  } else if (firstTrain.dataSource === 'STALE' || connectingTrain.dataSource === 'STALE') {
    dataSource = 'STALE';
  } else if (firstTrain.dataSource === 'UNAVAILABLE' && connectingTrain.dataSource === 'UNAVAILABLE') {
    dataSource = 'UNAVAILABLE';
  } else if (firstTrain.dataSource === 'UNAVAILABLE') {
    dataSource = 'UNAVAILABLE';
  } else if (firstTrain.dataSource === 'LIVE' || connectingTrain.dataSource === 'LIVE') {
    dataSource = 'PARTIAL_LIVE';
  }

  const labelMap = {
    LIVE: 'LIVE',
    STALE: 'STALE',
    UNAVAILABLE: 'UNAVAILABLE',
    PARTIAL_LIVE: 'PARTIAL LIVE',
    SAMPLE: 'SAMPLE DATA',
  };

  return {
    firstTrain,
    connectingTrain,
    dataSource,
    sourceLabel: labelMap[dataSource] || 'SAMPLE DATA',
    isLive: dataSource === 'LIVE',
    isStale: dataSource === 'STALE',
    lastSuccessfulUpdateAt:
      firstTrain.lastSuccessfulUpdateAt || connectingTrain.lastSuccessfulUpdateAt || null,
  };
}

export {
  setFogScenario,
  bumpTrainDelay,
  setTrainDelayOverride,
  clearMockOverrides,
  clearTrainStatusCache,
  getActiveFogScenario,
  FOG_SCENARIOS,
};
