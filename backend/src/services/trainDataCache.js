import { getConfig } from '../config/index.js';

/**
 * In-memory Train Status Cache & API Rate-Limit Budget Tracker.
 *
 * Avoids duplicate calls to external railway APIs when multiple active journeys
 * share the same train number + journey date, and tracks stale status detection.
 */

const cache = new Map(); // key: `${trainNumber}#${journeyDate || 'TODAY'}`
const usage = {
  dateKey: new Date().toISOString().slice(0, 10),
  dailyRequests: 0,
  lastApiSuccessAt: null,
  lastApiErrorAt: null,
  lastApiErrorMessage: null,
  cacheHits: 0,
  cacheMisses: 0,
};

function rolloverDayIfNeeded() {
  const today = new Date().toISOString().slice(0, 10);
  if (usage.dateKey !== today) {
    usage.dateKey = today;
    usage.dailyRequests = 0;
  }
}

export function cacheKeyForTrain(trainNumber, journeyDate) {
  return `${String(trainNumber || '').trim().toUpperCase()}#${journeyDate || 'TODAY'}`;
}

export function getCachedTrainStatus(trainNumber, journeyDate, { allowStale = false } = {}) {
  const { cache: cacheCfg } = getConfig();
  const key = cacheKeyForTrain(trainNumber, journeyDate);
  const entry = cache.get(key);
  if (!entry) {
    usage.cacheMisses += 1;
    return null;
  }

  const ageMs = Date.now() - entry.cachedAtMs;
  const ttlMs = cacheCfg.ttlSeconds * 1000;
  const staleMs = cacheCfg.staleThresholdMinutes * 60_000;

  if (ageMs <= ttlMs) {
    usage.cacheHits += 1;
    return {
      ...entry.status,
      cacheStatus: 'HIT',
      ageMinutes: Math.round(ageMs / 60_000),
    };
  }

  if (allowStale && ageMs <= staleMs * 4) {
    return {
      ...entry.status,
      dataSource: entry.status.dataSource === 'LIVE' ? 'STALE' : entry.status.dataSource,
      sourceLabel: entry.status.dataSource === 'LIVE' ? 'STALE' : entry.status.sourceLabel,
      isLive: false,
      isStale: true,
      cacheStatus: 'STALE',
      ageMinutes: Math.round(ageMs / 60_000),
    };
  }

  usage.cacheMisses += 1;
  return null;
}

export function setCachedTrainStatus(trainNumber, journeyDate, status) {
  if (!status || status.dataSource === 'UNAVAILABLE') return;
  const key = cacheKeyForTrain(trainNumber, journeyDate);
  cache.set(key, {
    status,
    cachedAtMs: Date.now(),
  });
  if (status.dataSource === 'LIVE') {
    usage.lastApiSuccessAt = status.lastSuccessfulUpdateAt || new Date().toISOString();
  }
}

export function canMakeExternalApiRequest() {
  rolloverDayIfNeeded();
  const { railwayApi } = getConfig();
  return usage.dailyRequests < railwayApi.dailyLimit;
}

export function recordExternalApiAttempt({ success, errorMessage = null } = {}) {
  rolloverDayIfNeeded();
  usage.dailyRequests += 1;
  const now = new Date().toISOString();
  if (success) {
    usage.lastApiSuccessAt = now;
    usage.lastApiErrorMessage = null;
  } else {
    usage.lastApiErrorAt = now;
    usage.lastApiErrorMessage = errorMessage;
  }
}

export function getCacheAndUsageStats() {
  rolloverDayIfNeeded();
  const { railwayApi, cache: cacheCfg } = getConfig();
  return {
    cachedTrainsCount: cache.size,
    cacheHits: usage.cacheHits,
    cacheMisses: usage.cacheMisses,
    cacheTtlSeconds: cacheCfg.ttlSeconds,
    staleThresholdMinutes: cacheCfg.staleThresholdMinutes,
    dailyRequestsUsed: usage.dailyRequests,
    dailyRequestLimit: railwayApi.dailyLimit,
    maxRequestsPerRun: railwayApi.maxRequestsPerRun,
    remainingToday: Math.max(0, railwayApi.dailyLimit - usage.dailyRequests),
    lastSuccessfulUpdateAt: usage.lastApiSuccessAt,
    lastErrorAt: usage.lastApiErrorAt,
    lastErrorMessage: usage.lastApiErrorMessage,
    dateKey: usage.dateKey,
  };
}

export function clearTrainStatusCache() {
  cache.clear();
  usage.cacheHits = 0;
  usage.cacheMisses = 0;
  usage.dailyRequests = 0;
  usage.lastApiSuccessAt = null;
  usage.lastApiErrorAt = null;
  usage.lastApiErrorMessage = null;
}
