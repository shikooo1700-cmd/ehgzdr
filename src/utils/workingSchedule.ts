export type WeekdayKey = 'sat' | 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri';

export interface DaySchedule {
  enabled: boolean;
  start: string; // HH:MM (24h)
  end: string;   // HH:MM (24h)
}

export type WeeklyWorkingSchedule = Record<WeekdayKey, DaySchedule>;

export const WEEKDAYS_META: ReadonlyArray<{
  key: WeekdayKey;
  label: string;
  shortLabel: string;
  jsDay: number;
}> = [
  { key: 'sat', label: 'السبت', shortLabel: 'سبت', jsDay: 6 },
  { key: 'sun', label: 'الأحد', shortLabel: 'أحد', jsDay: 0 },
  { key: 'mon', label: 'الإثنين', shortLabel: 'إثنين', jsDay: 1 },
  { key: 'tue', label: 'الثلاثاء', shortLabel: 'ثلاثاء', jsDay: 2 },
  { key: 'wed', label: 'الأربعاء', shortLabel: 'أربعاء', jsDay: 3 },
  { key: 'thu', label: 'الخميس', shortLabel: 'خميس', jsDay: 4 },
  { key: 'fri', label: 'الجمعة', shortLabel: 'جمعة', jsDay: 5 },
];

export const WEEKDAY_KEYS: readonly WeekdayKey[] = [
  'sat',
  'sun',
  'mon',
  'tue',
  'wed',
  'thu',
  'fri',
];

const JS_DAY_TO_KEY: Readonly<Record<number, WeekdayKey>> = {
  0: 'sun',
  1: 'mon',
  2: 'tue',
  3: 'wed',
  4: 'thu',
  5: 'fri',
  6: 'sat',
};

export const TIME_PATTERN = /^[0-2][0-9]:[0-5][0-9]$/;

export const DEFAULT_WORKING_SCHEDULE: WeeklyWorkingSchedule = {
  sat: { enabled: true, start: '10:00', end: '20:00' },
  sun: { enabled: true, start: '10:00', end: '20:00' },
  mon: { enabled: true, start: '10:00', end: '20:00' },
  tue: { enabled: true, start: '10:00', end: '20:00' },
  wed: { enabled: true, start: '10:00', end: '20:00' },
  thu: { enabled: true, start: '10:00', end: '20:00' },
  fri: { enabled: false, start: '10:00', end: '20:00' },
};

export function cloneSchedule(schedule: WeeklyWorkingSchedule): WeeklyWorkingSchedule {
  return {
    sat: { ...schedule.sat },
    sun: { ...schedule.sun },
    mon: { ...schedule.mon },
    tue: { ...schedule.tue },
    wed: { ...schedule.wed },
    thu: { ...schedule.thu },
    fri: { ...schedule.fri },
  };
}

export function timeToMinutes(hhmm: string): number {
  if (!TIME_PATTERN.test(hhmm)) return -1;
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (h < 0 || h > 23 || m < 0 || m > 59) return -1;
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTimeArabic12h(hhmm: string): string {
  const mins = timeToMinutes(hhmm);
  if (mins < 0) return hhmm;
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h24 >= 12 ? 'م' : 'ص';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

export const HALF_HOUR_TIME_OPTIONS: ReadonlyArray<{ value: string; label: string }> = Array.from(
  { length: 48 },
  (_, idx) => {
    const value = minutesToTime(idx * 30);
    return { value, label: formatTimeArabic12h(value) };
  }
);

export function isValidDaySchedule(day: unknown): day is DaySchedule {
  if (!day || typeof day !== 'object') return false;
  const d = day as Record<string, unknown>;
  if (typeof d.enabled !== 'boolean') return false;
  if (typeof d.start !== 'string' || typeof d.end !== 'string') return false;
  return timeToMinutes(d.start) >= 0 && timeToMinutes(d.end) >= 0;
}

export function normalizeWorkingSchedule(raw: unknown): WeeklyWorkingSchedule | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const rec = raw as Record<string, unknown>;
  let hasAnyValid = false;
  const result = cloneSchedule(DEFAULT_WORKING_SCHEDULE);

  for (const key of WEEKDAY_KEYS) {
    const entry = rec[key];
    if (isValidDaySchedule(entry)) {
      result[key] = {
        enabled: entry.enabled,
        start: entry.start,
        end: entry.end,
      };
      hasAnyValid = true;
    }
  }

  return hasAnyValid ? result : undefined;
}

export function areWorkingSchedulesEqual(
  a?: WeeklyWorkingSchedule,
  b?: WeeklyWorkingSchedule
): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return WEEKDAY_KEYS.every(
    (k) =>
      a[k].enabled === b[k].enabled &&
      a[k].start === b[k].start &&
      a[k].end === b[k].end
  );
}

