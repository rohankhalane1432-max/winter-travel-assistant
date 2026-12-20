import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  ChevronRight,
  Clock,
  History,
  Loader2,
  Search,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../services/api.js';
import { DataSourceBadge, RiskBadge, StatusPill } from '../components/Badges.jsx';
import { formatDateTime, formatMinutes } from '../utils/format.js';

export function JourneyHistoryPage() {
  const { notifications, pushToast } = useApp();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [riskFilter, setRiskFilter] = useState('ALL');
  const [expandedId, setExpandedId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .listJourneys({ includeHistory: true })
      .then((res) => {
        if (!cancelled) {
          const data = res.data || [];
          setRecords(data);
          if (data.length > 0 && !expandedId) {
            setExpandedId(data[0].journeyId);
          }
        }
      })
      .catch((err) => {
        if (!cancelled) pushToast(err.message, 'error');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [pushToast]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((j) => {
      if (statusFilter !== 'ALL' && j.status !== statusFilter) return false;
      if (riskFilter !== 'ALL' && (j.currentRiskLevel || 'UNKNOWN') !== riskFilter) return false;
      if (!q) return true;
      return [
        j.journeyId,
        j.sourceStation,
        j.destinationStation,
        j.connectingStation,
        j.firstTrainNumber,
        j.firstTrainName,
        j.connectingTrainNumber,
        j.connectingTrainName,
        j.journeyDate,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [records, search, statusFilter, riskFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Journey History</h2>
        <p className="mt-1 text-sm text-slate-500">
          Historical delay snapshots, risk level transitions, and linked notifications from DynamoDB.
        </p>
      </div>

      {/* Filters */}
      <div className="card p-4">
        <div className="grid gap-3 md:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              className="input-field !pl-9"
              placeholder="Search station, train #, date..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="input-field" value={riskFilter} onChange={(e) => setRiskFilter(e.target.value)}>
            <option value="ALL">All Risk Levels</option>
            <option value="HIGH">High Risk</option>
            <option value="MEDIUM">Medium Risk</option>
            <option value="LOW">Low Risk</option>
            <option value="UNKNOWN">Unverified</option>
          </select>
          <select className="input-field" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="card p-12 text-center text-sm text-slate-500">
          <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin text-sky-500" />
          Loading journey history...
        </div>
      ) : filtered.length === 0 ? (
        <div className="card p-12 text-center">
          <History className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-slate-700">No historical records match your filter.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((j) => {
            const isOpen = expandedId === j.journeyId;
            const history = j.riskHistory || [];
            const linkedNotifs = notifications.filter((n) => n.journeyId === j.journeyId);

            return (
              <div key={j.journeyId} className="card overflow-hidden">
                <button
                  onClick={() => setExpandedId(isOpen ? null : j.journeyId)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left hover:bg-slate-50/70 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {isOpen ? (
                      <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                    ) : (
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {j.sourceStation} → {j.connectingStation} → {j.destinationStation}
                        </span>
                        <RiskBadge level={j.currentRiskLevel} size="xs" />
                        <StatusPill status={j.status} />
                        <DataSourceBadge source={j.dataSource || 'SAMPLE'} />
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {j.journeyDate} · {j.firstTrainNumber} ({j.firstTrainScheduledArrival}) → {j.connectingTrainNumber} ({j.connectingTrainScheduledDeparture}) · {history.length} snapshot(s) · {linkedNotifs.length} alert(s)
                      </p>
                    </div>
                  </div>
                  <Link
                    to={`/analysis/${j.journeyId}`}
                    onClick={(e) => e.stopPropagation()}
                    className="btn-secondary !py-1.5 !px-3 text-xs shrink-0 hidden sm:inline-flex"
                  >
                    Open Analysis
                  </Link>
                </button>

                {isOpen && (
                  <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-5 space-y-5">
                    {/* Risk Change Timeline */}
                    <div>
                      <h4 className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                        <Clock className="h-3.5 w-3.5" />
                        Recorded Risk & Delay Snapshots
                      </h4>
                      {history.length === 0 ? (
                        <p className="text-xs text-slate-500">No snapshots recorded yet.</p>
                      ) : (
                        <div className="space-y-2.5 border-l-2 border-slate-200 pl-4">
                          {history.map((entry, idx) => (
                            <div key={idx} className="relative rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
                              <span className="absolute -left-[23px] top-4 h-3 w-3 rounded-full border-2 border-white bg-sky-500" />
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <RiskBadge level={entry.riskLevel} size="xs" />
                                  {entry.previousRiskLevel && entry.previousRiskLevel !== entry.riskLevel && (
                                    <span className="text-[11px] font-semibold text-slate-600">
                                      from {entry.previousRiskLevel}
                                    </span>
                                  )}
                                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                    {entry.triggerSource}
                                  </span>
                                </div>
                                <span className="text-[11px] text-slate-400">{formatDateTime(entry.recordedAt)}</span>
                              </div>
                              <p className="mt-1.5 text-slate-600">{entry.note}</p>
                              <div className="mt-1.5 flex flex-wrap gap-4 text-[11px] text-slate-500">
                                <span>1st Delay: <strong>{entry.firstTrainDelayMinutes ?? 'N/A'}m</strong></span>
                                <span>Conn Delay: <strong>{entry.connectingTrainDelayMinutes ?? 'N/A'}m</strong></span>
                                <span>Buffer: <strong>{formatMinutes(entry.availableTransferMinutes)}</strong></span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Linked Notifications */}
                    {linkedNotifs.length > 0 && (
                      <div>
                        <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                          Linked Alerts ({linkedNotifs.length})
                        </h4>
                        <div className="space-y-2">
                          {linkedNotifs.map((n) => (
                            <div key={n.notificationId} className="rounded-xl border border-rose-200 bg-rose-50/50 px-4 py-2.5 text-xs">
                              <div className="flex justify-between gap-2">
                                <strong className="text-slate-800">{n.title}</strong>
                                <span className="text-slate-500">{formatDateTime(n.createdAt)}</span>
                              </div>
                              <p className="mt-0.5 text-slate-600">{n.message}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
