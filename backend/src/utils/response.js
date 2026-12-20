import { getConfig } from '../config/index.js';

export function corsHeaders() {
  const { corsAllowedOrigin } = getConfig();
  return {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': corsAllowedOrigin,
    'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Request-Id',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
  };
}

export function buildResponse(statusCode, payload) {
  return {
    statusCode,
    headers: corsHeaders(),
    body: JSON.stringify(payload),
  };
}

export const ok = (data, meta = {}) =>
  buildResponse(200, { success: true, data, ...meta });

export const created = (data, meta = {}) =>
  buildResponse(201, { success: true, data, ...meta });

export const badRequest = (message, details = []) =>
  buildResponse(400, {
    success: false,
    error: { code: 'VALIDATION_ERROR', message, details },
  });

export const unauthorized = (message = 'Authentication required.') =>
  buildResponse(401, {
    success: false,
    error: { code: 'UNAUTHORIZED', message },
  });

export const forbidden = (message = 'You do not have permission to access this resource.') =>
  buildResponse(403, {
    success: false,
    error: { code: 'FORBIDDEN', message },
  });

export const notFound = (message = 'Resource not found') =>
  buildResponse(404, {
    success: false,
    error: { code: 'NOT_FOUND', message },
  });

export const serverError = (message = 'Internal server error', code = 'INTERNAL_ERROR') =>
  buildResponse(500, {
    success: false,
    error: { code, message },
  });

export function parseBody(event) {
  if (!event || event.body === undefined || event.body === null || event.body === '') {
    return { data: {}, error: null };
  }
  try {
    const raw = event.isBase64Encoded
      ? Buffer.from(event.body, 'base64').toString('utf8')
      : event.body;
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { data: null, error: 'Request body must be a JSON object.' };
    }
    return { data: parsed, error: null };
  } catch {
    return { data: null, error: 'Invalid JSON in request body.' };
  }
}

export function getQueryParam(event, name, fallback = undefined) {
  const value = event?.queryStringParameters?.[name];
  return value !== undefined && value !== '' ? value : fallback;
}

export function getPathParam(event, name) {
  return event?.pathParameters?.[name] || undefined;
}
