import React from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  CloudFog,
  GitCompareArrows,
  PlusCircle,
  RefreshCw,
  ShieldAlert,
  TrainFront,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext.jsx';
import { DataSourceBadge, RiskBadge, StatusPill } from '../components/Badges.jsx';
import { formatDateTime, formatMinutes, formatRelativeTime, RISK_STYLES } from '../utils/format.js';

export function DashboardPage() {
  const {
    journeys,
    journeySummary,
    notifications,
    systemStatus,
    loading,
    error,
    monitoring,
    runMonitorCycle,
    simulateFogChange,
    refreshAll,
  } = useApp();

  const activeJourneys = journeys.filter((j) => j.status === 'ACTIVE');
  const recentAlerts = notifications.slice(0, 4);
  const delayedTrainsList = activeJourneys.filter(
    (j) => (j.lastRiskResult?.firstTrainDelayMinutes || 0) >= 15
  );

  const pieData = [
    { name: 'Low Risk', value: journeySummary.low, color: RISK_STYLES.LOW.solid },
    { name: 'Medium Risk', value: journeySummary.medium, color: RISK_STYLES.MEDIUM.solid },
    { name: 'High Risk', value: journeySummary.high, color: RISK_STYLES.HIGH.solid },
    { name: 'Unverified', value: journeySummary.unknown, color: RISK_STYLES.UNKNOWN.solid },
  ].filter((d) => d.value > 0);

  const delayBarData = activeJourneys.map((j) => ({
    name: j.firstTrainNumber,
    route: `${j.sourceCode || j.sourceStation.slice(0, 3)}→${j.connectingCode || j.connectingStation.slice(0, 3)}`,
    delay: j.lastRiskResult?.firstTrainDelayMinutes ?? 0,
    buffer: j.lastRiskResult?.availableTransferMinutes ?? 0,
    risk: j.currentRiskLevel || 'UNKNOWN',
  }));

  const isMockMode = (systemStatus?.provider?.mode || 'mock') === 'mock';

  if (loading && journeys.length === 0) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-24 rounded-2xl bg-slate-200/70" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-28 rounded-2xl bg-slate-200/70" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="h-72 rounded-2xl bg-slate-200/70 lg:col-span-2" />
          <div className="h-72 rounded-2xl bg-slate-200/70" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-sky-950 p-6 text-white shadow-elevated sm:p-8">
        <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-sky-500/15 blur-3xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <DataSourceBadge
                source={isMockMode ? 'SAMPLE' : systemStatus?.provider?.liveConfigured ? 'LIVE' : 'UNAVAILABLE'}
                size="sm"
              />
              {isMockMode && systemStatus?.provider?.fogScenario && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/20 px-2.5 py-1 text-xs font-medium text-sky-200 ring-1 ring-inset ring-sky-400/30">
                  <CloudFog className="h-3.5 w-3.5" />
                  {systemStatus.provider.fogScenario.label} ({systemStatus.provider.fogScenario.visibilityMeters} m visibility)
                </span>
              )}
              {journeySummary.lastSuccessfulUpdateAt && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-slate-200 ring-1 ring-inset ring-white/15">
                  <Clock className="h-3.5 w-3.5" />
                  Last updated {formatDateTime(journeySummary.lastSuccessfulUpdateAt)}
                </span>
              )}
            </div>
            <h2 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Winter Travel Connection Risk Dashboard
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
              Deterministic buffer calculations paired with Amazon Bedrock AI explanations, EventBridge monitoring, and deduplicated SNS alerts.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link to="/journeys/new" className="btn-primary !bg-sky-500 hover:!bg-sky-400">
              <PlusCircle className="h-4 w-4" />
              Add Journey
            </Link>
            <button
              onClick={() => runMonitorCycle({ skipCache: true })}
              disabled={monitoring}
              className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-inset ring-white/20 transition hover:bg-white/20 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${monitoring ? 'animate-spin' : ''}`} />
              Refresh Train Status
            </button>
            {isMockMode && (
              <button
                onClick={() => simulateFogChange({ scenarioId: 'dense_fog', runMonitor: true })}
                disabled={monitoring}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500/20 px-4 py-2.5 text-sm font-semibold text-amber-200 ring-1 ring-inset ring-amber-400/40 transition hover:bg-amber-500/30 disabled:opacity-50"
                title="Simulate dense winter fog escalation across all sample trains"
              >
                <CloudFog className="h-4 w-4" />
                Simulate Dense Fog
              </button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={() => refreshAll()} className="btn-secondary !py-1.5 !px-3 text-xs">
            Retry
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard
          title="Monitored Journeys"
          value={journeySummary.active}
          subtitle={`${journeySummary.total} total incl. history`}
          icon={TrainFront}
          accent="text-sky-600 bg-sky-50"
        />
        <KpiCard
          title="Low Risk"
          value={journeySummary.low}
          subtitle={`Buffer ≥ ${systemStatus?.riskThresholds?.lowMinBuffer ?? 45} min`}
          icon={CheckCircle2}
          accent="text-emerald-600 bg-emerald-50"
        />
        <KpiCard
          title="Medium Risk"
          value={journeySummary.medium}
          subtitle={`Buffer ${systemStatus?.riskThresholds?.mediumMinBuffer ?? 15}–${(systemStatus?.riskThresholds?.lowMinBuffer ?? 45) - 1} min`}
          icon={Clock}
          accent="text-amber-600 bg-amber-50"
        />
        <KpiCard
          title="High Risk"
          value={journeySummary.high}
          subtitle={`Buffer < ${systemStatus?.riskThresholds?.mediumMinBuffer ?? 15} min`}
          icon={ShieldAlert}
          accent="text-rose-600 bg-rose-50"
        />
        <KpiCard
          title="Delayed Trains"
          value={delayedTrainsList.length}
          subtitle="Running ≥ 15 min late"
          icon={CloudFog}
          accent="text-indigo-600 bg-indigo-50"
        />
      </div>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Delay Bar Chart */}
        <div className="card p-6 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">Active Train Delays (Minutes)</h3>
              <p className="text-xs text-slate-500">Current first-train delay duration by train number</p>
            </div>
            <DataSourceBadge source={isMockMode ? 'SAMPLE' : 'LIVE'} />
          </div>
          {delayBarData.length === 0 ? (
            <EmptyMiniState text="No active journeys to plot yet." />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={delayBarData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} unit="m" />
                  <Tooltip
                    cursor={{ fill: '#f1f5f9' }}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                    formatter={(val, name) => [
                      `${val} min`,
                      name === 'delay' ? 'Delay' : 'Transfer Buffer',
                    ]}
                  />
                  <Bar dataKey="delay" radius={[8, 8, 0, 0]} maxBarSize={54}>
                    {delayBarData.map((entry, idx) => (
                      <Cell
                        key={idx}
                        fill={RISK_STYLES[entry.risk]?.solid || '#64748b'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Risk Distribution Donut */}
        <div className="card p-6">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-900">Risk Distribution</h3>
            <p className="text-xs text-slate-500">Breakdown across all passenger journeys</p>
          </div>
          {pieData.length === 0 ? (
            <EmptyMiniState text="Add a journey to see risk distribution." />
          ) : (
            <>
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={4}
                    >
                      {pieData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: '12px', fontSize: '12px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {pieData.map((d) => (
                  <div key={d.name} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-xs">
                    <span className="flex items-center gap-1.5 text-slate-600">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: d.color }} />
                      {d.name}
                    </span>
                    <span className="font-bold text-slate-900">{d.value}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Upcoming Connections + Recent Alerts */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Upcoming Connections */}
        <div className="card p-6 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">Upcoming Connections</h3>
              <p className="text-xs text-slate-500">Live connection feasibility and transfer buffers</p>
            </div>
            <Link to="/journeys" className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 hover:text-sky-700">
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {activeJourneys.length === 0 ? (
            <EmptyMiniState text="No active journeys found. Add a new journey to start monitoring." />
          ) : (
            <div className="space-y-3">
              {activeJourneys.slice(0, 5).map((j) => {
                const risk = j.lastRiskResult || {};
                return (
                  <div
                    key={j.journeyId}
                    className="flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 transition hover:border-sky-200 hover:bg-white sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {j.sourceStation} → {j.connectingStation} → {j.destinationStation}
                        </span>
                        <RiskBadge level={j.currentRiskLevel} size="xs" />
                        <DataSourceBadge source={j.dataSource || 'SAMPLE'} />
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        Train <span className="font-semibold">{j.firstTrainNumber}</span> ({j.firstTrainName}) →{' '}
                        <span className="font-semibold">{j.connectingTrainNumber}</span> ({j.connectingTrainName})
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                        <span>Date: {j.journeyDate}</span>
                        <span>Exp. Arrival: {risk.expectedArrivalTime || j.firstTrainScheduledArrival}</span>
                        <span className={risk.firstTrainDelayMinutes >= 30 ? 'font-semibold text-rose-600' : ''}>
                          Delay: {risk.firstTrainDelayMinutes ?? 'N/A'} min
                        </span>
                        <span
                          className={`font-semibold ${
                            (risk.availableTransferMinutes ?? 99) < 15
                              ? 'text-rose-600'
                              : (risk.availableTransferMinutes ?? 99) < 45
                              ? 'text-amber-600'
                              : 'text-emerald-600'
                          }`}
                        >
                          Buffer: {formatMinutes(risk.availableTransferMinutes)}
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Link
                        to={`/analysis/${j.journeyId}`}
                        className="btn-secondary !py-1.5 !px-3 text-xs"
                      >
                        <Activity className="h-3.5 w-3.5" />
                        Analyze
                      </Link>
                      <Link
                        to={`/alternatives/${j.journeyId}`}
                        className="btn-secondary !py-1.5 !px-3 text-xs"
                      >
                        <GitCompareArrows className="h-3.5 w-3.5" />
                        Options
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Alerts */}
        <div className="card p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">Recent Alerts</h3>
              <p className="text-xs text-slate-500">SNS & in-app risk transitions</p>
            </div>
            <Link to="/notifications" className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 hover:text-sky-700">
              All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {recentAlerts.length === 0 ? (
            <EmptyMiniState text="No alerts triggered yet." />
          ) : (
            <div className="space-y-3">
              {recentAlerts.map((n) => (
                <div
                  key={n.notificationId}
                  className={`rounded-xl border p-3.5 ${
                    n.severity === 'HIGH'
                      ? 'border-rose-200 bg-rose-50/60'
                      : 'border-amber-200 bg-amber-50/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <Bell className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                      {n.previousRiskLevel} → {n.riskLevel}
                    </span>
                    <span className="text-[10px] text-slate-500">{formatRelativeTime(n.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-slate-800">{n.connectingStation} · Train {n.trainNumber}</p>
                  <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-600">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Journey Status Overview Table */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">Journey Status Overview</h3>
            <p className="text-xs text-slate-500">All monitored and archived journeys with deterministic risk status</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-6 py-3">Corridor</th>
                <th className="px-4 py-3">Trains</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Delay</th>
                <th className="px-4 py-3">Buffer</th>
                <th className="px-4 py-3">Risk</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {journeys.map((j) => {
                const risk = j.lastRiskResult || {};
                return (
                  <tr key={j.journeyId} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5 font-semibold text-slate-900">
                      <Link to={`/analysis/${j.journeyId}`} className="hover:text-sky-600">
                        {j.sourceStation} → {j.destinationStation}
                      </Link>
                      <p className="text-[11px] font-normal text-slate-500">via {j.connectingStation}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700">
                      <span className="font-semibold">{j.firstTrainNumber}</span> → {j.connectingTrainNumber}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">{j.journeyDate}</td>
                    <td className="px-4 py-3.5 text-xs font-semibold text-slate-700">
                      {risk.firstTrainDelayMinutes !== null && risk.firstTrainDelayMinutes !== undefined
                        ? `+${risk.firstTrainDelayMinutes}m`
                        : 'N/A'}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold text-slate-800">
                      {formatMinutes(risk.availableTransferMinutes)}
                    </td>
                    <td className="px-4 py-3.5">
                      <RiskBadge level={j.currentRiskLevel} size="xs" />
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusPill status={j.status} />
                    </td>
                    <td className="px-4 py-3.5">
                      <DataSourceBadge source={j.dataSource || 'SAMPLE'} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function KpiCard({ title, value, subtitle, icon: Icon, accent }) {
  return (
    <div className="card p-5 transition hover:shadow-elevated">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</p>
          <p className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">{value}</p>
          <p className="mt-1 text-[11px] text-slate-500">{subtitle}</p>
        </div>
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${accent}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

function EmptyMiniState({ text }) {
  return (
    <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center text-xs text-slate-500">
      {text}
    </div>
  );
}
