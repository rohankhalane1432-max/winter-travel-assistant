import { getConfig } from '../config/index.js';
import {
  confirmMockPasswordReset,
  getMockUserProfile,
  loginMockUser,
  registerMockUser,
  requestMockPasswordReset,
  resendMockEmailOtp,
  updateMockUserProfile,
  verifyMockEmailOtp,
} from '../services/mockAuthService.js';
import { requireAuth } from '../utils/auth.js';
import {
  badRequest,
  created,
  notFound,
  ok,
  parseBody,
  serverError,
  unauthorized,
} from '../utils/response.js';

/**
 * Local Mock Authentication Lambda Handlers.
 * On AWS (AUTH_MODE=cognito), the React frontend authenticates directly against
 * Amazon Cognito User Pools using AWS Amplify Auth, and API Gateway verifies JWTs.
 */

function ensureMockAuth() {
  const { auth } = getConfig();
  if (auth.mode !== 'mock') {
    return badRequest('Direct auth endpoints are disabled in Cognito mode. Use AWS Amplify Auth.');
  }
  return null;
}

export async function registerHandler(event) {
  const guard = ensureMockAuth();
  if (guard) return guard;
  const { data: body, error } = parseBody(event);
  if (error) return badRequest(error);
  try {
    return created(registerMockUser(body));
  } catch (err) {
    return badRequest(err.message);
  }
}

export async function verifyEmailHandler(event) {
  const guard = ensureMockAuth();
  if (guard) return guard;
  const { data: body, error } = parseBody(event);
  if (error) return badRequest(error);
  try {
    return ok(verifyMockEmailOtp(body));
  } catch (err) {
    return badRequest(err.message);
  }
}

export async function resendOtpHandler(event) {
  const guard = ensureMockAuth();
  if (guard) return guard;
  const { data: body, error } = parseBody(event);
  if (error) return badRequest(error);
  try {
    return ok(resendMockEmailOtp(body));
  } catch (err) {
    return badRequest(err.message);
  }
}

export async function loginHandler(event) {
  const guard = ensureMockAuth();
  if (guard) return guard;
  const { data: body, error } = parseBody(event);
  if (error) return badRequest(error);
  try {
    return ok(loginMockUser(body));
  } catch (err) {
    if (err.code === 'EMAIL_NOT_VERIFIED') {
      return {
        statusCode: 403,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': getConfig().corsAllowedOrigin,
          'Access-Control-Allow-Headers': 'Content-Type,Authorization',
        },
        body: JSON.stringify({
          success: false,
          error: {
            code: 'EMAIL_NOT_VERIFIED',
            message: err.message,
            devOtp: err.devOtp,
          },
        }),
      };
    }
    return unauthorized(err.message);
  }
}

export async function forgotPasswordHandler(event) {
  const guard = ensureMockAuth();
  if (guard) return guard;
  const { data: body, error } = parseBody(event);
  if (error) return badRequest(error);
  try {
    return ok(requestMockPasswordReset(body));
  } catch (err) {
    return badRequest(err.message);
  }
}

export async function resetPasswordHandler(event) {
  const guard = ensureMockAuth();
  if (guard) return guard;
  const { data: body, error } = parseBody(event);
  if (error) return badRequest(error);
  try {
    return ok(confirmMockPasswordReset(body));
  } catch (err) {
    return badRequest(err.message);
  }
}

export async function profileHandler(event) {
  const { user, errorResponse } = requireAuth(event);
  if (errorResponse) return errorResponse;

  const method = event?.requestContext?.http?.method || event?.httpMethod || 'GET';
  const { auth } = getConfig();

  if (method === 'GET') {
    if (auth.mode === 'mock') {
      const profile = getMockUserProfile(user.sub);
      return ok(profile || user);
    }
    return ok({
      sub: user.sub,
      userId: user.sub,
      email: user.email,
      name: user.name,
      emailVerified: true,
      authProvider: 'COGNITO',
    });
  }

  if (method === 'PUT' || method === 'PATCH') {
    const { data: body, error } = parseBody(event);
    if (error) return badRequest(error);
    if (auth.mode === 'mock') {
      const updated = updateMockUserProfile(user.sub, body);
      if (!updated) return notFound('User profile not found.');
      return ok(updated);
    }
    return ok({
      sub: user.sub,
      userId: user.sub,
      email: user.email,
      name: body.name || user.name,
      authProvider: 'COGNITO',
      note: 'Update profile attributes directly via Amplify updateUserAttributes in Cognito mode.',
    });
  }

  return serverError('Unsupported HTTP method.');
}
