import { getConfig } from '../config/index.js';
import { logger } from '../utils/logger.js';

/**
 * External Railway API Provider (LIVE DATA when configured and verified).
 *
 * Security & Honesty Rules:
 * - Reads API URL and API key strictly from backend environment variables.
 * - Never scrapes NTES or calls undocumented private endpoints.
 * - Returns dataSource: 'LIVE' ONLY on verified HTTP 200 JSON responses with
 *   valid delay/status fields.
 * - Handles auth errors (401/403), rate limits (429), timeouts, network errors,
 *   and malformed payloads gracefully with limited retries + exponential backoff.
 *
 * Supported provider schemas (`RAILWAY_API_PROVIDER_TYPE`):
 * 1. `generic`        – Standard JSON object containing delayMinutes / delay / status fields
 * 2. `rapidapi_irctc` – Documented RapidAPI IRCTC-style liveTrainStatus envelope
 *                       (fields such as `data.current_station_name`, `data.delay`, `data.upcoming_stations`)
 */

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function classifyRunningStatus(delayMinutes, isCancelled, isDiverted, explicitStatus) {
  if (isCancelled) return 'CANCELLED';
  if (isDiverted) return 'DIVERTED';
  if (explicitStatus && typeof explicitStatus === 'string') {
    const up = explicitStatus.toUpperCase();
    if (up.includes('CANCEL')) return 'CANCELLED';
    if (up.includes('DIVERT')) return 'DIVERTED';
  }
  if (delayMinutes >= 60) return 'SEVERELY_DELAYED';
  if (delayMinutes >= 20) return 'DELAYED';
  if (delayMinutes > 5) return 'SLIGHT_DELAY';
  return 'ON_TIME';
}

export function mapExternalPayloadToInternal(
  payload,
  trainNumber,
  journeyDate,
  providerType = 'generic'
) {
  if (!payload || typeof payload !== 'object') {
    return null;
  }

  // Handle explicit API-level failure envelopes
  if (payload.status === false || payload.success === false) {
    return null;
  }

  const record = payload.data && typeof payload.data === 'object' ? payload.data : payload;
  const nowIso = new Date().toISOString();

  // Extract delay across documented generic and RapidAPI IRCTC-style schemas
  let rawDelay =
    record.delayMinutes ??
    record.delay_minutes ??
    record.delay ??
    record.lateByMinutes ??
    record.late_min ??
    record.eta_delay;

  // Support nested rapidapi_irctc style `status_as_of` / `current_station.delay`
  if ((rawDelay === undefined || rawDelay === null) && providerType === 'rapidapi_irctc') {
    if (record.current_station && typeof record.current_station === 'object') {
      rawDelay = record.current_station.delay ?? record.current_station.delay_minutes;
    } else if (typeof record.status_message === 'string') {
      const m = record.status_message.match(/(\d+)\s*(min|minute|minutes)/i);
      if (m) rawDelay = Number(m[1]);
      else if (/right time|on time/i.test(record.status_message)) rawDelay = 0;
    }
  }

  const isCancelled = Boolean(
    record.isCancelled ??
      record.is_cancelled ??
      record.cancelled ??
      String(record.status || record.runningStatus || '').toUpperCase().includes('CANCEL')
  );
  const isDiverted = Boolean(
    record.isDiverted ??
      record.is_diverted ??
      record.diverted ??
      String(record.status || record.runningStatus || '').toUpperCase().includes('DIVERT')
  );

  // Allow cancelled/diverted trains even if delay is omitted
  if ((rawDelay === undefined || rawDelay === null || Number.isNaN(Number(rawDelay))) && !isCancelled && !isDiverted) {
    return null;
  }

  const delayMinutes = rawDelay !== undefined && rawDelay !== null && !Number.isNaN(Number(rawDelay))
    ? Math.round(Number(rawDelay))
    : 0;

  const runningStatus = classifyRunningStatus(
    delayMinutes,
    isCancelled,
    isDiverted,
    record.runningStatus || record.running_status || record.status
  );

  const currentStation =
    record.currentStation ||
    record.current_station_name ||
    record.currentLocation ||
    (record.current_station && typeof record.current_station === 'object'
      ? record.current_station.station_name
      : '') ||
    'Reported by API';

  const lastReportedStation =
    record.lastReportedStation ||
    record.last_reported_station ||
    record.last_station_name ||
    currentStation;

  return {
    trainNumber: String(record.trainNumber || record.train_number || trainNumber).toUpperCase(),
    trainName: record.trainName || record.train_name || `Train ${trainNumber}`,
    journeyDate: journeyDate || record.journeyDate || record.start_date || nowIso.slice(0, 10),
    currentStation,
    lastReportedStation,
    currentLocation: currentStation,
    scheduledArrival: record.scheduledArrival || record.scheduled_arrival || record.sta || null,
    expectedArrival: record.expectedArrival || record.expected_arrival || record.eta || null,
    scheduledDeparture: record.scheduledDeparture || record.scheduled_departure || record.std || null,
    expectedDeparture: record.expectedDeparture || record.expected_departure || record.etd || null,
    delayMinutes,
    runningStatus,
    isCancelled,
    isDiverted,
    disruptionStatus: isCancelled ? 'CANCELLED' : isDiverted ? 'DIVERTED' : 'NORMAL',
    delayReason:
      record.delayReason ||
      record.delay_reason ||
      record.status_message ||
      record.message ||
      'Reported by external railway API.',
    weatherCondition: record.weatherCondition || record.weather || 'Not reported by API',
    visibilityMeters: record.visibilityMeters ?? null,
    platform: record.platform || record.platform_number || record.expectedPlatform || 'Not reported',
    dataSource: 'LIVE',
    sourceLabel: 'LIVE',
    isLive: true,
    isStale: false,
    providerName: `RailwayApiProvider:${providerType}`,
    lastUpdated: record.lastUpdated || record.updated_at || nowIso,
    lastSuccessfulUpdateAt: nowIso,
  };
}

