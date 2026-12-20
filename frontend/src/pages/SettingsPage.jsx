import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CloudFog,
  Database,
  LogOut,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  TrainFront,
  User,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { DataSourceBadge } from '../components/Badges.jsx';
import { formatDateTime } from '../utils/format.js';

export function SettingsPage() {
  const navigate = useNavigate();
  const {
    systemStatus,
    refreshAll,
    runMonitorCycle,
    simulateFogChange,
    monitoring,
    pushToast,
  } = useApp();
  const { user, updateProfile, logout, authMode } = useAuth();

  const [name, setName] = useState(user?.name || '');
  const [phoneNumber, setPhoneNumber] = useState(user?.phoneNumber || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const isMock = (systemStatus?.provider?.mode || 'mock') === 'mock';
  const scenarios = systemStatus?.provider?.availableFogScenarios || [];
  const activeScenarioId = systemStatus?.provider?.fogScenario?.id;
  const cacheStats = systemStatus?.provider?.cacheAndUsage || {};

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateProfile({ name: name.trim(), phoneNumber: phoneNumber.trim() });
      pushToast('Account profile updated successfully.', 'success');
    } catch (err) {
      pushToast(err.message, 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Account, Settings & Data Sources
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Manage your authenticated profile and inspect Cognito, Railway API, cache, DynamoDB, Bedrock, and SNS configuration.
          </p>
        </div>
        <button onClick={() => refreshAll()} className="btn-secondary">
          <RefreshCw className="h-4 w-4" />
          Refresh Status
        </button>
      </div>

      {/* User Account Profile */}
      <div className="card p-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-100 text-sky-700">
              <User className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">User Profile & Authentication</h3>
              <p className="text-xs text-slate-500">
                {user?.email} · Auth: {authMode === 'cognito' ? 'Amazon Cognito User Pool' : 'Local Mock Auth (Signed JWT)'}
              </p>
            </div>
          </div>
          <button onClick={handleLogout} className="btn-danger !py-2 !px-3.5 text-xs">
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>

        <form onSubmit={handleProfileSave} className="grid gap-4 sm:grid-cols-3 items-end">
          <div>
            <label className="label-text">Display Name</label>
            <input className="input-field" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <label className="label-text">Default SMS Phone (E.164)</label>
            <input
              className="input-field"
              placeholder="+919876543210"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
            />
          </div>
          <button type="submit" disabled={savingProfile} className="btn-primary">
            <Save className="h-4 w-4" />
            {savingProfile ? 'Saving...' : 'Save Profile'}
          </button>
        </form>
        <p className="mt-3 text-[11px] text-slate-400">
          Verified Owner ID (<code>sub</code>): <code>{user?.sub}</code> — all journeys, alerts, and history are scoped strictly to this ID.
        </p>
      </div>

      {/* Infrastructure Status Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        <InfoCard
          icon={TrainFront}
          title="Train Data Provider"
          badge={
            <DataSourceBadge
              source={
                isMock
                  ? 'SAMPLE'
                  : systemStatus?.provider?.liveConfigured
                  ? 'LIVE'
                  : 'UNAVAILABLE'
              }
              size="sm"
            />
          }
          rows={[
            { label: 'TRAIN_DATA_PROVIDER', value: systemStatus?.provider?.trainDataProvider || 'mock' },
            { label: 'Active Mode', value: systemStatus?.provider?.activeLabel || 'Loading...' },
            { label: 'Provider Adapter', value: systemStatus?.provider?.providerType || 'generic' },
            { label: 'ALLOW_MOCK_FALLBACK', value: systemStatus?.provider?.allowMockFallback ? 'true (opt-in)' : 'false (strict)' },
            { label: 'Last Successful Update', value: cacheStats.lastSuccessfulUpdateAt ? formatDateTime(cacheStats.lastSuccessfulUpdateAt) : 'Sample / none yet' },
          ]}
        />

        <InfoCard
          icon={ShieldCheck}
          title="API Cache & Rate-Limit Budget"
          rows={[
            { label: 'Cached Train Entries', value: `${cacheStats.cachedTrainsCount ?? 0}` },
            { label: 'Cache Hits / Misses', value: `${cacheStats.cacheHits ?? 0} / ${cacheStats.cacheMisses ?? 0}` },
            { label: 'Cache TTL / Stale Threshold', value: `${cacheStats.cacheTtlSeconds ?? 300}s / ${cacheStats.staleThresholdMinutes ?? 30}m` },
            { label: 'Daily API Usage', value: `${cacheStats.dailyRequestsUsed ?? 0} / ${cacheStats.dailyRequestLimit ?? 100}` },
            { label: 'Max Requests Per Monitor Run', value: `${cacheStats.maxRequestsPerRun ?? 25}` },
          ]}
        />

        <InfoCard
          icon={Database}
          title="Storage Layer (DynamoDB)"
          rows={[
            { label: 'Active Storage', value: systemStatus?.storage?.label || 'Loading...' },
            { label: 'Partition Key', value: systemStatus?.storage?.partitionKey || 'userId (Cognito sub)' },
            { label: 'Journeys Table', value: systemStatus?.storage?.tables?.journeys || '—' },
            { label: 'Notifications Table', value: systemStatus?.storage?.tables?.notifications || '—' },
            { label: 'Risk History Table', value: systemStatus?.storage?.tables?.riskHistory || '—' },
          ]}
        />

        <InfoCard
          icon={Sparkles}
          title="AI Engine & Notifications"
          rows={[
            { label: 'Amazon Bedrock', value: systemStatus?.ai?.statusLabel || 'Loading...' },
            { label: 'Model ID', value: systemStatus?.ai?.modelId || '—' },
            { label: 'Amazon SNS', value: systemStatus?.notifications?.statusLabel || 'Loading...' },
            { label: 'EventBridge Interval', value: `Every ${systemStatus?.monitorIntervalMinutes ?? 10} minutes` },
            { label: 'Duplicate Alert Prevention', value: 'Active (journeyId + transition dedupeKey)' },
          ]}
        />
      </div>

      {/* Deterministic Thresholds */}
      <div className="card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-emerald-600" />
          <h3 className="text-base font-bold text-slate-900">Deterministic Risk Thresholds</h3>
        </div>
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
            <p className="text-xs font-bold text-emerald-700">LOW RISK</p>
            <p className="mt-1 text-lg font-extrabold text-emerald-800">
              ≥ {systemStatus?.riskThresholds?.lowMinBuffer ?? 45}m
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
            <p className="text-xs font-bold text-amber-700">MEDIUM RISK</p>
            <p className="mt-1 text-lg font-extrabold text-amber-800">
              {systemStatus?.riskThresholds?.mediumMinBuffer ?? 15}–{(systemStatus?.riskThresholds?.lowMinBuffer ?? 45) - 1}m
            </p>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3">
            <p className="text-xs font-bold text-rose-700">HIGH RISK</p>
            <p className="mt-1 text-lg font-extrabold text-rose-800">
              &lt; {systemStatus?.riskThresholds?.mediumMinBuffer ?? 15}m
            </p>
          </div>
        </div>
      </div>

      {/* Fog Simulation Panel (Mock Mode Only) */}
      {isMock && (
        <div className="card p-6 space-y-4 border-amber-200/80">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <CloudFog className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Winter Fog Scenario Simulator (Mock Mode Only)
                </h3>
                <p className="text-xs text-slate-500">
                  Test worsening fog delays and deduplicated alert transitions without live railway credentials.
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => runMonitorCycle({ skipCache: true })}
                disabled={monitoring}
                className="btn-secondary text-xs !py-2 !px-3"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${monitoring ? 'animate-spin' : ''}`} />
                Run Monitor
              </button>
              <button
                onClick={() => simulateFogChange({ action: 'reset', runMonitor: true })}
                disabled={monitoring}
                className="btn-secondary text-xs !py-2 !px-3"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Baseline
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {scenarios.map((s) => {
              const active = s.id === activeScenarioId;
              return (
                <button
                  key={s.id}
                  disabled={monitoring}
                  onClick={() => simulateFogChange({ scenarioId: s.id, runMonitor: true })}
                  className={`rounded-2xl border p-4 text-left transition ${
                    active
                      ? 'border-sky-500 bg-sky-50 ring-2 ring-sky-500/20'
                      : 'border-slate-200 bg-white hover:border-sky-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">{s.label}</span>
                    {active && (
                      <span className="rounded-full bg-sky-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        ACTIVE
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">{s.description}</p>
                  <p className="mt-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Visibility ~{s.visibilityMeters} m
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function InfoCard({ icon: Icon, title, badge, rows }) {
  return (
    <div className="card p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
            <Icon className="h-4 w-4" />
          </div>
          <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        </div>
        {badge}
      </div>
      <div className="space-y-2 border-t border-slate-100 pt-3">
        {rows.map((r) => (
          <div key={r.label} className="flex items-start justify-between gap-3 text-xs">
            <span className="text-slate-500 shrink-0">{r.label}</span>
            <span className="font-semibold text-slate-800 text-right break-all">{r.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
