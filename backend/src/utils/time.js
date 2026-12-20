/**
 * Timezone-consistent date and time helpers for railway schedule calculations.
 * Uses explicit YYYY-MM-DD + HH:mm parsing anchored to a consistent IANA timezone
 * offset or UTC arithmetic so DST/local machine timezone never skews buffer math.
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidDateString(dateStr) {
  if (typeof dateStr !== 'string' || !DATE_RE.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function isValidTimeString(timeStr) {
  return typeof timeStr === 'string' && TIME_RE.test(timeStr);
}

/**
 * Parse a railway schedule date (YYYY-MM-DD) and time (HH:mm) into UTC epoch minutes
 * representing wall-clock schedule minutes inside a single consistent timezone.
 */
export function toScheduleEpochMs(dateStr, timeStr, dayOffset = 0) {
  if (!isValidDateString(dateStr)) {
    throw new Error(`Invalid date format: "${dateStr}". Expected YYYY-MM-DD.`);
  }
  if (!isValidTimeString(timeStr)) {
    throw new Error(`Invalid time format: "${timeStr}". Expected HH:mm (24-hour).`);
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  return Date.UTC(y, m - 1, d + dayOffset, hh, mm, 0, 0);
}

export function addMinutesMs(epochMs, minutes) {
  return epochMs + minutes * 60_000;
}

export function diffMinutes(laterMs, earlierMs) {
  return Math.round((laterMs - earlierMs) / 60_000);
}

/**
 * Format schedule epoch ms back into { date: 'YYYY-MM-DD', time: 'HH:mm', dayShift }.
 */
export function formatScheduleTime(epochMs, baseDateStr = null) {
  const dt = new Date(epochMs);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  const hh = String(dt.getUTCHours()).padStart(2, '0');
  const mm = String(dt.getUTCMinutes()).padStart(2, '0');
  const date = `${y}-${m}-${d}`;
  const time = `${hh}:${mm}`;

  let dayShift = 0;
  if (baseDateStr && isValidDateString(baseDateStr)) {
    const baseMs = toScheduleEpochMs(baseDateStr, '00:00');
    const targetDayMs = toScheduleEpochMs(date, '00:00');
    dayShift = Math.round((targetDayMs - baseMs) / 86_400_000);
  }

  return {
    date,
    time,
    dayShift,
    display: dayShift > 0 ? `${time} (+${dayShift}d)` : dayShift < 0 ? `${time} (${dayShift}d)` : time,
    isoLocal: `${date}T${time}:00`,
  };
}

export function formatDuration(minutes) {
  if (minutes === null || minutes === undefined || Number.isNaN(minutes)) return 'N/A';
  const sign = minutes < 0 ? '-' : '';
  const abs = Math.abs(Math.round(minutes));
  const hrs = Math.floor(abs / 60);
  const mins = abs % 60;
  if (hrs === 0) return `${sign}${mins} min`;
  if (mins === 0) return `${sign}${hrs} hr`;
  return `${sign}${hrs} hr ${mins} min`;
}

/**
 * Returns today's date string (YYYY-MM-DD) in a specific timezone.
 */
export function todayInTimezone(timeZone = 'Asia/Kolkata') {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return formatter.format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function addDaysToDate(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}
