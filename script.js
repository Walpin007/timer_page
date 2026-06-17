const input = document.getElementById("timerInput");
const startBtn = document.getElementById("startBtn");
const resetBtn = document.getElementById("resetBtn");
const timeText = document.getElementById("timeText");
const topSand = document.getElementById("topSand");
const bottomSand = document.getElementById("bottomSand");

let timer = null;
let totalSeconds = 0;
let remainingSeconds = 0;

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

    if (parts.length === 2) {
      return parts[0] * 60 + parts[1];
    }

    if (parts.length === 3) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
  }

  if (!isNaN(Number(text))) {
    return Number(text) * 60;
  }

  return 0;
}

function formatTime(seconds) {
  const min = Math.floor(seconds / 60);
  const sec = seconds % 60;

  return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

function updateDisplay() {
  timeText.textContent = formatTime(remainingSeconds);

  const progress = 1 - remainingSeconds / totalSeconds;

  topSand.style.height = `${50 * (1 - progress)}%`;
  bottomSand.style.height = `${50 * progress}%`;
}

function startTimer() {
  clearInterval(timer);

  totalSeconds = parseTime(input.value);

  if (totalSeconds <= 0) {
    alert("시간을 다시 입력해주세요. 예: 10분, 1시간 30분, 90초");
    return;
  }

  remainingSeconds = totalSeconds;
  updateDisplay();

  timer = setInterval(() => {
    remainingSeconds--;

    if (remainingSeconds <= 0) {
      remainingSeconds = 0;
      updateDisplay();
      clearInterval(timer);
      alert("타이머가 끝났습니다!");
      return;
    }

    updateDisplay();
  }, 1000);
}

function resetTimer() {
  clearInterval(timer);
  remainingSeconds = 0;
  totalSeconds = 1;
  timeText.textContent = "00:00";
  topSand.style.height = "50%";
  bottomSand.style.height = "0%";
}

startBtn.addEventListener("click", startTimer);
resetBtn.addEventListener("click", resetTimer);