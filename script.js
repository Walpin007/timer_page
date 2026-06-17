const input = document.getElementById("timerInput");
const startBtn = document.getElementById("startBtn");
const resetBtn = document.getElementById("resetBtn");

const timeText = document.getElementById("timeText");
const topSand = document.getElementById("topSand");
const bottomSand = document.getElementById("bottomSand");
const fallingSand = document.getElementById("fallingSand");
const hourglass = document.getElementById("hourglass");
const hourglassWrap = document.getElementById("hourglassWrap");

let timer = null;
let totalSeconds = 1;
let remainingSeconds = 0;
let lastSeconds = 0;
let isRunning = false;

function parseTime(text) {
  text = text.trim();

  let seconds = 0;

  const hourMatch = text.match(/(\d+)\s*시간/);
  const minuteMatch = text.match(/(\d+)\s*분/);
  const secondMatch = text.match(/(\d+)\s*초/);

  if (hourMatch) seconds += Number(hourMatch[1]) * 3600;
  if (minuteMatch) seconds += Number(minuteMatch[1]) * 60;
  if (secondMatch) seconds += Number(secondMatch[1]);

  if (seconds > 0) return seconds;

  if (text.includes(":")) {
    const parts = text.split(":").map(Number);

    if (parts.some(isNaN)) return 0;

    if (parts.length === 2) {
      return parts[0] * 60 + parts[1];
    }

    if (parts.length === 3) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
  }

  if (!isNaN(Number(text)) && Number(text) > 0) {
    return Number(text) * 60;
  }

  return 0;
}

function formatTime(seconds) {
  const hour = Math.floor(seconds / 3600);
  const min = Math.floor((seconds % 3600) / 60);
  const sec = seconds % 60;

  if (hour > 0) {
    return `${String(hour).padStart(2, "0")}:${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  }

  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

function updateDisplay() {
  timeText.textContent = formatTime(remainingSeconds);

  const progress = 1 - remainingSeconds / totalSeconds;

  const topHeight = Math.max(0, 100 * (1 - progress));
  const bottomHeight = Math.min(92, 92 * progress);

  topSand.style.height = `${topHeight}%`;
  bottomSand.style.height = `${bottomHeight}%`;
}

function resetSandToTop() {
  topSand.style.transition = "none";
  bottomSand.style.transition = "none";

  topSand.style.height = "100%";
  bottomSand.style.height = "0%";

  requestAnimationFrame(() => {
    topSand.style.transition = "height 0.6s linear";
    bottomSand.style.transition = "height 0.6s linear";
  });
}

function flipHourglass() {
  hourglassWrap.classList.remove("flipping");

  void hourglassWrap.offsetWidth;

  hourglassWrap.classList.add("flipping");

  return new Promise((resolve) => {
    setTimeout(() => {
      hourglassWrap.classList.remove("flipping");
      resolve();
    }, 1100);
  });
}

function runCountdown() {
  isRunning = true;

  fallingSand.style.display = "block";
  hourglass.classList.remove("paused");

  updateDisplay();

  timer = setInterval(() => {
    remainingSeconds--;

    if (remainingSeconds <= 0) {
      remainingSeconds = 0;
      updateDisplay();

      clearInterval(timer);

      fallingSand.style.display = "none";
      hourglass.classList.add("paused");

      isRunning = false;

      alert("타이머가 끝났습니다!");
      return;
    }

    updateDisplay();
  }, 1000);
}

async function startTimer() {
  clearInterval(timer);

  const newSeconds = parseTime(input.value);

  if (newSeconds <= 0) {
    alert("시간을 다시 입력해주세요. 예: 10분, 1시간 30분, 90초, 01:30");
    return;
  }

  fallingSand.style.display = "none";
  hourglass.classList.add("paused");

  const shouldFlip =
    !isRunning &&
    lastSeconds === newSeconds &&
    remainingSeconds === 0;

  totalSeconds = newSeconds;
  remainingSeconds = totalSeconds;
  lastSeconds = newSeconds;

  if (shouldFlip) {
    await flipHourglass();
  }

  resetSandToTop();

  setTimeout(() => {
    runCountdown();
  }, shouldFlip ? 250 : 0);
}

function resetTimer() {
  clearInterval(timer);

  totalSeconds = 1;
  remainingSeconds = 0;
  isRunning = false;

  timeText.textContent = "00:00";

  resetSandToTop();

  fallingSand.style.display = "none";
  hourglass.classList.add("paused");
}

startBtn.addEventListener("click", startTimer);
resetBtn.addEventListener("click", resetTimer);

resetTimer();