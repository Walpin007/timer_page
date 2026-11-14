import { STATE_KEY, PREFS_KEY, parseTime, formatTime, idleState, remaining, advance, start, pause, restore } from './timer-core.js';

const $ = id => document.getElementById(id);
const themes = {
  bath: { title: '첨벙첨벙, 목욕 시간', description: '오리와 함께, 즐겁게 기다려요.', running: '오리와 첨벙첨벙', ending: '이제 슬슬 마무리해 볼까요?', done: '참 잘했어요. 목욕 끝!', after: '이제 포근한 수건을 만날 시간이에요.' },
  ocean: { title: '두둥실, 바닷속 여행', description: '물고기와 함께, 천천히 흘러가요.', running: '물고기와 두둥실', ending: '우리 여행이 곧 끝나요', done: '즐거운 바닷속 여행 끝!', after: '물고기 친구에게 안녕 인사해요.' },
  night: { title: '반짝반짝, 별빛 시간', description: '하루의 속도를 조금 늦춰 볼까요?', running: '별빛 아래 쉬는 중', ending: '곧 별빛 시간이 끝나요', done: '편안한 시간이었나요?', after: '천천히 숨을 쉬고, 다음 순간을 맞아요.' },
  classic: { title: '차곡차곡, 나만의 시간', description: '모래 한 알, 작은 순간에 집중해요.', running: '지금 이 순간에 집중', ending: '마지막 모래가 내려와요', done: '오늘의 집중, 잘 마쳤어요!', after: '잠시 기지개를 켜고 쉬어 가세요.' }
};
let storageWarning = false;
function read(key) { try { return localStorage.getItem(key); } catch { return null; } }
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch { if (!storageWarning) { storageWarning = true; toast('이 브라우저에서는 저장할 수 없어, 창을 닫으면 타이머가 복원되지 않습니다.'); } }
}
let preferences = { theme: 'bath', sound: true, wake: true };
try {
  const saved = JSON.parse(read(PREFS_KEY));
  if (saved && themes[saved.theme]) preferences.theme = saved.theme;
  if (typeof saved?.sound === 'boolean') preferences.sound = saved.sound;
  if (typeof saved?.wake === 'boolean') preferences.wake = saved.wake;
} catch { /* Use defaults when saved preferences are invalid. */ }
let state = restore(read(STATE_KEY)) || idleState();
let audioContext = null;
let wakeLock = null;
let requestingWake = false;
let toastTimeout;
let flipTimeout;
let lastDisplay = '';
let lastPhase = '';
let lastStatus = '';
let lastProgress = -1;
let completionSoundPending = false;

