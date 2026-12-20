import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authService, isCognitoConfigured } from '../services/authService.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  const loadSession = useCallback(async () => {
    setAuthLoading(true);
    try {
      const session = await authService.getSession();
      if (session) {
        setUser(session.user);
        setToken(session.token);
      } else {
        setUser(null);
        setToken(null);
      }
    } catch {
      setUser(null);
      setToken(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const login = useCallback(async (credentials) => {
    const session = await authService.login(credentials);
    setUser(session.user);
    setToken(session.token);
    return session;
  }, []);

  const register = useCallback((payload) => authService.register(payload), []);
  const verifyEmail = useCallback((payload) => authService.verifyEmail(payload), []);
  const resendOtp = useCallback((payload) => authService.resendOtp(payload), []);
  const forgotPassword = useCallback((payload) => authService.forgotPassword(payload), []);
  const resetPassword = useCallback((payload) => authService.confirmPasswordReset(payload), []);

  const updateProfile = useCallback(async (payload) => {
    const updated = await authService.updateProfile(payload);
    if (updated) setUser(updated);
    return updated;
  }, []);

  const logout = useCallback(async () => {
    await authService.logout();
    setUser(null);
    setToken(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(user && token),
        authLoading,
        authMode: isCognitoConfigured ? 'cognito' : 'mock',
        isCognitoConfigured,
        login,
        register,
        verifyEmail,
        resendOtp,
        forgotPassword,
        resetPassword,
        updateProfile,
        logout,
        reloadSession: loadSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
