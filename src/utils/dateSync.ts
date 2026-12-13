import { useEffect, useState } from 'react';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SKEW_THRESHOLD_MS = 30_000;
const MIN_VALID_EPOCH_MS = 1_700_000_000_000;

let clockOffsetMs = 0;
let lastNotifiedTodayIso = '';
const listeners = new Set<(todayIso: string) => void>();

export function formatLocalIsoDate(date: Date = new Date()): string {
  const safe = Number.isNaN(date.getTime()) ? new Date() : date;
  const year = safe.getFullYear();
  const month = String(safe.getMonth() + 1).padStart(2, '0');
  const day = String(safe.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getSyncedNow(): Date {
  return new Date(Date.now() + clockOffsetMs);
}

export function getTodayIso(): string {
  return formatLocalIsoDate(getSyncedNow());
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const baseIso = ISO_DATE_RE.test(isoDate) ? isoDate : getTodayIso();
  const base = new Date(`${baseIso}T12:00:00Z`);
  if (Number.isNaN(base.getTime())) {
    const fallback = getSyncedNow();
    fallback.setDate(fallback.getDate() + deltaDays);
    return formatLocalIsoDate(fallback);
  }
  base.setUTCDate(base.getUTCDate() + deltaDays);
  const year = base.getUTCFullYear();
  const month = String(base.getUTCMonth() + 1).padStart(2, '0');
  const day = String(base.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTomorrowIso(): string {
  return shiftIsoDate(getTodayIso(), 1);
}

function notifyIfDateChanged(): void {
  const current = getTodayIso();
  if (current === lastNotifiedTodayIso) return;
  lastNotifiedTodayIso = current;
  listeners.forEach((cb) => {
    try {
      cb(current);
    } catch {
      // ignore subscriber errors
    }
  });
}

let syncInFlight: Promise<void> | null = null;

export async function syncClockWithServer(): Promise<void> {
  if (syncInFlight) return syncInFlight;
  if (typeof fetch !== 'function') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    notifyIfDateChanged();
    return;
  }

  syncInFlight = (async () => {
    try {
      const t0 = Date.now();
      const res = await fetch('/api/time', { cache: 'no-store' });
      const t1 = Date.now();
      if (!res.ok) return;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) return;
      const data = (await res.json()) as { nowMs?: unknown };
      if (
        typeof data.nowMs !== 'number' ||
        !Number.isFinite(data.nowMs) ||
        data.nowMs < MIN_VALID_EPOCH_MS
      ) {
        return;
      }
      const midpointLocalMs = t0 + Math.round((t1 - t0) / 2);
      const rawOffset = data.nowMs - midpointLocalMs;
      clockOffsetMs = Math.abs(rawOffset) > SKEW_THRESHOLD_MS ? rawOffset : 0;
    } catch {
      // Offline or unreachable backend: silently retain device clock
    } finally {
      syncInFlight = null;
      notifyIfDateChanged();
    }
  })();

  return syncInFlight;
}

function getMsUntilNextLocalMidnight(): number {
  const now = getSyncedNow();
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    250
  );
  const diff = nextMidnight.getTime() - now.getTime();
  return Math.max(1000, Math.min(diff, 86_400_500));
}

export function initServerClockSync(): () => void {
  lastNotifiedTodayIso = getTodayIso();
  let midnightTimer: number | null = null;
  let periodicTimer: number | null = null;

  const scheduleMidnightTick = () => {
    if (midnightTimer !== null) {
      window.clearTimeout(midnightTimer);
    }
    midnightTimer = window.setTimeout(() => {
      notifyIfDateChanged();
      void syncClockWithServer();
      scheduleMidnightTick();
    }, getMsUntilNextLocalMidnight());
  };

  const handleWake = () => {
    notifyIfDateChanged();
    scheduleMidnightTick();
    void syncClockWithServer();
  };

  const handleVisibility = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      handleWake();
    }
  };

  void syncClockWithServer();
  scheduleMidnightTick();

  periodicTimer = window.setInterval(() => {
    notifyIfDateChanged();
  }, 60_000);

  window.addEventListener('focus', handleWake);
  window.addEventListener('online', handleWake);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibility);
  }

  return () => {
    if (midnightTimer !== null) window.clearTimeout(midnightTimer);
    if (periodicTimer !== null) window.clearInterval(periodicTimer);
    window.removeEventListener('focus', handleWake);
    window.removeEventListener('online', handleWake);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibility);
    }
  };
}

export function useCurrentDateIso(): { todayIso: string; tomorrowIso: string } {
  const [todayIso, setTodayIso] = useState<string>(() => getTodayIso());

  useEffect(() => {
    const latest = getTodayIso();
    if (latest !== todayIso) {
      setTodayIso(latest);
    }
    const listener = (nextToday: string) => {
      setTodayIso((prev) => (prev === nextToday ? prev : nextToday));
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, [todayIso]);

  return {
    todayIso,
    tomorrowIso: shiftIsoDate(todayIso, 1),
  };
}
