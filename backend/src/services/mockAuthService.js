import crypto from 'node:crypto';
import { signLocalJwt } from '../utils/auth.js';

/**
 * Local Mock Auth Service (ONLY active when AUTH_MODE=mock).
 * Emulates Amazon Cognito User Pool flows for local development & testing:
 * - Sign up (name, email, password)
 * - Email OTP verification
 * - Login (returns signed JWT with `sub` claim)
 * - Forgot password / OTP reset
 * - Profile read & update
 *
 * Security notes:
 * - Passwords are NEVER stored in plaintext or DynamoDB.
 * - Uses per-user random salt + crypto.scryptSync for password hashing in memory.
 */

const usersByEmail = new Map();
const usersBySub = new Map();

let seeded = false;

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function generateOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function ensureSeeded() {
  if (seeded) return;
  seeded = true;

  const demoUser = {
    sub: 'demo-user-sub-01',
    name: 'Aarav Sharma (Demo)',
    email: 'demo@railguard.dev',
    passwordHash: hashPassword('Winter@2026'),
    emailVerified: true,
    phoneNumber: '+919876543210',
    verificationCode: null,
    resetCode: null,
    resetExpiresAt: 0,
    createdAt: new Date(Date.now() - 7 * 86400_000).toISOString(),
  };
  usersByEmail.set(demoUser.email, demoUser);
  usersBySub.set(demoUser.sub, demoUser);
}

function publicProfile(user) {
  return {
    sub: user.sub,
    userId: user.sub,
    name: user.name,
    email: user.email,
    emailVerified: user.emailVerified,
    phoneNumber: user.phoneNumber || '',
    authProvider: 'MOCK_COGNITO',
    createdAt: user.createdAt,
  };
}

export function validatePasswordPolicy(password) {
  if (!password || typeof password !== 'string') return 'Password is required.';
  if (password.length < 8) return 'Password must be at least 8 characters long.';
  if (!/[A-Z]/.test(password)) return 'Password must include at least one uppercase letter.';
  if (!/[a-z]/.test(password)) return 'Password must include at least one lowercase letter.';
  if (!/\d/.test(password)) return 'Password must include at least one number.';
  return null;
}

export function registerMockUser({ name, email, password, phoneNumber = '' }) {
  ensureSeeded();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(name || '').trim();

  if (cleanName.length < 2) {
    throw new Error('Name must be at least 2 characters long.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  const pwErr = validatePasswordPolicy(password);
  if (pwErr) throw new Error(pwErr);

  if (usersByEmail.has(cleanEmail)) {
    const existing = usersByEmail.get(cleanEmail);
    if (existing.emailVerified) {
      throw new Error('An account with this email already exists.');
    }
    // Re-issue OTP for unverified account
    existing.name = cleanName;
    existing.passwordHash = hashPassword(password);
    existing.verificationCode = generateOtp();
    return {
      user: publicProfile(existing),
      requiresVerification: true,
      devOtp: existing.verificationCode,
      message: 'Account pending verification. A new verification OTP has been generated (local mock mode).',
    };
  }

  const user = {
    sub: `mock-sub-${crypto.randomUUID().slice(0, 12)}`,
    name: cleanName,
    email: cleanEmail,
    passwordHash: hashPassword(password),
    emailVerified: false,
    phoneNumber: String(phoneNumber || '').trim(),
    verificationCode: generateOtp(),
    resetCode: null,
    resetExpiresAt: 0,
    createdAt: new Date().toISOString(),
  };

  usersByEmail.set(cleanEmail, user);
  usersBySub.set(user.sub, user);

  return {
    user: publicProfile(user),
    requiresVerification: true,
    devOtp: user.verificationCode,
    message: 'Registration successful! Verify your email using the 6-digit OTP.',
  };
}

export function verifyMockEmailOtp({ email, code }) {
  ensureSeeded();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const user = usersByEmail.get(cleanEmail);
  if (!user) throw new Error('Account not found for that email address.');
  if (user.emailVerified) {
    return { verified: true, message: 'Email is already verified.' };
  }
  if (!code || String(code).trim() !== String(user.verificationCode)) {
    throw new Error('Invalid verification OTP code. Please check and try again.');
  }
  user.emailVerified = true;
  user.verificationCode = null;
  return { verified: true, message: 'Email verified successfully. You can now sign in.' };
}

export function resendMockEmailOtp({ email }) {
  ensureSeeded();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const user = usersByEmail.get(cleanEmail);
  if (!user) throw new Error('Account not found for that email address.');
  if (user.emailVerified) {
    return { sent: false, message: 'Email is already verified.' };
  }
  user.verificationCode = generateOtp();
  return {
    sent: true,
    devOtp: user.verificationCode,
    message: 'A new verification OTP has been generated (local mock mode).',
  };
}

export function loginMockUser({ email, password }) {
  ensureSeeded();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const user = usersByEmail.get(cleanEmail);
  if (!user || !verifyPassword(String(password || ''), user.passwordHash)) {
    const err = new Error('Incorrect email or password.');
    err.code = 'INVALID_CREDENTIALS';
    throw err;
  }
  if (!user.emailVerified) {
    const err = new Error('Email is not verified yet. Please complete OTP verification.');
    err.code = 'EMAIL_NOT_VERIFIED';
    err.devOtp = user.verificationCode;
    throw err;
  }

  const token = signLocalJwt({
    sub: user.sub,
    email: user.email,
    name: user.name,
  });

  return {
    token,
    user: publicProfile(user),
  };
}

export function requestMockPasswordReset({ email }) {
  ensureSeeded();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const user = usersByEmail.get(cleanEmail);
  if (!user) {
    // Do not leak account existence in real production; in local mock clarify cleanly
    throw new Error('No account found with that email address.');
  }
  user.resetCode = generateOtp();
  user.resetExpiresAt = Date.now() + 15 * 60_000;
  return {
    sent: true,
    devOtp: user.resetCode,
    message: 'Password reset OTP generated (valid for 15 minutes in local mock mode).',
  };
}

export function confirmMockPasswordReset({ email, code, newPassword }) {
  ensureSeeded();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const user = usersByEmail.get(cleanEmail);
  if (!user) throw new Error('Account not found for that email address.');
  if (!user.resetCode || String(code || '').trim() !== String(user.resetCode)) {
    throw new Error('Invalid password reset OTP code.');
  }
  if (Date.now() > user.resetExpiresAt) {
    throw new Error('Password reset OTP has expired. Request a new code.');
  }
  const pwErr = validatePasswordPolicy(newPassword);
  if (pwErr) throw new Error(pwErr);

  user.passwordHash = hashPassword(newPassword);
  user.resetCode = null;
  user.resetExpiresAt = 0;
  return { reset: true, message: 'Password updated successfully. You can now sign in.' };
}

export function getMockUserProfile(sub) {
  ensureSeeded();
  const user = usersBySub.get(sub);
  return user ? publicProfile(user) : null;
}

export function updateMockUserProfile(sub, { name, phoneNumber }) {
  ensureSeeded();
  const user = usersBySub.get(sub);
  if (!user) return null;
  if (name !== undefined && String(name).trim().length >= 2) {
    user.name = String(name).trim();
  }
  if (phoneNumber !== undefined) {
    user.phoneNumber = String(phoneNumber).trim();
  }
  return publicProfile(user);
}
