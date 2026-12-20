import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Bell,
  CheckCheck,
  CheckCircle2,
  Info,
  MessageSquare,
  Phone,
  ShieldAlert,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../services/api.js';
import { DataSourceBadge, RiskBadge } from '../components/Badges.jsx';
import { formatDateTime, formatMinutes } from '../utils/format.js';

export function NotificationsPage() {
  const { notifications, unreadCount, refreshAll, pushToast, systemStatus } = useApp();
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [unreadOnly, setUnreadOnly] = useState(false);

  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      if (severityFilter !== 'ALL' && n.severity !== severityFilter) return false;
      if (unreadOnly && n.read) return false;
      return true;
    });
  }, [notifications, severityFilter, unreadOnly]);

  const handleMarkRead = async (notificationId, read = true) => {
    try {
      await api.markNotificationRead(notificationId, read);
      await refreshAll({ silent: true });
    } catch (err) {
      pushToast(err.message, 'error');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await api.markAllNotificationsRead();
      await refreshAll({ silent: true });
      pushToast(`Marked ${res.data?.markedRead || 0} notification(s) as read.`, 'success');
    } catch (err) {
      pushToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Notifications & Alerts
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Deduplicated alerts triggered when connection risk transitions upward (Low → Medium → High).
          </p>
        </div>
        {unreadCount > 0 && (
          <button onClick={handleMarkAllRead} className="btn-secondary">
            <CheckCheck className="h-4 w-4" />
            Mark All Read ({unreadCount})
          </button>
        )}
      </div>

      {/* SNS Configuration Status Strip */}
      <div className="card p-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between bg-gradient-to-r from-slate-50 to-sky-50/50">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
            <MessageSquare className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">
              Amazon SNS Status: {systemStatus?.notifications?.statusLabel || 'In-App Notifications + Simulated SMS'}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              All risk transitions are saved in-app so alerts remain verifiable without live SMS credentials. Duplicate notifications for the same transition key are blocked automatically.
            </p>
          </div>
        </div>
        <Link to="/settings" className="btn-secondary !py-2 !px-3.5 text-xs shrink-0">
          SNS Setup Details
        </Link>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {['ALL', 'HIGH', 'MEDIUM'].map((lvl) => (
            <button
              key={lvl}
              onClick={() => setSeverityFilter(lvl)}
              className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                severityFilter === lvl
                  ? 'border-sky-600 bg-sky-600 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {lvl === 'ALL' ? 'All Severities' : `${lvl} Risk`}
            </button>
          ))}
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600">
          <input
            type="checkbox"
            checked={unreadOnly}
            onChange={(e) => setUnreadOnly(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
          />
          Unread only
        </label>
      </div>

      {/* Notifications List */}
      {filtered.length === 0 ? (
        <div className="card p-12 text-center">
          <Bell className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-slate-700">No notifications match this filter.</p>
          <p className="mt-1 text-xs text-slate-500">
            Try running a fog escalation from the Dashboard or My Journeys to see automated alerts fire.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((n) => (
            <div
              key={n.notificationId}
              className={`card p-5 transition ${
                !n.read ? 'border-l-4 border-l-rose-500 bg-white' : 'bg-slate-50/60 opacity-90'
              }`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <RiskBadge level={n.riskLevel} size="xs" />
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                      <ShieldAlert className="h-3 w-3" />
                      {n.previousRiskLevel} → {n.riskLevel}
                    </span>
                    <DataSourceBadge source={n.dataSource || 'SAMPLE'} />
                    {!n.read && (
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                        NEW
                      </span>
                    )}
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">{n.title}</h4>
                  <p className="text-xs leading-relaxed text-slate-600">{n.message}</p>
                  <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-slate-500">
                    <span>Train: <strong>{n.trainNumber}</strong> → {n.connectingTrainNumber}</span>
                    <span>Station: <strong>{n.connectingStation}</strong></span>
                    <span>Delay: <strong>{n.delayMinutes ?? 'N/A'}m</strong></span>
                    <span>Buffer: <strong>{formatMinutes(n.availableTransferMinutes)}</strong></span>
                    <span className="inline-flex items-center gap-1">
                      <Phone className="h-3 w-3" />
                      {n.snsStatus}
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <span className="text-[11px] text-slate-400">{formatDateTime(n.createdAt)}</span>
                  <div className="flex gap-2">
                    <Link
                      to={`/analysis/${n.journeyId}`}
                      className="btn-secondary !py-1.5 !px-3 text-xs"
                    >
                      <Activity className="h-3.5 w-3.5" />
                      Inspect
                    </Link>
                    {!n.read && (
                      <button
                        onClick={() => handleMarkRead(n.notificationId, true)}
                        className="btn-secondary !py-1.5 !px-3 text-xs"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        Mark Read
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* AWS SMS Documentation Box */}
      <div className="card p-5 text-xs text-slate-600 space-y-2">
        <div className="flex items-center gap-2 font-bold text-slate-800">
          <Info className="h-4 w-4 text-sky-600" />
          Amazon SNS SMS Subscription & Sandbox Verification Requirements
        </div>
        <ul className="list-disc pl-5 space-y-1">
          <li>AWS accounts start in the <strong>SNS SMS Sandbox</strong>; recipient phone numbers (E.164 format, e.g., <code>+919876543210</code>) must be verified before delivery.</li>
          <li>To send alerts to unverified passenger numbers in production, request production SMS access in AWS Console → Amazon SNS → Text messaging (SMS).</li>
          <li>All Lambda functions use <code>SNS_TOPIC_ARN</code> when deployed via SAM; you can also attach email or HTTPS webhook subscriptions to that topic.</li>
        </ul>
      </div>
    </div>
  );
}
