import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../services/api.js';
import { useAuth } from './AuthContext.jsx';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const { user, isAuthenticated } = useAuth();
  const [journeys, setJourneys] = useState([]);
  const [journeySummary, setJourneySummary] = useState({
    total: 0,
    active: 0,
    low: 0,
    medium: 0,
    high: 0,
    unknown: 0,
    delayedTrains: 0,
    lastSuccessfulUpdateAt: null,
  });
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [systemStatus, setSystemStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [monitoring, setMonitoring] = useState(false);

  const pushToast = useCallback((message, type = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshAll = useCallback(
    async ({ silent = false } = {}) => {
      if (!isAuthenticated) {
        setJourneys([]);
        setNotifications([]);
        setUnreadCount(0);
        return;
      }
      if (!silent) setLoading(true);
      setError(null);
      try {
        const [statusRes, journeysRes, notifRes] = await Promise.all([
          api.getSystemStatus(),
          api.listJourneys(),
          api.listNotifications(),
        ]);
        setSystemStatus(statusRes.data);
        setJourneys(journeysRes.data || []);
        setJourneySummary(
          journeysRes.summary || {
            total: 0,
            active: 0,
            low: 0,
            medium: 0,
            high: 0,
            unknown: 0,
            delayedTrains: 0,
            lastSuccessfulUpdateAt: null,
          }
        );
        setNotifications(notifRes.data || []);
        setUnreadCount(notifRes.summary?.unread || 0);
      } catch (err) {
        setError(err.message);
        if (!silent) pushToast(err.message, 'error');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [isAuthenticated, pushToast]
  );

  useEffect(() => {
    if (isAuthenticated) {
      refreshAll();
    } else {
      setJourneys([]);
      setNotifications([]);
      setUnreadCount(0);
      // Still load public system status so login/settings know provider mode
      api
        .getSystemStatus()
        .then((res) => setSystemStatus(res.data))
        .catch(() => {});
    }
  }, [isAuthenticated, user?.sub, refreshAll]);

  const runMonitorCycle = useCallback(
    async ({ skipCache = false } = {}) => {
      setMonitoring(true);
      try {
        const res = await api.runMonitorNow({ skipCache });
        const report = res.data;
        await refreshAll({ silent: true });
        const msg = `Refreshed ${report.checkedCount} active journey(s): ${report.alertsSent} new alert(s), ${report.duplicatesSkipped} duplicate(s) skipped.`;
        pushToast(msg, report.alertsSent > 0 ? 'warning' : 'success');
        return report;
      } catch (err) {
        pushToast(err.message, 'error');
        throw err;
      } finally {
        setMonitoring(false);
      }
    },
    [refreshAll, pushToast]
  );

  const simulateFogChange = useCallback(
    async (payload) => {
      setMonitoring(true);
      try {
        const res = await api.simulateFog(payload);
        await refreshAll({ silent: true });
        const report = res.data?.monitorReport;
        if (payload.action === 'reset') {
          pushToast('Sample fog delays reset to baseline moderate fog.', 'info');
        } else if (report) {
          pushToast(
            `Fog scenario updated. ${report.alertsSent} alert(s) triggered, ${report.duplicatesSkipped} duplicate(s) prevented.`,
            report.alertsSent > 0 ? 'warning' : 'success'
          );
        } else {
          pushToast('Sample fog scenario updated.', 'success');
        }
        return res.data;
      } catch (err) {
        pushToast(err.message, 'error');
        throw err;
      } finally {
        setMonitoring(false);
      }
    },
    [refreshAll, pushToast]
  );

  return (
    <AppContext.Provider
      value={{
        // Keep passengerId alias pointing to authenticated user.sub for convenience
        passengerId: user?.sub || '',
        journeys,
        journeySummary,
        notifications,
        unreadCount,
        systemStatus,
        loading,
        error,
        monitoring,
        refreshAll,
        runMonitorCycle,
        simulateFogChange,
        toasts,
        pushToast,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
