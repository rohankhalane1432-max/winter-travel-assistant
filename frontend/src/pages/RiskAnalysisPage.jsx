import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  CloudFog,
  GitCompareArrows,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { api } from '../services/api.js';
import { AiSourceBadge, DataSourceBadge, RiskBadge } from '../components/Badges.jsx';
import { JourneyTimeline } from '../components/JourneyTimeline.jsx';
import { formatDateTime, formatMinutes } from '../utils/format.js';

export function RiskAnalysisPage() {
  const { journeyId: paramId } = useParams();
  const navigate = useNavigate();
  const { journeys, refreshAll, pushToast } = useApp();

  const selectedId = paramId || journeys[0]?.journeyId || '';
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [recalculating, setRecalculating] = useState(false);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    api
      .getJourney(selectedId)
      .then((res) => {
        if (!cancelled) setDetail(res.data);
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

  const handleRecalculate = async () => {
    if (!selectedId) return;
    setRecalculating(true);
    try {
      const res = await api.calculateRisk(selectedId, { skipCache: true });
      setDetail((prev) => ({
        ...res.data.journey,
        riskHistory: prev?.riskHistory || [],
      }));
      await refreshAll({ silent: true });
      const tr = res.data?.riskTransition;
      pushToast(
        tr?.changed
          ? `Analysis complete! Risk changed ${tr.previousRiskLevel} → ${tr.newRiskLevel}.`
          : `Analysis refreshed — ${res.data?.riskResult?.riskLevel} Risk.`,
        tr?.worsened ? 'warning' : 'success'
      );
    } catch (err) {
      pushToast(err.message, 'error');
    } finally {
      setRecalculating(false);
    }
  };

  if (!journeys.length && !loading) {
    return (
      <div className="card p-12 text-center">
        <h2 className="text-lg font-bold text-slate-900">No Journeys to Analyze</h2>
        <p className="mt-1 text-sm text-slate-500">Create a journey first to view deterministic risk calculations and AI explanations.</p>
        <Link to="/journeys/new" className="btn-primary mt-4">Add New Journey</Link>
      </div>
    );
  }

  const risk = detail?.lastRiskResult;
  const ai = detail?.lastAiExplanation;
  const firstStatus = detail?.lastTrainStatus?.firstTrain;
  const connStatus = detail?.lastTrainStatus?.connectingTrain;

  return (
    <div className="space-y-6">
      {/* Header + Selector */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Connection Risk Analysis
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Backend-calculated deterministic risk breakdown with Amazon Bedrock AI explanation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            className="input-field !w-auto min-w-[260px]"
            value={selectedId}
            onChange={(e) => navigate(`/analysis/${e.target.value}`)}
          >
            {journeys.map((j) => (
              <option key={j.journeyId} value={j.journeyId}>
                {j.firstTrainNumber} → {j.connectingTrainNumber} ({j.connectingStation}) · {j.currentRiskLevel}
              </option>
            ))}
          </select>
          <button
            onClick={handleRecalculate}
            disabled={recalculating || !selectedId}
            className="btn-primary"
          >
            {recalculating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            Recalculate Risk
          </button>
        </div>
      </div>

      {loading || !detail || !risk ? (
        <div className="card p-12 text-center text-sm text-slate-500">
          <Loader2 className="mx-auto mb-2 h-6 w-6 animate-spin text-sky-500" />
          Loading connection risk analysis...
        </div>
      ) : (
        <>
          {/* Summary Header Card */}
          <div className="card p-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <RiskBadge level={risk.riskLevel} size="lg" />
                  <DataSourceBadge source={risk.dataSource} size="sm" />
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                    Risk Score: {risk.riskScore}/100
                  </span>
                </div>
                <h3 className="mt-3 text-xl font-extrabold text-slate-900">
                  {detail.sourceStation} → {detail.connectingStation} → {detail.destinationStation}
                </h3>
                <p className="mt-1 text-sm text-slate-600">{risk.explanation}</p>
              </div>
              <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
                <Link to={`/alternatives/${detail.journeyId}`} className="btn-secondary">
                  <GitCompareArrows className="h-4 w-4" />
                  View Alternative Trains
                </Link>
              </div>
            </div>

            {risk.warnings?.length > 0 && (
              <div className="mt-4 space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                {risk.warnings.map((w, idx) => (
                  <p key={idx} className="flex items-start gap-2 text-xs text-amber-800">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    {w}
                  </p>
                ))}
              </div>
            )}
          </div>

          {risk.datasetAssessment && (
            <div className="card p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Kaggle Train Dataset Check</h4>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Compared with {risk.datasetAssessment.datasetRecordCount?.toLocaleString() || 'uploaded'} train-info records.
                  </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  risk.datasetAssessment.status === 'DATASET_MATCH'
                    ? 'bg-emerald-50 text-emerald-700'
                    : risk.datasetAssessment.status === 'CHECK_REQUIRED'
                      ? 'bg-amber-50 text-amber-700'
                      : 'bg-slate-100 text-slate-700'
                }`}>
                  {risk.datasetAssessment.status?.replaceAll('_', ' ') || 'NOT CHECKED'}
                </span>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {[['First train', risk.datasetAssessment.firstTrain], ['Connecting train', risk.datasetAssessment.connectingTrain]].map(([label, train]) => (
                  <div key={label} className="rounded-xl border border-slate-200 p-3">
                    <p className="text-xs font-semibold text-slate-500">{label}</p>
                    <p className="mt-1 text-sm font-bold text-slate-900">{train?.trainNumber || '—'} {train?.trainName ? `· ${train.trainName}` : ''}</p>
                    {train?.found ? (
                      <>
                        <p className="mt-1 text-xs text-slate-600">{train.sourceStation} → {train.destinationStation}</p>
                        <p className="mt-1 text-xs text-slate-600">Dataset operating day: {train.days || train.rawDays || 'Not specified'} · checked: {train.checkedDay || '—'}</p>
                        <p className={`mt-1 text-xs font-semibold ${train.operatesOnJourneyDate === false ? 'text-amber-700' : 'text-emerald-700'}`}>
                          {train.operatesOnJourneyDate === null ? 'Operating day not verified' : train.operatesOnJourneyDate ? 'Listed for journey day' : 'Not listed for journey day'}
                        </p>
                      </>
                    ) : <p className="mt-1 text-xs text-slate-500">Not found in this dataset; entered train details are retained.</p>}
                  </div>
                ))}
              </div>
              {risk.datasetAssessment.warnings?.length > 0 && (
                <div className="space-y-1 rounded-xl bg-amber-50 p-3">
                  {risk.datasetAssessment.warnings.map((warning, index) => (
                    <p key={index} className="text-xs text-amber-800">• {warning}</p>
                  ))}
                </div>
              )}
              <p className="text-[11px] text-slate-500">
                This static dataset check validates listed train endpoints and operating days only. It does not predict delays or replace current railway timetable/live-running data.
              </p>
            </div>
          )}

          {/* Interactive Timeline */}
          <JourneyTimeline journey={detail} riskResult={risk} />

          {/* Two-column Formula Breakdown + AI Explanation */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Deterministic Math Card */}
            <div className="card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                    <Calculator className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">Deterministic Risk Formula</h4>
                    <p className="text-[11px] text-slate-500">AI never overrides numerical risk calculation</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Backend Verified
                </span>
              </div>

              <div className="space-y-2.5 rounded-xl bg-slate-50 p-4 text-xs font-mono text-slate-700">
                <FormulaRow
                  label="Scheduled Arrival"
                  value={risk.scheduledArrivalTime || detail.firstTrainScheduledArrival}
                />
                <FormulaRow
                  label="+ First Train Delay"
                  value={risk.firstTrainDelayMinutes !== null ? `${risk.firstTrainDelayMinutes} min` : 'UNAVAILABLE'}
                />
                <FormulaRow
                  label="= Expected Arrival"
                  value={risk.expectedArrivalTime}
                  highlight
                />
                <div className="my-2 border-t border-slate-200" />
                <FormulaRow
                  label="Expected Connecting Dep."
                  value={risk.expectedConnectingDepartureTime}
                />
                <FormulaRow
                  label="− Expected Arrival"
                  value={risk.expectedArrivalTime}
                />
                <FormulaRow
                  label="= Raw Transfer Gap"
                  value={risk.rawConnectionGapMinutes !== null ? `${risk.rawConnectionGapMinutes} min` : 'N/A'}
                />
                <FormulaRow
                  label="− Min Station Transfer"
                  value={`${risk.minimumTransferTimeMinutes} min`}
                />
                <FormulaRow
                  label="= Available Transfer Buffer"
                  value={
                    risk.availableTransferMinutes !== null
                      ? formatMinutes(risk.availableTransferMinutes)
                      : 'UNVERIFIED'
                  }
                  highlight
                />
              </div>

              <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2.5">
                  <p className="font-bold text-emerald-700">LOW</p>
                  <p className="text-emerald-600">≥ {risk.thresholdsUsed?.lowMinBuffer ?? 45} min</p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5">
                  <p className="font-bold text-amber-700">MEDIUM</p>
                  <p className="text-amber-600">
                    {risk.thresholdsUsed?.mediumMinBuffer ?? 15}–{(risk.thresholdsUsed?.lowMinBuffer ?? 45) - 1} min
                  </p>
                </div>
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-2.5">
                  <p className="font-bold text-rose-700">HIGH</p>
                  <p className="text-rose-600">&lt; {risk.thresholdsUsed?.mediumMinBuffer ?? 15} min</p>
                </div>
              </div>

              {/* Weather & Train Telemetry */}
              <div className="rounded-xl border border-slate-200 p-4 text-xs space-y-2">
                <div className="flex items-center gap-2 font-bold text-slate-800">
                  <CloudFog className="h-4 w-4 text-sky-500" />
                  Weather & Train Telemetry ({firstStatus?.sourceLabel || risk.dataSource})
                </div>
                <p className="text-slate-600">
                  <strong>{detail.firstTrainNumber}:</strong> {firstStatus?.delayReason || 'Not reported'}
                </p>
                {firstStatus?.visibilityMeters && (
                  <p className="text-slate-500">
                    Visibility: ~{firstStatus.visibilityMeters} m · Platform: {firstStatus.platform || 'TBD'} · Location: {firstStatus.currentLocation || 'En route'}
                  </p>
                )}
                {connStatus && (
                  <p className="text-slate-500 border-t border-slate-100 pt-2">
                    <strong>Connecting {detail.connectingTrainNumber}:</strong>{' '}
                    {connStatus.delayMinutes !== null ? `+${connStatus.delayMinutes} min` : 'Unavailable'} · {connStatus.platform || 'TBD'}
                  </p>
                )}
              </div>
            </div>

            {/* AI Explanation Card */}
            <div className="card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">AI Travel Assistant Explanation</h4>
                    <p className="text-[11px] text-slate-500">Amazon Bedrock Converse API with fallback</p>
                  </div>
                </div>
                <AiSourceBadge aiSource={ai?.aiSource} />
              </div>

              {ai ? (
                <div className="space-y-4">
                  <div className="rounded-xl bg-gradient-to-br from-indigo-50/70 to-sky-50/70 border border-indigo-100 p-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                      Action Urgency: {ai.actionUrgency || 'MONITOR'}
                    </p>
                    <p className="mt-1.5 text-sm font-medium leading-relaxed text-slate-800">
                      {ai.summary}
                    </p>
                  </div>

                  <div>
                    <h5 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Winter Fog & Delay Impact
                    </h5>
                    <p className="mt-1 text-sm text-slate-700 leading-relaxed">{ai.fogImpact}</p>
                  </div>

                  <div>
                    <h5 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Transfer Time Assessment
                    </h5>
                    <p className="mt-1 text-sm text-slate-700 leading-relaxed">{ai.transferAssessment}</p>
                  </div>

                  <div>
                    <h5 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Practical Passenger Suggestions
                    </h5>
                    <ul className="mt-2 space-y-2">
                      {(ai.suggestions || []).map((tip, idx) => (
                        <li key={idx} className="flex items-start gap-2.5 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {ai.fallbackReason && (
                    <p className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-500">
                      <strong>Transparency Note:</strong> {ai.fallbackReason}
                    </p>
                  )}

                  <p className="text-[11px] text-slate-400">
                    Generated {formatDateTime(ai.generatedAt)} · Source: {ai.aiSourceLabel}
                  </p>
                </div>
              ) : (
                <p className="text-sm text-slate-500">Click Recalculate Risk to generate an explanation.</p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function FormulaRow({ label, value, highlight }) {
  return (
    <div className={`flex items-center justify-between ${highlight ? 'font-bold text-slate-900' : ''}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
