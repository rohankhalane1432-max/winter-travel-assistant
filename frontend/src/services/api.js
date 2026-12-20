import { authService } from './authService.js';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

/**
 * Authenticated API client.
 * Always attaches `Authorization: Bearer <JWT>` for private endpoints.
 * NEVER sends spoofable userId / passengerId identity headers — the backend
 * strictly extracts the verified Cognito `sub` claim from the JWT.
 */
async function request(path, options = {}, { auth = true } = {}) {
  const url = `${API_BASE}${path}`;
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (auth) {
    const token = await authService.getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let response;
  try {
    response = await fetch(url, { ...options, headers });
  } catch (err) {
    throw new Error(
      `Unable to reach backend API at ${API_BASE}. Make sure the backend server is running (${err.message}).`
    );
  }

  let json = null;
  try {
    json = await response.json();
  } catch {
    json = null;
  }

  if (!response.ok || (json && json.success === false)) {
    const details = json?.error?.details;
    const msg = json?.error?.message || `Request failed with HTTP ${response.status}`;
    const err = new Error(
      Array.isArray(details) && details.length ? `${msg} ${details.join(' ')}` : msg
    );
    err.status = response.status;
    err.code = json?.error?.code;
    err.details = details || [];
    throw err;
  }

  return json;
}

export const api = {
  getSystemStatus: () => request('/system/status', { method: 'GET' }, { auth: false }),

  searchTrains: (query, limit = 12) => {
    const qs = new URLSearchParams({ q: query, limit: String(limit) });
    return request(`/trains/search?${qs.toString()}`, { method: 'GET' }, { auth: false });
  },

  getTrainInfo: (trainNumber) =>
    request(`/trains/${encodeURIComponent(trainNumber)}`, { method: 'GET' }, { auth: false }),

  listJourneys: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.status && params.status !== 'ALL') qs.set('status', params.status);
    if (params.riskLevel && params.riskLevel !== 'ALL') qs.set('riskLevel', params.riskLevel);
    if (params.search) qs.set('search', params.search);
    if (params.includeHistory) qs.set('includeHistory', 'true');
    const query = qs.toString();
    return request(`/journeys${query ? `?${query}` : ''}`, { method: 'GET' });
  },

  getJourney: (journeyId) =>
    request(`/journeys/${encodeURIComponent(journeyId)}`, { method: 'GET' }),

  createJourney: (payload) =>
    request('/journeys', { method: 'POST', body: JSON.stringify(payload) }),

  updateJourney: (journeyId, payload) =>
    request(`/journeys/${encodeURIComponent(journeyId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteJourney: (journeyId) =>
    request(`/journeys/${encodeURIComponent(journeyId)}`, { method: 'DELETE' }),

  calculateRisk: (journeyId, extra = {}) =>
    request(`/journeys/${encodeURIComponent(journeyId)}/risk`, {
      method: 'POST',
      body: JSON.stringify(extra),
    }),

  calculateRiskAdHoc: (payload) =>
    request('/risk/calculate', { method: 'POST', body: JSON.stringify(payload) }),

  getAlternatives: (journeyId) =>
    request(`/journeys/${encodeURIComponent(journeyId)}/alternatives`, { method: 'GET' }),

  listNotifications: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.severity && params.severity !== 'ALL') qs.set('severity', params.severity);
    if (params.unreadOnly) qs.set('unreadOnly', 'true');
    const query = qs.toString();
    return request(`/notifications${query ? `?${query}` : ''}`, { method: 'GET' });
  },

  markNotificationRead: (notificationId, read = true) =>
    request(`/notifications/${encodeURIComponent(notificationId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ read }),
    }),

  markAllNotificationsRead: () =>
    request('/notifications/read-all', { method: 'POST', body: JSON.stringify({}) }),

  runMonitorNow: ({ skipCache = false } = {}) =>
    request('/monitor/run', { method: 'POST', body: JSON.stringify({ skipCache }) }),

  simulateFog: (payload) =>
    request('/simulate/fog', { method: 'POST', body: JSON.stringify(payload) }),
};