export function getWeekdayKeyFromIso(isoDate: string): WeekdayKey | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const dt = new Date(y, m - 1, d);
  if (Number.isNaN(dt.getTime())) return null;
  return JS_DAY_TO_KEY[dt.getDay()] ?? null;
}

export function getWeekdayLabelFromIso(isoDate: string): string {
  const key = getWeekdayKeyFromIso(isoDate);
  if (!key) return '';
  return WEEKDAYS_META.find((w) => w.key === key)?.label ?? '';
}

export function addDaysToIso(isoDate: string, deltaDays: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const dt = new Date(y, m - 1, d + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function generateSlotsForRange(
  start: string,
  end: string,
  stepMinutes = 30
): string[] {
  const startMins = timeToMinutes(start);
  const endMins = timeToMinutes(end);
  if (startMins < 0 || endMins < 0 || endMins <= startMins || stepMinutes <= 0) {
    return [];
  }
  const slots: string[] = [];
  for (let t = startMins; t < endMins; t += stepMinutes) {
    slots.push(minutesToTime(t));
  }
  return slots;
}

export function getEffectiveSchedule(schedule?: WeeklyWorkingSchedule): WeeklyWorkingSchedule {
  return schedule ?? DEFAULT_WORKING_SCHEDULE;
}

export function getDayScheduleForDate(
  isoDate: string,
  schedule?: WeeklyWorkingSchedule
): DaySchedule | null {
  const key = getWeekdayKeyFromIso(isoDate);
  if (!key) return null;
  const effective = getEffectiveSchedule(schedule);
  return effective[key];
}

export function getSlotsForDate(
  isoDate: string,
  schedule?: WeeklyWorkingSchedule,
  stepMinutes = 30
): string[] {
  const day = getDayScheduleForDate(isoDate, schedule);
  if (!day || !day.enabled) return [];
  return generateSlotsForRange(day.start, day.end, stepMinutes);
}

export function isDateWorkingDay(
  isoDate: string,
  schedule?: WeeklyWorkingSchedule
): boolean {
  return getSlotsForDate(isoDate, schedule).length > 0;
}

export interface UpcomingWorkingDay {
  iso: string;
  dayLabel: string;
  displayLabel: string;
  shortDate: string;
  start: string;
  end: string;
  slots: string[];
}

export function getUpcomingWorkingDays(
  fromIso: string,
  tomorrowIso: string,
  schedule: WeeklyWorkingSchedule | undefined,
  maxDays = 6,
  scanWindow = 14
): UpcomingWorkingDay[] {
  const days: UpcomingWorkingDay[] = [];
  for (let offset = 0; offset < scanWindow && days.length < maxDays; offset++) {
    const iso = addDaysToIso(fromIso, offset);
    const daySchedule = getDayScheduleForDate(iso, schedule);
    if (!daySchedule || !daySchedule.enabled) continue;
    const slots = generateSlotsForRange(daySchedule.start, daySchedule.end, 30);
    if (slots.length === 0) continue;
    const dayLabel = getWeekdayLabelFromIso(iso);
    const shortDate = iso.slice(5).replace('-', '/');
    const displayLabel =
      iso === fromIso ? 'اليوم' : iso === tomorrowIso ? 'غداً' : `${dayLabel} ${shortDate}`;
    days.push({
      iso,
      dayLabel,
      displayLabel,
      shortDate,
      start: daySchedule.start,
      end: daySchedule.end,
      slots,
    });
  }
  return days;
}

function normalizeArabicDigits(input: string): string {
  return input
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

function normalizeArabicForSchedule(input: string): string {
  return normalizeArabicDigits(input)
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .trim();
}

const DAY_NAME_MATCHERS: ReadonlyArray<{ key: WeekdayKey; patterns: RegExp[] }> = [
  { key: 'sat', patterns: [/(?:ال)?سبت/] },
  { key: 'sun', patterns: [/(?:ال)?احد/] },
  { key: 'mon', patterns: [/(?:ال)?(?:اثنين|تنين)/] },
  { key: 'tue', patterns: [/(?:ال)?ثلاثاء?/] },
  { key: 'wed', patterns: [/(?:ال)?اربعاء?/] },
  { key: 'thu', patterns: [/(?:ال)?خميس/] },
  { key: 'fri', patterns: [/(?:ال)?جمعه/] },
];

function extractWeekdayKeysInOrder(segment: string): WeekdayKey[] {
  const hits: Array<{ key: WeekdayKey; index: number }> = [];
  for (const matcher of DAY_NAME_MATCHERS) {
    for (const pattern of matcher.patterns) {
      const m = pattern.exec(segment);
      if (m) {
        hits.push({ key: matcher.key, index: m.index });
        break;
      }
    }
  }
  return hits.sort((a, b) => a.index - b.index).map((h) => h.key);
}

export function parseArabicWorkingDaysText(workingDays?: string): Set<WeekdayKey> | null {
  if (!workingDays || !workingDays.trim()) return null;
  const text = normalizeArabicForSchedule(workingDays);
  if (!text) return null;

  if (/(?:مغلق|مغلقه|متوقف|لا يوجد)/.test(text)) {
    return new Set<WeekdayKey>();
  }

  const exclusionSplit = text.split(/(?:ما\s*عدا|عدا|باستثناء|الا\s+يوم|الا\s+|اجازه\s+يوم|اجازه)/);
  const hasExclusion = exclusionSplit.length > 1;
  const mainPart = exclusionSplit[0].trim();
  const excludedPart = hasExclusion ? exclusionSplit.slice(1).join(' ') : '';

  const isDaily = /(?:يوميا|كل\s*يوم|كل\s*الايام|طوال\s*الاسبوع|جميع\s*الايام|ايام\s*الاسبوع)/.test(mainPart);
  if (isDaily) {
    const result = new Set<WeekdayKey>(WEEKDAY_KEYS);
    if (excludedPart) {
      for (const excludedKey of extractWeekdayKeysInOrder(excludedPart)) {
        result.delete(excludedKey);
      }
    }
    return result;
  }

  const orderedMainDays = extractWeekdayKeysInOrder(mainPart);
  if (orderedMainDays.length === 0) {
    if (hasExclusion) {
      const result = new Set<WeekdayKey>(WEEKDAY_KEYS);
      for (const excludedKey of extractWeekdayKeysInOrder(excludedPart)) {
        result.delete(excludedKey);
      }
      return result;
    }
    return null;
  }

  const isRange =
    orderedMainDays.length === 2 &&
    /(?:—|–|-|\sالي\s|\sحتي\s|\sلـ\s?)/.test(mainPart) &&
    !mainPart.includes('،') &&
    !mainPart.includes(',') &&
    !/\sو\s/.test(mainPart);

  let enabled: Set<WeekdayKey>;
  if (isRange) {
    const startIdx = WEEKDAY_KEYS.indexOf(orderedMainDays[0]);
    const endIdx = WEEKDAY_KEYS.indexOf(orderedMainDays[1]);
    enabled = new Set<WeekdayKey>();
    if (startIdx >= 0 && endIdx >= 0) {
      if (startIdx <= endIdx) {
        for (let i = startIdx; i <= endIdx; i += 1) {
          enabled.add(WEEKDAY_KEYS[i]);
        }
      } else {
        for (let i = startIdx; i < WEEKDAY_KEYS.length; i += 1) {
          enabled.add(WEEKDAY_KEYS[i]);
        }
        for (let i = 0; i <= endIdx; i += 1) {
          enabled.add(WEEKDAY_KEYS[i]);
        }
      }
    }
  } else {
    enabled = new Set<WeekdayKey>(orderedMainDays);
  }

  if (excludedPart) {
    for (const excludedKey of extractWeekdayKeysInOrder(excludedPart)) {
      enabled.delete(excludedKey);
    }
  }

  return enabled;
}

interface ParsedTimeToken {
  hour: number;
  minute: number;
  period: 'am' | 'pm' | null;
}

function snapToHalfHour(totalMinutes: number): number {
  const clamped = Math.max(0, Math.min(23 * 60 + 30, totalMinutes));
  return Math.round(clamped / 30) * 30;
}

function to24hMinutes(token: ParsedTimeToken, inferredPeriod: 'am' | 'pm' | null): number {
  let h = token.hour;
  const period = token.period ?? inferredPeriod;
  if (period === 'pm' && h < 12) h += 12;
  if (period === 'am' && h === 12) h = 0;
  if (h < 0 || h > 23 || token.minute < 0 || token.minute > 59) return -1;
  return h * 60 + token.minute;
}

export function parseArabicWorkingHoursText(
  workingHours?: string
): { start: string; end: string } | null {
  if (!workingHours || !workingHours.trim()) return null;
  const text = normalizeArabicForSchedule(workingHours);
  const timeRegex =
    /(\d{1,2})(?::(\d{2}))?\s*(صباحا|صباح|فجرا|ص|am|مساء|مسا|ظهرا|ظهر|عصرا|عصر|م|pm)?/gi;

  const tokens: ParsedTimeToken[] = [];
  let match: RegExpExecArray | null;
  while ((match = timeRegex.exec(text)) !== null) {
    const hour = Number(match[1]);
    const minute = match[2] ? Number(match[2]) : 0;
    const rawPeriod = (match[3] || '').toLowerCase();
    if (Number.isNaN(hour) || Number.isNaN(minute) || hour > 23 || minute > 59) continue;
    let period: 'am' | 'pm' | null = null;
    if (rawPeriod === 'ص' || rawPeriod === 'am' || rawPeriod.startsWith('صباح') || rawPeriod.startsWith('فجر')) {
      period = 'am';
    } else if (
      rawPeriod === 'م' ||
      rawPeriod === 'pm' ||
      rawPeriod.startsWith('مسا') ||
      rawPeriod.startsWith('ظهر') ||
      rawPeriod.startsWith('عصر')
    ) {
      period = 'pm';
    }
    tokens.push({ hour, minute, period });
    if (tokens.length >= 2) break;
  }

  if (tokens.length < 2) return null;
  const [first, second] = tokens;
  const firstInferred = first.period ?? (second.period && first.hour <= second.hour ? second.period : null);
  const secondInferred = second.period ?? first.period;
  const startMinsRaw = to24hMinutes(first, firstInferred);
  const endMinsRaw = to24hMinutes(second, secondInferred);
  if (startMinsRaw < 0 || endMinsRaw < 0) return null;

  const startMins = snapToHalfHour(startMinsRaw);
  const endMins = snapToHalfHour(endMinsRaw);
  if (endMins <= startMins) return null;

  return {
    start: minutesToTime(startMins),
    end: minutesToTime(endMins),
  };
}

export function deriveScheduleFromWorkingText(
  workingDays?: string,
  workingHours?: string
): WeeklyWorkingSchedule {
  const base = cloneSchedule(DEFAULT_WORKING_SCHEDULE);
  const parsedDays = parseArabicWorkingDaysText(workingDays);
  const parsedHours = parseArabicWorkingHoursText(workingHours);

  for (const key of WEEKDAY_KEYS) {
    base[key] = {
      enabled: parsedDays ? parsedDays.has(key) : base[key].enabled,
      start: parsedHours ? parsedHours.start : base[key].start,
      end: parsedHours ? parsedHours.end : base[key].end,
    };
  }
  return base;
}

export function resolveEffectiveWorkingSchedule(
  schedule?: WeeklyWorkingSchedule,
  workingDays?: string,
  workingHours?: string
): WeeklyWorkingSchedule {
  if (schedule) return schedule;
  if (workingDays?.trim() || workingHours?.trim()) {
    return deriveScheduleFromWorkingText(workingDays, workingHours);
  }
  return DEFAULT_WORKING_SCHEDULE;
}

export function summarizeWorkingDays(schedule: WeeklyWorkingSchedule): string {
  const enabledMeta = WEEKDAYS_META.filter((d) => schedule[d.key].enabled);
  if (enabledMeta.length === 0) return 'العيادة مغلقة مؤقتاً';
  if (enabledMeta.length === 7) return 'يومياً (طوال الأسبوع)';

  // Check if enabled days form a single contiguous block in WEEKDAYS_META order
  const indices = enabledMeta.map((d) => WEEKDAYS_META.findIndex((w) => w.key === d.key));
  const isContiguous =
    indices.length >= 3 &&
    indices.every((val, i) => i === 0 || val === indices[i - 1] + 1);

  if (isContiguous) {
    return `${enabledMeta[0].label} — ${enabledMeta[enabledMeta.length - 1].label}`.slice(0, 100);
  }
  if (enabledMeta.length === 6) {
    const offDay = WEEKDAYS_META.find((d) => !schedule[d.key].enabled);
    if (offDay) {
      return `يومياً ما عدا ${offDay.label}`.slice(0, 100);
    }
  }
  return enabledMeta.map((d) => d.label).join('، ').slice(0, 100);
}

export function summarizeWorkingHours(schedule: WeeklyWorkingSchedule): string {
  const enabled = WEEKDAY_KEYS.map((k) => schedule[k]).filter((d) => d.enabled);
  if (enabled.length === 0) return 'لا توجد ساعات عمل';
  const first = enabled[0];
  const allSame = enabled.every((d) => d.start === first.start && d.end === first.end);
  if (allSame) {
    return `${formatTimeArabic12h(first.start)} — ${formatTimeArabic12h(first.end)}`.slice(0, 100);
  }
  const minStart = Math.min(...enabled.map((d) => timeToMinutes(d.start)));
  const maxEnd = Math.max(...enabled.map((d) => timeToMinutes(d.end)));
  if (minStart >= 0 && maxEnd > minStart) {
    return `حسب الجدول (${formatTimeArabic12h(minutesToTime(minStart))} — ${formatTimeArabic12h(minutesToTime(maxEnd))})`.slice(0, 100);
  }
  return 'حسب جدول العيادة الأسبوعي';
}