function toast(message) {
  clearTimeout(toastTimeout);
  $('toast').textContent = message;
  $('toast').hidden = false;
  toastTimeout = setTimeout(() => { $('toast').hidden = true; }, 4500);
}
function durationText(ms) {
  const secs = Math.round(ms / 1000);
  if (secs % 3600 === 0) return `${secs / 3600}시간`;
  if (secs % 60 === 0) return `${secs / 60}분`;
  return secs < 60 ? `${secs}초` : `${Math.floor(secs / 60)}분 ${secs % 60}초`;
}
function persist() { write(STATE_KEY, state); }
function savePreferences() { write(PREFS_KEY, preferences); }
function applyPreferences() {
  const theme = themes[preferences.theme];
  document.body.dataset.theme = preferences.theme;
  $('themeTitle').textContent = theme.title;
  $('themeDescription').textContent = theme.description;
  $('finishedTitle').textContent = theme.done;
  $('finishedDescription').textContent = theme.after;
  document.querySelectorAll('[data-theme-choice]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.themeChoice === preferences.theme)));
  $('soundToggle').checked = preferences.sound;
  $('soundStatus').textContent = preferences.sound ? '끝나면 부드러운 소리로 알려요' : '종료 소리가 꺼져 있어요';
  $('wakeToggle').checked = preferences.wake;
  document.querySelector('meta[name="theme-color"]').content = { bath: '#f6f5ed', ocean: '#edf5f4', night: '#252e43', classic: '#f4efe5' }[preferences.theme];
  render();
}
function renderSand(ratio) {
  const progress = 1 - ratio;
  const surface = 202 - 109 * Math.sqrt(ratio);
  const top = ratio > 0 ? `M160 ${surface} Q260 ${surface + 5 * progress} 360 ${surface} V204 H160Z` : '';
  const peak = 332 - 113 * Math.sqrt(progress);
  const spread = 142 * Math.sqrt(progress);
  const bottom = progress > 0 ? `M${260 - spread} 333 Q${260 - spread * .3} ${peak + 18} 260 ${peak} Q${260 + spread * .3} ${peak + 18} ${260 + spread} 333Z` : '';
  $('topSandShape').setAttribute('d', top);
  $('topSandTexture').setAttribute('d', top);
  $('bottomSandShape').setAttribute('d', bottom);
  $('bottomSandTexture').setAttribute('d', bottom);
  $('fallingSand').setAttribute('d', `M260 201V${Math.max(204, peak)}`);
}
function render() {
  const ms = remaining(state);
  const ratio = Math.max(0, Math.min(1, ms / state.durationMs));
  const display = formatTime(ms);
  const theme = themes[preferences.theme];
  if (display !== lastDisplay) {
    $('timeText').textContent = display;
    $('timeText').classList.toggle('has-hours', display.length > 5);
    document.title = `${display} · 모래시간`;
    lastDisplay = display;
  }
  if (lastPhase !== state.phase) {
    lastPhase = state.phase;
    document.body.dataset.phase = state.phase;
    $('finishedMessage').hidden = state.phase !== 'finished';
    $('startLabel').textContent = { idle: '시작하기', running: '잠깐 쉬기', paused: '이어서 시작', finished: '한 번 더 시작' }[state.phase];
    $('startIcon').setAttribute('href', state.phase === 'running' ? '#i-pause' : '#i-play');
  }
  const locked = ['running', 'paused'].includes(state.phase);
  document.querySelectorAll('[data-minutes]').forEach(button => {
    button.disabled = locked;
    button.setAttribute('aria-pressed', String(Number(button.dataset.minutes) * 60000 === state.durationMs));
  });
  $('timerInput').disabled = locked;
  $('applyTimeBtn').disabled = locked;
  $('durationLocked').hidden = !locked;
  $('durationLabel').textContent = durationText(state.durationMs);
  const status = state.phase === 'running' ? (ms <= Math.min(60000, state.durationMs * .2) ? theme.ending : theme.running) : { idle: `우리의 즐거운 ${durationText(state.durationMs)}`, paused: '잠깐 쉬고 있어요', finished: '약속한 시간이 다 됐어요' }[state.phase];
  if (status !== lastStatus) { $('statusText').textContent = status; lastStatus = status; }
  $('timeHint').textContent = state.phase === 'running' ? `${new Date(state.endsAt).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit', hour12: true })}에 끝나요 · ${durationText(state.durationMs)} 타이머` : { idle: '준비되면 시작해 주세요', paused: '준비되면 이어서 시작해 주세요', finished: '수고했어요. 우리 다음에 또 만나요!' }[state.phase];
  const progress = Math.round(ratio * 1000) / 10;
  if (progress !== lastProgress) {
    lastProgress = progress;
    $('progressFill').style.width = `${progress}%`;
    $('progressTrack').setAttribute('aria-valuenow', String(Math.round(progress)));
    renderSand(ratio);
  }
}
function update() {
  const next = advance(state);
  if (next !== state) {
    state = next;
    persist();
    completionSoundPending = true;
    syncWakeLock();
  }
  render();
  if (state.phase === 'finished' && completionSoundPending && !document.hidden) {
    completionSoundPending = false;
    playChime();
  }
}
async function prepareAudio() {
  if (!preferences.sound) return;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    audioContext ||= new Audio();
    if (audioContext.state !== 'running') await audioContext.resume();
  } catch { /* Timer remains usable when audio is unavailable. */ }
}
function playChime() {
  if (!preferences.sound || audioContext?.state !== 'running') return;
  [523.25, 659.25, 783.99, 1046.5].forEach((frequency, i) => {
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const time = audioContext.currentTime + i * .23;
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(.14, time + .025);
    gain.gain.exponentialRampToValueAtTime(.001, time + .7);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(time);
    oscillator.stop(time + .75);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  });
}
function wakeWanted() { return preferences.wake && state.phase === 'running' && !document.hidden; }
function updateWakeLabel(message) {
  $('wakeStatus').textContent = message || (!preferences.wake ? '기기의 자동 잠금 설정을 따릅니다' : !('wakeLock' in navigator) ? '이 브라우저는 화면 켜두기를 지원하지 않아요' : wakeLock && !wakeLock.released ? '화면을 켜두고 있어요' : '타이머가 흐르는 동안 화면을 켜둬요');
}
async function syncWakeLock() {
  if (!wakeWanted()) {
    if (wakeLock) { const old = wakeLock; wakeLock = null; await old.release().catch(() => {}); }
    updateWakeLabel();
    return;
  }
  if (!('wakeLock' in navigator) || wakeLock || requestingWake) { updateWakeLabel(); return; }
  requestingWake = true;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (!wakeWanted()) { await lock.release(); return; }
    wakeLock = lock;
    lock.addEventListener('release', () => {
      if (wakeLock === lock) wakeLock = null;
      updateWakeLabel(wakeWanted() ? '화면 유지가 해제됐어요 · 절전 설정을 확인해 주세요' : undefined);
    });
    updateWakeLabel();
  } catch { updateWakeLabel('화면 유지가 제한됐어요 · 기기 설정을 확인해 주세요'); }
  finally { requestingWake = false; }
}
function setDuration(seconds) {
  if (['running', 'paused'].includes(state.phase)) return;
  state = idleState(seconds * 1000);
  completionSoundPending = false;
  persist();
  render();
  $('inputError').hidden = true;
  $('timerInput').removeAttribute('aria-invalid');
  $('inputHelp').textContent = '숫자만 입력하면 분으로 설정됩니다 · 최대 24시간';
}
function startTimer() {
  update();
  if (state.phase === 'running') {
    state = pause(state);
  } else {
    const replay = state.phase === 'finished';
    prepareAudio();
    state = start(state);
    if (replay && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      clearTimeout(flipTimeout);
      $('hourglassWrap').classList.add('flipping');
      flipTimeout = setTimeout(() => $('hourglassWrap').classList.remove('flipping'), 650);
    }
  }
  completionSoundPending = false;
  persist();
  render();
  syncWakeLock();
}
function resetTimer() {
  state = idleState(state.durationMs);
  completionSoundPending = false;
  clearTimeout(flipTimeout);
  $('hourglassWrap').classList.remove('flipping');
  persist();
  render();
  syncWakeLock();
}
function setFocus(enabled) {
  document.body.classList.toggle('focus-mode', enabled);
  $('focusBtn').setAttribute('aria-pressed', String(enabled));
  const label = enabled ? '작게 보기' : '크게 보기';
  $('focusBtn').querySelector('span').textContent = label;
  $('focusBtn').setAttribute('aria-label', label);
  $('focusBtn').title = label;
  window.scrollTo({ top: 0, behavior: 'instant' });
}

