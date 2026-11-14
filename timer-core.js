// Timer time is derived from a persisted wall-clock deadline, never callback counts.
export const MAX_DURATION_MS = 24 * 60 * 60 * 1000;
export const STATE_KEY = 'sandtime.timer.v2';
export const PREFS_KEY = 'sandtime.preferences.v2';

export function parseTime(value) {
  const text = String(value).trim();
  let seconds = 0;
  if (/^\d+(?:\.\d+)?$/.test(text)) {
    seconds = Number(text) * 60;
  } else if (/^\d+:\d{1,2}(?::\d{1,2})?$/.test(text)) {
    const parts = text.split(':').map(Number);
    if (parts.at(-1) >= 60 || (parts.length === 3 && parts[1] >= 60)) return 0;
    seconds = parts.length === 2 ? parts[0] * 60 + parts[1] : parts[0] * 3600 + parts[1] * 60 + parts[2];
  } else {
    const match = text.match(/^(?:(\d+)\s*시간\s*)?(?:(\d+)\s*분\s*)?(?:(\d+)\s*초\s*)?$/);
    if (!match || !text) return 0;
    seconds = Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0);
  }
  seconds = Math.round(seconds);
  return Number.isFinite(seconds) && seconds > 0 && seconds * 1000 <= MAX_DURATION_MS ? seconds : 0;
}

export function formatTime(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const parts = [Math.floor(seconds / 60) % 60, seconds % 60];
  const hours = Math.floor(seconds / 3600);
  if (hours) parts.unshift(hours);
  return parts.map(n => String(n).padStart(2, '0')).join(':');
}

export function idleState(durationMs = 600000) {
  return { version: 2, phase: 'idle', durationMs, remainingMs: durationMs, endsAt: null };
}

export function remaining(state, now = Date.now()) {
  return state.phase === 'running'
    ? Math.max(0, Math.min(state.durationMs, state.endsAt - now))
    : state.remainingMs;
}

export function advance(state, now = Date.now()) {
  return state.phase === 'running' && remaining(state, now) === 0
    ? { ...state, phase: 'finished', remainingMs: 0, endsAt: null }
    : state;
}

export function start(state, now = Date.now()) {
  const ms = state.phase === 'paused' ? state.remainingMs : state.durationMs;
  return { ...state, phase: 'running', remainingMs: ms, endsAt: now + ms };
}

export function pause(state, now = Date.now()) {
  if (state.phase !== 'running') return state;
  const current = advance(state, now);
  return current.phase === 'finished' ? current : { ...current, phase: 'paused', remainingMs: remaining(current, now), endsAt: null };
}

export function restore(raw, now = Date.now()) {
  try {
    const s = JSON.parse(raw);
    if (!s || s.version !== 2 || !['idle', 'running', 'paused', 'finished'].includes(s.phase)) return null;
    if (!Number.isSafeInteger(s.durationMs) || s.durationMs < 1000 || s.durationMs > MAX_DURATION_MS) return null;
    if (!Number.isSafeInteger(s.remainingMs) || s.remainingMs < 0 || s.remainingMs > s.durationMs) return null;
    if (s.phase === 'running' && (!Number.isSafeInteger(s.endsAt) || s.endsAt <= 0 || s.endsAt - now > MAX_DURATION_MS)) return null;
    if (s.phase !== 'running' && s.endsAt !== null) return null;
    if (s.phase === 'idle' && s.remainingMs !== s.durationMs) return null;
    if (s.phase === 'paused' && s.remainingMs === 0) return null;
    if (s.phase === 'finished' && s.remainingMs !== 0) return null;
    return advance({ version: 2, phase: s.phase, durationMs: s.durationMs, remainingMs: s.remainingMs, endsAt: s.endsAt }, now);
  } catch { return null; }
}
