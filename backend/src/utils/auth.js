import crypto from 'node:crypto';
import { getConfig } from '../config/index.js';
import { unauthorized } from './response.js';

/**
 * Authentication & Authorization Utility.
 *
 * Security invariants:
 * - On AWS (AUTH_MODE=cognito), API Gateway HTTP API validates the Cognito JWT
 *   and injects verified claims into `event.requestContext.authorizer.jwt.claims`.
 *   We strictly read `claims.sub` and NEVER trust a userId/passengerId from the
 *   request body, query string, or arbitrary headers.
 * - In local mock mode (AUTH_MODE=mock), local auth endpoints issue HMAC-SHA256
 *   signed JWTs using `localJwtSecret`. Every private endpoint verifies signature
 *   and expiration, extracting the verified `sub` claim identically.
 */

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

export function signLocalJwt(payload = {}) {
  const { auth } = getConfig();
  const nowSec = Math.floor(Date.now() / 1000);
  const header = { alg: 'HS256', typ: 'JWT' };
  const claims = {
    iss: 'railguard-local-mock-cognito',
    iat: nowSec,
    exp: nowSec + auth.tokenTtlSeconds,
    ...payload,
  };
  const signingInput = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(JSON.stringify(claims))}`;
  const signature = crypto
    .createHmac('sha256', auth.localJwtSecret)
    .update(signingInput)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${signingInput}.${signature}`;
}

export function verifyLocalJwt(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  const { auth } = getConfig();
  const signingInput = `${headerB64}.${payloadB64}`;
  const expectedSig = crypto
    .createHmac('sha256', auth.localJwtSecret)
    .update(signingInput)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const sigBuf = Buffer.from(sigB64);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const claims = JSON.parse(base64UrlDecode(payloadB64));
    const nowSec = Math.floor(Date.now() / 1000);
    if (!claims.sub || (claims.exp && claims.exp < nowSec)) {
      return null;
    }
    return claims;
  } catch {
    return null;
  }
}

export function extractBearerToken(event) {
  const headers = event?.headers || {};
  const rawAuth = headers.authorization || headers.Authorization || '';
  if (typeof rawAuth === 'string' && rawAuth.startsWith('Bearer ')) {
    return rawAuth.slice(7).trim();
  }
  return '';
}

/**
 * Extracts verified authenticated user claims from the Lambda event.
 * Never trusts body/query userId or passengerId!
 *
 * Returns `{ sub, email, name, authProvider }` or `null` if unauthenticated.
 */
export function getAuthenticatedUser(event) {
  // 1. Primary path: API Gateway HTTP API Cognito JWT Authorizer claims
  const authorizerClaims =
    event?.requestContext?.authorizer?.jwt?.claims ||
    event?.requestContext?.authorizer?.claims ||
    null;

  if (authorizerClaims?.sub) {
    return {
      sub: String(authorizerClaims.sub),
      email: authorizerClaims.email ? String(authorizerClaims.email) : '',
      name: authorizerClaims.name
        ? String(authorizerClaims.name)
        : authorizerClaims['cognito:username'] || authorizerClaims.email || 'Traveler',
      authProvider: 'COGNITO',
    };
  }

  // 2. Local mock auth path (ONLY allowed when AUTH_MODE=mock)
  const { auth } = getConfig();
  if (auth.mode === 'mock') {
    const token = extractBearerToken(event);
    const claims = verifyLocalJwt(token);
    if (claims?.sub) {
      return {
        sub: String(claims.sub),
        email: claims.email ? String(claims.email) : '',
        name: claims.name ? String(claims.name) : 'Traveler',
        authProvider: 'MOCK_COGNITO',
      };
    }
  }

  return null;
}

/**
 * Helper guard for private Lambda handlers.
 * Returns `{ user, errorResponse }`.
 */
export function requireAuth(event) {
  const user = getAuthenticatedUser(event);
  if (!user) {
    return {
      user: null,
      errorResponse: unauthorized('Valid authentication token is required to access this resource.'),
    };
  }
  return { user, errorResponse: null };
}