// Native modal dialog keeps keyboard focus and all timer options in one place.
const optionsDialog = $('optionsDialog');
function fitOptionsDialog() {
  const height = window.visualViewport?.height || window.innerHeight;
  optionsDialog.style.setProperty('--dialog-viewport-height', `${Math.floor(height)}px`);
}
function openOptions() {
  if (optionsDialog.open) return;
  update();
  fitOptionsDialog();
  document.body.classList.add('options-open');
  optionsDialog.showModal();
}
function closeOptions() {
  if (optionsDialog.open) optionsDialog.close();
}
$('optionsBtn').addEventListener('click', openOptions);
$('closeOptionsBtn').addEventListener('click', closeOptions);
$('doneOptionsBtn').addEventListener('click', closeOptions);
$('resetFromOptionsBtn').addEventListener('click', () => {
  resetTimer();
  $('timerInput').focus();
});
optionsDialog.addEventListener('close', () => {
  document.body.classList.remove('options-open');
  $('optionsBtn').focus({ preventScroll: true });
});
optionsDialog.addEventListener('click', event => {
  if (event.target !== optionsDialog) return;
  const box = optionsDialog.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) closeOptions();
});
window.visualViewport?.addEventListener('resize', () => {
  if (!optionsDialog.open) return;
  fitOptionsDialog();
  if (optionsDialog.contains(document.activeElement)) document.activeElement.scrollIntoView({ block: 'nearest' });
});
window.addEventListener('resize', () => { if (optionsDialog.open) fitOptionsDialog(); });

