import React from 'react';
import { ArrowRight, Clock, Moon, Train, AlertCircle } from 'lucide-react';
import { formatMinutes, RISK_STYLES } from '../utils/format.js';

export function JourneyTimeline({ journey, riskResult }) {
  if (!journey || !riskResult) return null;

  const riskStyle = RISK_STYLES[riskResult.riskLevel] || RISK_STYLES.UNKNOWN;
  const delay = riskResult.firstTrainDelayMinutes ?? 0;
  const buffer = riskResult.availableTransferMinutes;

  return (
    <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <Train className="h-4 w-4 text-sky-600" />
          Connection Timeline at {journey.connectingStation}
        </div>
        <div className="flex items-center gap-2">
          {riskResult.isOvernight && (
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 border border-indigo-200">
              <Moon className="h-3 w-3" />
              Overnight Transfer
            </span>
          )}
          <span className="text-xs text-slate-500">TZ: {riskResult.timezone || 'Asia/Kolkata'}</span>
        </div>
      </div>

      {/* Horizontal visual step flow */}
      <div className="grid gap-4 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:items-center">
        {/* Step 1: First Train Arrival */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            1. First Train Arrives
          </p>
          <p className="mt-1 text-sm font-bold text-slate-900">
            {journey.firstTrainNumber} · {journey.firstTrainName}
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-extrabold text-slate-900">
              {riskResult.expectedArrivalTime || journey.firstTrainScheduledArrival}
            </span>
            {delay > 0 && (
              <span className="text-xs line-through text-slate-400">
                {journey.firstTrainScheduledArrival}
              </span>
            )}
          </div>
          <p className={`mt-1 text-xs font-semibold ${delay >= 45 ? 'text-rose-600' : delay >= 15 ? 'text-amber-600' : 'text-emerald-600'}`}>
            {riskResult.firstTrainDelayMinutes === null
              ? 'Status unavailable'
              : delay > 0
              ? `Delayed +${delay} min`
              : delay < 0
              ? `Early ${delay} min`
              : 'On Schedule'}
          </p>
        </div>

        <div className="hidden md:flex items-center justify-center text-slate-300">
          <ArrowRight className="h-5 w-5" />
        </div>

        {/* Step 2: Transfer Buffer */}
        <div className={`rounded-xl border p-4 ${riskStyle.bg} ${riskStyle.border}`}>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            2. Station Transfer Window
          </p>
          <p className={`mt-1 text-xl font-extrabold ${riskStyle.text}`}>
            {buffer === null || buffer === undefined ? 'Unverified' : `${formatMinutes(buffer)} buffer`}
          </p>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-600">
            <Clock className="h-3.5 w-3.5" />
            Min required: <span className="font-semibold">{journey.minimumTransferTimeMinutes} min</span>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Raw gap: <span className="font-semibold">{riskResult.rawConnectionGapMinutes ?? '—'} min</span>
          </p>
        </div>

        <div className="hidden md:flex items-center justify-center text-slate-300">
          <ArrowRight className="h-5 w-5" />
        </div>

        {/* Step 3: Connecting Departure */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            3. Connecting Train Departs
          </p>
          <p className="mt-1 text-sm font-bold text-slate-900">
            {journey.connectingTrainNumber} · {journey.connectingTrainName}
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-extrabold text-slate-900">
              {riskResult.expectedConnectingDepartureTime || journey.connectingTrainScheduledDeparture}
            </span>
            {(riskResult.connectingTrainDelayMinutes || 0) > 0 && (
              <span className="text-xs line-through text-slate-400">
                {journey.connectingTrainScheduledDeparture}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs font-medium text-slate-500">
            {(riskResult.connectingTrainDelayMinutes || 0) > 0
              ? `Delayed +${riskResult.connectingTrainDelayMinutes} min`
              : `To ${journey.destinationStation}`}
          </p>
        </div>
      </div>

      {/* Linear Progress Indicator */}
      {buffer !== null && buffer !== undefined && (
        <div className="mt-5">
          <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Buffer Safety Gauge</span>
            <span>
              Low ≥ {riskResult.thresholdsUsed?.lowMinBuffer ?? 45}m · Med {riskResult.thresholdsUsed?.mediumMinBuffer ?? 15}–{(riskResult.thresholdsUsed?.lowMinBuffer ?? 45) - 1}m · High &lt; {riskResult.thresholdsUsed?.mediumMinBuffer ?? 15}m
            </span>
          </div>
          <div className="relative h-3 w-full overflow-hidden rounded-full bg-slate-200">
            <div className="flex h-full w-full">
              <div className="h-full w-1/3 bg-rose-200/80" />
              <div className="h-full w-1/3 bg-amber-200/80" />
              <div className="h-full w-1/3 bg-emerald-200/80" />
            </div>
            <div
              className="absolute top-0 h-full w-1.5 -translate-x-1/2 rounded-full bg-slate-900 ring-2 ring-white transition-all duration-500"
              style={{
                left: `${Math.max(2, Math.min(98, ((buffer + 30) / 120) * 100))}%`,
              }}
            />
          </div>
          {buffer < 0 && (
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600">
              <AlertCircle className="h-3.5 w-3.5" />
              Negative buffer: expected arrival exceeds safe transfer window by {formatMinutes(Math.abs(buffer))}.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