export function buildUnavailableStatus(
  trainNumber,
  reason,
  journeyDate = null,
  errorCode = 'UNAVAILABLE'
) {
  return {
    trainNumber: String(trainNumber || '').toUpperCase(),
    trainName: `Train ${trainNumber}`,
    journeyDate,
    currentStation: 'Unavailable',
    lastReportedStation: 'Unavailable',
    currentLocation: 'Unavailable',
    scheduledArrival: null,
    expectedArrival: null,
    scheduledDeparture: null,
    expectedDeparture: null,
    delayMinutes: null,
    runningStatus: 'UNAVAILABLE',
    isCancelled: false,
    isDiverted: false,
    disruptionStatus: 'UNKNOWN',
    delayReason: reason,
    weatherCondition: 'Unavailable',
    visibilityMeters: null,
    platform: 'Unavailable',
    dataSource: 'UNAVAILABLE',
    sourceLabel: 'UNAVAILABLE',
    isLive: false,
    isStale: false,
    errorCode,
    error: reason,
    providerName: 'RailwayApiProvider',
    lastUpdated: new Date().toISOString(),
    lastSuccessfulUpdateAt: null,
  };
}

export async function fetchLiveTrainStatus(
  trainNumber,
  { journeyDate, fetchImpl = fetch, retryDelayBaseMs = 350 } = {}
) {
  const { railwayApi } = getConfig();

  if (!railwayApi.url || !railwayApi.apiKey) {
    return buildUnavailableStatus(
      trainNumber,
      'External Railway API credentials are not configured. Set RAILWAY_API_URL and RAILWAY_API_KEY in backend environment variables.',
      journeyDate,
      'MISSING_CREDENTIALS'
    );
  }

  let lastError = 'Unknown railway API error.';
  let lastErrorCode = 'NETWORK_ERROR';
  const maxAttempts = 1 + railwayApi.maxRetries;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), railwayApi.timeoutMs);

    try {
      const url = new URL(railwayApi.url);
      if (railwayApi.providerType === 'rapidapi_irctc') {
        url.searchParams.set('trainNo', String(trainNumber).toUpperCase());
        if (journeyDate) url.searchParams.set('startDay', '0');
      } else {
        url.searchParams.set('trainNumber', String(trainNumber).toUpperCase());
        if (journeyDate) url.searchParams.set('date', journeyDate);
      }

      const headers = {
        Accept: 'application/json',
        'X-API-Key': railwayApi.apiKey,
      };
      if (railwayApi.host) {
        headers['X-RapidAPI-Host'] = railwayApi.host;
        headers['X-RapidAPI-Key'] = railwayApi.apiKey;
      }

      const res = await fetchImpl(url.toString(), {
        method: 'GET',
        headers,
        signal: controller.signal,
      });

      clearTimeout(timer);

      // Auth failure — do NOT retry
      if (res.status === 401 || res.status === 403) {
        const msg = `External Railway API authentication failed (HTTP ${res.status}). Check RAILWAY_API_KEY / subscription.`;
        logger.warn('Railway API auth failed', { trainNumber, status: res.status });
        return buildUnavailableStatus(trainNumber, msg, journeyDate, 'AUTH_FAILED');
      }

      // Rate limit — do NOT aggressively retry
      if (res.status === 429) {
        const retryAfter = res.headers?.get?.('retry-after');
        const msg = `External Railway API rate limit reached (HTTP 429)${retryAfter ? `. Retry after ${retryAfter}s.` : '.'}`;
        logger.warn('Railway API rate limited', { trainNumber, status: 429 });
        return buildUnavailableStatus(trainNumber, msg, journeyDate, 'RATE_LIMITED');
      }

      if (!res.ok) {
        lastError = `External Railway API returned HTTP ${res.status}.`;
        lastErrorCode = `HTTP_${res.status}`;
        // Retry only 5xx server errors
        if (res.status >= 500 && attempt < maxAttempts) {
          await sleep(retryDelayBaseMs * Math.pow(2, attempt - 1));
          continue;
        }
        return buildUnavailableStatus(trainNumber, lastError, journeyDate, lastErrorCode);
      }

      let json;
      try {
        json = await res.json();
      } catch {
        return buildUnavailableStatus(
          trainNumber,
          'External Railway API returned invalid JSON.',
          journeyDate,
          'INVALID_JSON'
        );
      }

      const mapped = mapExternalPayloadToInternal(
        json,
        trainNumber,
        journeyDate,
        railwayApi.providerType
      );
      if (!mapped) {
        return buildUnavailableStatus(
          trainNumber,
          'External Railway API response did not match the expected schema (missing delay/status fields).',
          journeyDate,
          'SCHEMA_MISMATCH'
        );
      }

      return mapped;
    } catch (err) {
      clearTimeout(timer);
      if (err.name === 'AbortError') {
        lastError = `External Railway API timed out after ${railwayApi.timeoutMs} ms.`;
        lastErrorCode = 'TIMEOUT';
      } else {
        lastError = `External Railway API request failed: ${err.message}`;
        lastErrorCode = 'NETWORK_ERROR';
      }
      logger.warn('External railway API attempt failed', {
        trainNumber,
        attempt,
        maxAttempts,
        error: lastError,
      });

      if (attempt < maxAttempts) {
        await sleep(retryDelayBaseMs * Math.pow(2, attempt - 1));
      }
    }
  }

  return buildUnavailableStatus(trainNumber, lastError, journeyDate, lastErrorCode);
}
