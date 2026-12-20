import React from 'react';
import { AlertTriangle, CheckCircle2, HelpCircle, Radio, FlaskConical, CloudOff, Clock, Sparkles, Cpu } from 'lucide-react';
import { RISK_STYLES } from '../utils/format.js';

export function RiskBadge({ level = 'UNKNOWN', size = 'sm', showIcon = true }) {
  const key = String(level || 'UNKNOWN').toUpperCase();
  const style = RISK_STYLES[key] || RISK_STYLES.UNKNOWN;
  const sizeClass =
    size === 'lg'
      ? 'px-3.5 py-1.5 text-sm gap-2'
      : size === 'xs'
      ? 'px-2 py-0.5 text-[11px] gap-1'
      : 'px-2.5 py-1 text-xs gap-1.5';

  const Icon =
    key === 'LOW'
      ? CheckCircle2
      : key === 'MEDIUM' || key === 'HIGH'
      ? AlertTriangle
      : HelpCircle;

  return (
    <span
      className={`inline-flex items-center rounded-full border font-semibold whitespace-nowrap ${style.bg} ${style.text} ${style.border} ${sizeClass}`}
    >
      {showIcon ? (
        <Icon className={size === 'lg' ? 'h-4 w-4' : 'h-3.5 w-3.5'} />
      ) : (
        <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      )}
      {style.label}
    </span>
  );
}

export function DataSourceBadge({ source = 'SAMPLE', label = null, size = 'xs' }) {
  const norm = String(source || 'SAMPLE').toUpperCase();
  const sizeClass = size === 'sm' ? 'px-2.5 py-1 text-xs gap-1.5' : 'px-2 py-0.5 text-[10px] gap-1';

  if (norm === 'LIVE') {
    return (
      <span
        className={`inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 font-bold uppercase tracking-wider text-emerald-700 whitespace-nowrap ${sizeClass}`}
        title="Verified response from external Railway API"
      >
        <Radio className="h-3 w-3 animate-pulse" />
        {label || 'LIVE'}
      </span>
    );
  }

  if (norm === 'STALE') {
    return (
      <span
        className={`inline-flex items-center rounded-full border border-orange-200 bg-orange-50 font-bold uppercase tracking-wider text-orange-700 whitespace-nowrap ${sizeClass}`}
        title="Cached status older than freshness threshold — refresh recommended"
      >
        <Clock className="h-3 w-3" />
        {label || 'STALE'}
      </span>
    );
  }

  if (norm === 'UNAVAILABLE') {
    return (
      <span
        className={`inline-flex items-center rounded-full border border-slate-300 bg-slate-100 font-bold uppercase tracking-wider text-slate-600 whitespace-nowrap ${sizeClass}`}
        title="Real railway API unavailable"
      >
        <CloudOff className="h-3 w-3" />
        {label || 'UNAVAILABLE'}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center rounded-full border border-dashed border-amber-300 bg-amber-50 font-bold uppercase tracking-wider text-amber-800 whitespace-nowrap ${sizeClass}`}
      title="Simulated sample schedule — not live railway data"
    >
      <FlaskConical className="h-3 w-3" />
      {label || 'SAMPLE DATA'}
    </span>
  );
}

export function AiSourceBadge({ aiSource }) {
  const isBedrock = aiSource === 'AMAZON_BEDROCK';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
        isBedrock
          ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
          : 'border-sky-200 bg-sky-50 text-sky-700'
      }`}
    >
      {isBedrock ? <Sparkles className="h-3.5 w-3.5" /> : <Cpu className="h-3.5 w-3.5" />}
      {isBedrock ? 'Amazon Bedrock' : 'Rule-Based Fallback'}
    </span>
  );
}

export function StatusPill({ status = 'ACTIVE' }) {
  const map = {
    ACTIVE: 'bg-sky-50 text-sky-700 border-sky-200',
    COMPLETED: 'bg-slate-100 text-slate-600 border-slate-200',
    CANCELLED: 'bg-rose-50 text-rose-700 border-rose-200',
    ARCHIVED: 'bg-slate-100 text-slate-500 border-slate-200',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
        map[status] || map.ACTIVE
      }`}
    >
      {status}
    </span>
  );
}
