import { Amplify } from 'aws-amplify';
import {
  confirmResetPassword,
  confirmSignUp,
  fetchAuthSession,
  fetchUserAttributes,
  getCurrentUser,
  resendSignUpCode,
  resetPassword,
  signIn,
  signOut,
  signUp,
  updateUserAttributes,
} from 'aws-amplify/auth';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
const COGNITO_POOL_ID = import.meta.env.VITE_COGNITO_USER_POOL_ID || '';
const COGNITO_CLIENT_ID = import.meta.env.VITE_COGNITO_CLIENT_ID || '';

export const isCognitoConfigured = Boolean(COGNITO_POOL_ID && COGNITO_CLIENT_ID);

if (isCognitoConfigured) {
  Amplify.configure({
    Auth: {
      Cognito: {
        userPoolId: COGNITO_POOL_ID,
        userPoolClientId: COGNITO_CLIENT_ID,
        loginWith: { email: true },
      },
    },
  });
}

const TOKEN_STORAGE_KEY = 'railguard_auth_token';
const USER_STORAGE_KEY = 'railguard_auth_user';

async function mockAuthFetch(path, options = {}, token = null) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const json = await res.json().catch(() => null);
  if (!res.ok || (json && json.success === false)) {
    const err = new Error(json?.error?.message || `Auth request failed (HTTP ${res.status})`);
    err.code = json?.error?.code;
    err.devOtp = json?.error?.devOtp;
    throw err;
  }
  return json.data;
}

export const authService = {
  mode: isCognitoConfigured ? 'cognito' : 'mock',

  async getSession() {
    if (isCognitoConfigured) {
      try {
        await getCurrentUser();
        const session = await fetchAuthSession();
        const idToken = session?.tokens?.idToken?.toString() || null;
        if (!idToken) return null;
        const attrs = await fetchUserAttributes();
        return {
          token: idToken,
          user: {
            sub: attrs.sub || session.userSub || '',
            userId: attrs.sub || session.userSub || '',
            name: attrs.name || attrs.email || 'Traveler',
            email: attrs.email || '',
            phoneNumber: attrs.phone_number || '',
            emailVerified: attrs.email_verified === 'true',
            authProvider: 'COGNITO',
          },
        };
      } catch {
        return null;
      }
    }

    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) return null;
    try {
      const profile = await mockAuthFetch('/auth/profile', { method: 'GET' }, token);
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(profile));
      return { token, user: profile };
    } catch {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(USER_STORAGE_KEY);
      return null;
    }
  },

  async getToken() {
    if (isCognitoConfigured) {
      try {
        const session = await fetchAuthSession();
        return session?.tokens?.idToken?.toString() || null;
      } catch {
        return null;
      }
    }
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  },

  async register({ name, email, password, phoneNumber = '' }) {
    if (isCognitoConfigured) {
      const userAttributes = { email: email.trim().toLowerCase(), name: name.trim() };
      if (phoneNumber.trim()) userAttributes.phone_number = phoneNumber.trim();
      const res = await signUp({
        username: email.trim().toLowerCase(),
        password,
        options: { userAttributes },
      });
      return {
        requiresVerification: !res.isSignUpComplete,
        message: 'Verification OTP sent to your email address.',
        devOtp: null,
      };
    }

    return mockAuthFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password, phoneNumber }),
    });
  },

  async verifyEmail({ email, code }) {
    if (isCognitoConfigured) {
      await confirmSignUp({
        username: email.trim().toLowerCase(),
        confirmationCode: code.trim(),
      });
      return { verified: true, message: 'Email verified successfully. You can now sign in.' };
    }
    return mockAuthFetch('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ email, code }),
    });
  },

  async resendOtp({ email }) {
    if (isCognitoConfigured) {
      await resendSignUpCode({ username: email.trim().toLowerCase() });
      return { sent: true, message: 'A new verification OTP has been sent to your email.' };
    }
    return mockAuthFetch('/auth/resend-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  async login({ email, password }) {
    if (isCognitoConfigured) {
      const res = await signIn({
        username: email.trim().toLowerCase(),
        password,
      });
      if (res.nextStep?.signInStep === 'CONFIRM_SIGN_UP') {
        const err = new Error('Please verify your email address before signing in.');
        err.code = 'EMAIL_NOT_VERIFIED';
        throw err;
      }
      const session = await this.getSession();
      if (!session) throw new Error('Unable to establish authenticated session.');
      return session;
    }

    const data = await mockAuthFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    localStorage.setItem(TOKEN_STORAGE_KEY, data.token);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data.user));
    return data;
  },

  async forgotPassword({ email }) {
    if (isCognitoConfigured) {
      await resetPassword({ username: email.trim().toLowerCase() });
      return {
        sent: true,
        message: 'If an account exists, a password reset OTP has been sent to your email.',
        devOtp: null,
      };
    }
    return mockAuthFetch('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  async confirmPasswordReset({ email, code, newPassword }) {
    if (isCognitoConfigured) {
      await confirmResetPassword({
        username: email.trim().toLowerCase(),
        confirmationCode: code.trim(),
        newPassword,
      });
      return { reset: true, message: 'Password reset successfully. You can now sign in.' };
    }
    return mockAuthFetch('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email, code, newPassword }),
    });
  },

  async updateProfile({ name, phoneNumber }) {
    if (isCognitoConfigured) {
      const attrs = {};
      if (name !== undefined) attrs.name = String(name).trim();
      if (phoneNumber !== undefined) attrs.phone_number = String(phoneNumber).trim();
      await updateUserAttributes({ userAttributes: attrs });
      const session = await this.getSession();
      return session?.user;
    }
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    const updated = await mockAuthFetch(
      '/auth/profile',
      { method: 'PUT', body: JSON.stringify({ name, phoneNumber }) },
      token
    );
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(updated));
    return updated;
  },

  async logout() {
    if (isCognitoConfigured) {
      await signOut().catch(() => {});
    }
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
  },
};
