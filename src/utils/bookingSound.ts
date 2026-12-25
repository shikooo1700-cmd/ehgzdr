const SOUND_PREF_KEY = 'sanad_booking_sound_enabled';

let audioCtx: AudioContext | null = null;
let unlockBound = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  return audioCtx;
}

export function isBookingSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(SOUND_PREF_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function setBookingSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOUND_PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota errors
  }
}

export function initBookingSoundUnlock(): void {
  if (typeof window === 'undefined' || unlockBound) return;
  unlockBound = true;
  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true, once: true });
  window.addEventListener('keydown', unlock, { passive: true, once: true });
}

export function playNewBookingSound(force = false): void {
  if (!force && !isBookingSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const scheduleNotes = () => {
    try {
      const now = ctx.currentTime;
      const notes = [
        { freq: 523.25, start: 0, duration: 0.24, gain: 0.16 }, // C5
        { freq: 659.25, start: 0.16, duration: 0.26, gain: 0.18 }, // E5
        { freq: 783.99, start: 0.34, duration: 0.42, gain: 0.2 }, // G5
      ];

      for (const note of notes) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(note.freq, now + note.start);

        env.gain.setValueAtTime(0.0001, now + note.start);
        env.gain.exponentialRampToValueAtTime(note.gain, now + note.start + 0.025);
        env.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);

        osc.connect(env);
        env.connect(ctx.destination);
        osc.start(now + note.start);
        osc.stop(now + note.start + note.duration + 0.03);
      }
    } catch {
      // Ignore audio scheduling errors in restricted contexts
    }
  };

  if (ctx.state === 'suspended') {
    void ctx
      .resume()
      .then(scheduleNotes)
      .catch(() => undefined);
    return;
  }
  scheduleNotes();
}
