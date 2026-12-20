import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  CloudFog,
  Edit3,
  GitCompareArrows,
  PlusCircle,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../services/api.js';
import { DataSourceBadge, RiskBadge, StatusPill } from '../components/Badges.jsx';
import { EditJourneyModal } from '../components/EditJourneyModal.jsx';
import { formatMinutes } from '../utils/format.js';

export function MyJourneysPage() {
  const {
    journeys,
    refreshAll,
    pushToast,
    systemStatus,
    simulateFogChange,
    monitoring,
  } = useApp();

  const [search, setSearch] = useState('');
  const [riskFilter, setRiskFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [editing, setEditing] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [recalcId, setRecalcId] = useState(null);

  const isMock = (systemStatus?.provider?.mode || 'mock') === 'mock';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return journeys.filter((j) => {
      if (riskFilter !== 'ALL' && (j.currentRiskLevel || 'UNKNOWN') !== riskFilter) return false;
      if (statusFilter !== 'ALL' && j.status !== statusFilter) return false;
      if (!q) return true;
      return [
        j.sourceStation,
        j.destinationStation,
        j.connectingStation,
        j.firstTrainNumber,
        j.firstTrainName,
        j.connectingTrainNumber,
        j.connectingTrainName,
        j.journeyDate,
        j.journeyId,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [journeys, search, riskFilter, statusFilter]);

  const handleDelete = async (journey) => {
    if (!window.confirm(`Delete journey ${journey.firstTrainNumber} → ${journey.connectingTrainNumber} (${journey.journeyDate})?`)) {
      return;
    }
    setDeletingId(journey.journeyId);
    try {
      await api.deleteJourney(journey.journeyId);
      await refreshAll({ silent: true });
      pushToast('Journey deleted successfully.', 'success');
    } catch (err) {
      pushToast(err.message, 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleSaveEdit = async (updates) => {
    await api.updateJourney(editing.journeyId, updates);
    await refreshAll({ silent: true });
    pushToast('Journey updated and risk recalculated.', 'success');
  };

  const handleRecalc = async (journeyId) => {
    setRecalcId(journeyId);
    try {
      const res = await api.calculateRisk(journeyId, { skipCache: true });
      await refreshAll({ silent: true });
      const tr = res.data?.riskTransition;
      pushToast(
        tr?.changed
          ? `Risk updated: ${tr.previousRiskLevel} → ${tr.newRiskLevel}`
          : `Recalculated: ${res.data?.riskResult?.riskLevel} risk`,
        tr?.worsened ? 'warning' : 'success'
      );
    } catch (err) {
      pushToast(err.message, 'error');
    } finally {
      setRecalcId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">My Journeys</h2>
          <p className="mt-1 text-sm text-slate-500">
            Manage saved connections, trigger recalculations, or simulate fog delays on specific trains.
          </p>
        </div>
        <Link to="/journeys/new" className="btn-primary">
          <PlusCircle className="h-4 w-4" />
          Add New Journey
        </Link>
      </div>

      {/* Filters */}
      <div className="card p-4">
        <div className="grid gap-3 md:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              className="input-field !pl-9"
              placeholder="Search train #, station, date..."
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

      {/* Journey Cards */}
      {filtered.length === 0 ? (
        <div className="card p-12 text-center">
          <p className="text-sm font-semibold text-slate-700">No matching journeys found.</p>
          <p className="mt-1 text-xs text-slate-500">Adjust your filters or add a new journey to monitor.</p>
          <Link to="/journeys/new" className="btn-primary mt-4">
            <PlusCircle className="h-4 w-4" />
            Add Journey
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filtered.map((j) => {
            const risk = j.lastRiskResult || {};
            return (
              <div key={j.journeyId} className="card p-5 flex flex-col justify-between gap-4 transition hover:shadow-elevated">
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <RiskBadge level={j.currentRiskLevel} size="xs" />
                        <StatusPill status={j.status} />
                        <DataSourceBadge source={j.dataSource || 'SAMPLE'} />
                      </div>
                      <h3 className="mt-2 text-base font-bold text-slate-900">
                        {j.sourceStation} → {j.connectingStation} → {j.destinationStation}
                      </h3>
                    </div>
                    <span className="text-xs font-semibold text-slate-500">{j.journeyDate}</span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 text-xs">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        First Train
                      </p>
                      <p className="mt-0.5 font-bold text-slate-800">{j.firstTrainNumber}</p>
                      <p className="truncate text-slate-600">{j.firstTrainName}</p>
                      <p className="mt-1 text-slate-500">
                        Arr: {j.firstTrainScheduledArrival} →{' '}
                        <span className="font-semibold text-slate-800">
                          {risk.expectedArrivalTime || j.firstTrainScheduledArrival}
                        </span>
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Connecting Train
                      </p>
                      <p className="mt-0.5 font-bold text-slate-800">{j.connectingTrainNumber}</p>
                      <p className="truncate text-slate-600">{j.connectingTrainName}</p>
                      <p className="mt-1 text-slate-500">
                        Dep: <span className="font-semibold text-slate-800">{risk.expectedConnectingDepartureTime || j.connectingTrainScheduledDeparture}</span>
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-4 text-xs">
                    <span className="text-slate-600">
                      Delay:{' '}
                      <strong className={risk.firstTrainDelayMinutes >= 30 ? 'text-rose-600' : 'text-slate-900'}>
                        {risk.firstTrainDelayMinutes !== null && risk.firstTrainDelayMinutes !== undefined
                          ? `+${risk.firstTrainDelayMinutes} min`
                          : 'N/A'}
                      </strong>
                    </span>
                    <span className="text-slate-600">
                      Buffer:{' '}
                      <strong
                        className={
                          (risk.availableTransferMinutes ?? 99) < 15
                            ? 'text-rose-600'
                            : (risk.availableTransferMinutes ?? 99) < 45
                            ? 'text-amber-600'
                            : 'text-emerald-600'
                        }
                      >
                        {formatMinutes(risk.availableTransferMinutes)}
                      </strong>
                    </span>
                    <span className="text-slate-500">Min transfer: {j.minimumTransferTimeMinutes}m</span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5">
                  <div className="flex flex-wrap gap-2">
                    <Link to={`/analysis/${j.journeyId}`} className="btn-primary !py-1.5 !px-3 text-xs">
                      <Activity className="h-3.5 w-3.5" />
                      Risk Analysis
                    </Link>
                    <Link to={`/alternatives/${j.journeyId}`} className="btn-secondary !py-1.5 !px-3 text-xs">
                      <GitCompareArrows className="h-3.5 w-3.5" />
                      Alternatives
                    </Link>
                    {isMock && j.status === 'ACTIVE' && (
                      <button
                        type="button"
                        disabled={monitoring}
                        onClick={() =>
                          simulateFogChange({
                            trainNumber: j.firstTrainNumber,
                            addMinutes: 30,
                            runMonitor: true,
                          })
                        }
                        className="btn-secondary !py-1.5 !px-3 text-xs !text-amber-700 !border-amber-200 hover:!bg-amber-50"
                        title="Add +30 min simulated fog delay to test alert escalation"
                      >
                        <CloudFog className="h-3.5 w-3.5" />
                        +30m Fog
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleRecalc(j.journeyId)}
                      disabled={recalcId === j.journeyId}
                      className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-sky-600"
                      title="Recalculate Risk"
                    >
                      <RefreshCw className={`h-4 w-4 ${recalcId === j.journeyId ? 'animate-spin' : ''}`} />
                    </button>
                    <button
                      onClick={() => setEditing(j)}
                      className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                      title="Edit Journey"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(j)}
                      disabled={deletingId === j.journeyId}
                      className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                      title="Delete Journey"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {editing && (
        <EditJourneyModal
          journey={editing}
          onClose={() => setEditing(null)}
          onSave={handleSaveEdit}
        />
      )}
    </div>
  );
}
