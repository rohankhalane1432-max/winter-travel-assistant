export function formatMinutes(minutes) {
  if (minutes === null || minutes === undefined || Number.isNaN(Number(minutes))) {
    return 'N/A';
  }
  const n = Math.round(Number(minutes));
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs < 60) return `${sign}${abs} min`;
  const hrs = Math.floor(abs / 60);
  const rem = abs % 60;
  return rem === 0 ? `${sign}${hrs}h` : `${sign}${hrs}h ${rem}m`;
}

export function formatRelativeTime(isoString) {
  if (!isoString) return 'Just now';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return isoString;
  const diffSec = Math.round((Date.now() - dt.getTime()) / 1000);
  if (diffSec < 60) return `${Math.max(1, diffSec)}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function formatDateTime(isoString) {
  if (!isoString) return '—';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return isoString;
  return dt.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getTodayIsoDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const RISK_STYLES = {
  LOW: {
    label: 'Low Risk',
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
    dot: 'bg-emerald-500',
    solid: '#10b981',
  },
  MEDIUM: {
    label: 'Medium Risk',
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
    dot: 'bg-amber-500',
    solid: '#f59e0b',
  },
  HIGH: {
    label: 'High Risk',
    bg: 'bg-rose-50',
    text: 'text-rose-700',
    border: 'border-rose-200',
    dot: 'bg-rose-500',
    solid: '#ef4444',
  },
  UNKNOWN: {
    label: 'Unverified',
    bg: 'bg-slate-100',
    text: 'text-slate-600',
    border: 'border-slate-200',
    dot: 'bg-slate-400',
    solid: '#64748b',
  },
};

export const SAMPLE_CORRIDOR_PRESETS = [
  {
    label: 'NDLS → BSB via CNB (High Fog Risk)',
    sourceStation: 'New Delhi',
    sourceCode: 'NDLS',
    connectingStation: 'Kanpur Central',
    connectingCode: 'CNB',
    destinationStation: 'Varanasi Jn',
    destinationCode: 'BSB',
    firstTrainNumber: '12302',
    firstTrainName: 'Howrah Rajdhani Express',
    connectingTrainNumber: '22436',
    connectingTrainName: 'Vande Bharat Express',
    firstTrainScheduledArrival: '09:05',
    connectingTrainScheduledDeparture: '10:08',
    minimumTransferTimeMinutes: 25,
  },
  {
    label: 'NDLS → LKO via CNB (Medium Risk)',
    sourceStation: 'New Delhi',
    sourceCode: 'NDLS',
    connectingStation: 'Kanpur Central',
    connectingCode: 'CNB',
    destinationStation: 'Lucknow NR',
    destinationCode: 'LKO',
    firstTrainNumber: '12420',
    firstTrainName: 'Gomti Express',
    connectingTrainNumber: '12004',
    connectingTrainName: 'Lucknow Shatabdi Express',
    firstTrainScheduledArrival: '09:40',
    connectingTrainScheduledDeparture: '11:20',
    minimumTransferTimeMinutes: 25,
  },
  {
    label: 'NDLS → BPL via AGC (Low Risk)',
    sourceStation: 'New Delhi',
    sourceCode: 'NDLS',
    connectingStation: 'Agra Cantt',
    connectingCode: 'AGC',
    destinationStation: 'Bhopal Jn',
    destinationCode: 'BPL',
    firstTrainNumber: '12002',
    firstTrainName: 'Bhopal Shatabdi Express',
    connectingTrainNumber: '12138',
    connectingTrainName: 'Punjab Mail',
    firstTrainScheduledArrival: '08:10',
    connectingTrainScheduledDeparture: '10:30',
    minimumTransferTimeMinutes: 20,
  },
  {
    label: 'NDLS → PNBE Overnight via CNB',
    sourceStation: 'New Delhi',
    sourceCode: 'NDLS',
    connectingStation: 'Kanpur Central',
    connectingCode: 'CNB',
    destinationStation: 'Patna Jn',
    destinationCode: 'PNBE',
    firstTrainNumber: '12556',
    firstTrainName: 'Gorakhdham Express',
    connectingTrainNumber: '12310',
    connectingTrainName: 'Tejas Rajdhani Express',
    firstTrainScheduledArrival: '23:15',
    connectingTrainScheduledDeparture: '01:55',
    minimumTransferTimeMinutes: 30,
  },
];