$('startBtn').addEventListener('click', startTimer);
$('resetBtn').addEventListener('click', resetTimer);
$('timeForm').addEventListener('submit', event => {
  event.preventDefault();
  if (['running', 'paused'].includes(state.phase)) return;
  const seconds = parseTime($('timerInput').value);
  if (!seconds) {
    $('inputError').textContent = '1초부터 24시간까지 입력해 주세요. 예: 7분, 01:30';
    $('inputError').hidden = false;
    $('timerInput').setAttribute('aria-invalid', 'true');
    return;
  }
  $('timerInput').removeAttribute('aria-invalid');
  setDuration(seconds);
  $('timerInput').blur();
  $('inputHelp').textContent = `${durationText(seconds * 1000)} 타이머로 설정했어요.`;
});
document.querySelectorAll('[data-minutes]').forEach(button => button.addEventListener('click', () => { setDuration(Number(button.dataset.minutes) * 60); $('timerInput').value = ''; $('timerInput').removeAttribute('aria-invalid'); }));
document.querySelectorAll('[data-theme-choice]').forEach(button => button.addEventListener('click', () => { preferences.theme = button.dataset.themeChoice; savePreferences(); applyPreferences(); }));
$('soundToggle').addEventListener('change', () => {
  preferences.sound = $('soundToggle').checked;
  if (preferences.sound) prepareAudio();
  savePreferences();
  applyPreferences();
});
$('wakeToggle').addEventListener('change', () => { preferences.wake = $('wakeToggle').checked; savePreferences(); syncWakeLock(); });
$('focusBtn').addEventListener('click', async () => {
  const enabled = !document.body.classList.contains('focus-mode');
  setFocus(enabled);
  try {
    if (enabled && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    else if (!enabled && document.fullscreenElement) await document.exitFullscreen();
  } catch { /* CSS focus mode also works on iPhone, which may not allow fullscreen. */ }
});
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) setFocus(false); });
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('optionsDialog').open) setFocus(false);
});
function reconcile() {
  const wasRunning = state.phase === 'running';
  const saved = restore(read(STATE_KEY));
  if (saved) state = saved;
  if (wasRunning && state.phase === 'finished') completionSoundPending = true;
  update();
  syncWakeLock();
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) reconcile();
  else syncWakeLock();
});
window.addEventListener('pageshow', reconcile);
window.addEventListener('storage', event => {
  if (event.key === STATE_KEY) { const saved = restore(event.newValue); if (saved) state = saved; update(); syncWakeLock(); }
  if (event.key === PREFS_KEY) {
    try {
      const saved = JSON.parse(event.newValue);
      if (saved && themes[saved.theme] && typeof saved.sound === 'boolean' && typeof saved.wake === 'boolean') { preferences = saved; applyPreferences(); syncWakeLock(); }
    } catch { /* Ignore malformed changes. */ }
  }
});
applyPreferences();
updateWakeLabel();
// Only repaint on visible pages. The persisted deadline keeps time while suspended.
setInterval(() => { if (!document.hidden && state.phase === 'running') update(); }, 125);
syncWakeLock();
