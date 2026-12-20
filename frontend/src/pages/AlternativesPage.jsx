import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Info,
  Loader2,
  TrainFront,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../services/api.js';
import { DataSourceBadge, RiskBadge } from '../components/Badges.jsx';
import { formatMinutes } from '../utils/format.js';

export function AlternativesPage() {
  const { journeyId: paramId } = useParams();
  const navigate = useNavigate();
  const { journeys, pushToast } = useApp();

  const selectedId = paramId || journeys[0]?.journeyId || '';
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!selectedId) {
      setPayload(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    api
      .getAlternatives(selectedId)
      .then((res) => {
        if (!cancelled) setPayload(res.data);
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
  }, [selectedId, pushToast]);

  if (!journeys.length && !loading) {
    return (
      <div className="card p-12 text-center">
        <h2 className="text-lg font-bold text-slate-900">No Journeys Available</h2>
        <p className="mt-1 text-sm text-slate-500">Add a journey to inspect alternative connecting trains.</p>
        <Link to="/journeys/new" className="btn-primary mt-4">Add New Journey</Link>
      </div>
    );
  }

  const journey = payload?.journey;
  const currentRisk = payload?.currentRisk;
  const alt = payload?.alternatives;
  const options = alt?.options || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Alternative Connections
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Backup trains evaluated through the exact same deterministic risk engine.
          </p>
        </div>
        <select
          className="input-field !w-auto min-w-[260px]"
          value={selectedId}
          onChange={(e) => navigate(`/alternatives/${e.target.value}`)}
        >
          {journeys.map((j) => (
            <option key={j.journeyId} value={j.journeyId}>
              {j.firstTrainNumber} → {j.connectingTrainNumber} ({j.connectingStation} → {j.destinationStation})
            </option>
          ))}
        </select>
      </div>

      {/* Transparency Banner */}
      <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <div>
          <p className="font-bold">Sample Recommendation Notice (Not Verified for Booking)</p>
          <p className="mt-0.5 text-amber-800">
            {alt?.disclaimer ||
              'Alternative train schedules shown here are SAMPLE RECOMMENDATIONS for planning. Always confirm live timings and seat availability on an official railway reservation portal.'}
          </p>
        </div>
      </div>

      {loading || !journey ? (
        <div className="card p-12 text-center text-sm text-slate-500">
          <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin text-sky-500" />
          Evaluating alternative connecting trains...
        </div>
      ) : (
        <>
          {/* Current Journey Comparison Card */}
          <div className="card border-l-4 border-l-sky-600 p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-sky-600">
                  Your Current Selection
                </p>
                <h3 className="mt-1 text-lg font-bold text-slate-900">
                  {journey.connectingTrainNumber} · {journey.connectingTrainName}
                </h3>
                <p className="text-xs text-slate-500">
                  From {journey.connectingStation} → {journey.destinationStation} · Scheduled Dep: {journey.connectingTrainScheduledDeparture} · Expected Arr of {journey.firstTrainNumber}: {currentRisk?.expectedArrivalTime}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="text-[11px] text-slate-500">Current Buffer</p>
                  <p className="text-xl font-extrabold text-slate-900">
                    {formatMinutes(currentRisk?.availableTransferMinutes)}
                  </p>
                </div>
                <RiskBadge level={currentRisk?.riskLevel} size="sm" />
              </div>
            </div>
          </div>

          {/* Alternatives List */}
          {options.length === 0 ? (
            <div className="card p-10 text-center">
              <AlertTriangle className="mx-auto h-8 w-8 text-amber-500" />
              <h4 className="mt-2 text-sm font-bold text-slate-900">
                No alternative sample trains found for {journey.connectingStation} → {journey.destinationStation}
              </h4>
              <p className="mt-1 text-xs text-slate-500">
                {alt?.dataSource === 'UNAVAILABLE'
                  ? 'Live API credentials are not configured to fetch external alternatives.'
                  : 'Try selecting one of the preset northern winter corridors (CNB, UMB, AGC) or check official railway schedules.'}
              </p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {options.map((opt) => {
                const betterBuffer = opt.bufferDeltaMinutes !== null && opt.bufferDeltaMinutes > 0;
                return (
                  <div key={opt.id} className="card p-5 flex flex-col justify-between gap-4 hover:shadow-elevated transition">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <RiskBadge level={opt.riskLevel} size="xs" />
                          <DataSourceBadge
                            source={opt.dataSource}
                            label={opt.dataSource === 'SAMPLE' ? 'SAMPLE REC' : 'LIVE'}
                          />
                        </div>
                        {betterBuffer && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 border border-emerald-200">
                            <TrendingUp className="h-3 w-3" />
                            +{opt.bufferDeltaMinutes}m extra buffer
                          </span>
                        )}
                      </div>

                      <div className="mt-3 flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                          <TrainFront className="h-5 w-5" />
                        </div>
                        <div>
                          <h4 className="text-base font-bold text-slate-900">
                            {opt.trainNumber} · {opt.trainName}
                          </h4>
                          <p className="text-xs text-slate-500 flex items-center gap-1">
                            {opt.connectingStation} <ArrowRight className="h-3 w-3" /> {opt.destinationStation}
                            {opt.dayOffset > 0 && <span className="ml-1 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">Next Day</span>}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs">
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-slate-400">Departs</p>
                          <p className="mt-0.5 font-bold text-slate-900">{opt.expectedDepartureTime}</p>
                          {opt.delayMinutes > 0 && (
                            <p className="text-[10px] text-amber-600">+{opt.delayMinutes}m delay</p>
                          )}
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-slate-400">Est. Arrival</p>
                          <p className="mt-0.5 font-bold text-slate-900">{opt.scheduledArrival}</p>
                          <p className="text-[10px] text-slate-500">{opt.platform}</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-slate-400">Buffer</p>
                          <p
                            className={`mt-0.5 font-bold ${
                              opt.riskLevel === 'LOW'
                                ? 'text-emerald-600'
                                : opt.riskLevel === 'MEDIUM'
                                ? 'text-amber-600'
                                : 'text-rose-600'
                            }`}
                          >
                            {formatMinutes(opt.availableTransferMinutes)}
                          </p>
                          <p className="text-[10px] text-slate-500">{opt.connectionFeasible ? 'Feasible' : 'Likely missed'}</p>
                        </div>
                      </div>

                      <p className="mt-3 text-xs leading-relaxed text-slate-600">{opt.explanation}</p>
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {opt.seatAvailabilityNote}
                      </span>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-600">
                        Not Bookable
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
