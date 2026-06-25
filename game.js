import {
  FilesetResolver,
  FaceLandmarker,
  HandLandmarker,
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs";

// ---------- DOM ----------
const video = document.getElementById("video");
const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");
const oppImg = document.getElementById("oppImg");
const oppLabel = document.getElementById("oppLabel");
const playerLabel = document.getElementById("playerLabel");
const dirBadge = document.getElementById("dirBadge");
const overlay = document.getElementById("overlay");
const countdownGroup = document.getElementById("countdownGroup");
const chamRow = document.getElementById("chamRow");
const countNum = document.getElementById("countNum");
const resultText = document.getElementById("resultText");
const startBtn = document.getElementById("startBtn");
const hint = document.getElementById("hint");
const modeToggle = document.getElementById("modeToggle");
const scoreWinEl = document.getElementById("scoreWin");
const scoreLoseEl = document.getElementById("scoreLose");

// ---------- 상태 ----------
const DIRS = ["left", "center", "right"];
const REVEAL_DIRS = ["left", "right"]; // 세번째 박 공개는 좌/우만
const DIR_KO = { left: "왼쪽", center: "가운데", right: "오른쪽" };
let mode = "attack";        // attack | defense
let playing = false;
let liveDir = "center";     // 현재 프레임에서 인식된 플레이어 방향
let score = { win: 0, lose: 0 };

// 이미지 경로: 오른쪽 자산을 좌우반전해 왼쪽으로 사용
const ASSET = {
  idle: ["assets/idle1.png", "assets/idle2.png"],
  face: { left: "assets/face_left.png", center: "assets/face_center.png", right: "assets/face_right.png" },
  hand: { left: "assets/hand_left.png", center: "assets/hand_center.png", right: "assets/hand_right.png" },
  win: ["assets/youwin1.png", "assets/youwin2.png"],   // 플레이어 승 → 상대 반응
  lose: ["assets/youlose1.png", "assets/youlose2.png"], // 플레이어 패 → 상대 반응
};

let faceLandmarker = null;
let handLandmarker = null;

// ---------- 모델 로딩 ----------
async function loadModels() {
  const fileset = await FilesetResolver.forVisionTasks(
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm"
  );
  faceLandmarker = await FaceLandmarker.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath:
        "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
      delegate: "GPU",
    },
    runningMode: "VIDEO",
    numFaces: 1,
  });
  handLandmarker = await HandLandmarker.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath:
        "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
      delegate: "GPU",
    },
    runningMode: "VIDEO",
    numHands: 1,
  });
}

// ---------- 웹캠 ----------
async function startCamera() {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: "user", width: 640, height: 480 },
    audio: false,
  });
  video.srcObject = stream;
  await new Promise((res) => (video.onloadedmetadata = res));
  await video.play();
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
}

// ---------- 방향 판정 헬퍼 ----------
// 좌표는 원본 영상 기준. 화면은 미러로 표시되므로, 사용자 체감 방향에 맞춰
// "미러 좌표(1-x)"로 환산해 좌/우를 판단한다.
function classifyFace(landmarks) {
  // 코끝(1), 좌측 윤곽(234), 우측 윤곽(454)
  const nose = landmarks[1];
  const l = landmarks[234];
  const r = landmarks[454];
  const span = r.x - l.x || 1e-6;
  let ratio = (nose.x - l.x) / span; // 0(좌)~1(우) in 원본좌표
  ratio = 1 - ratio;                  // 미러 환산
  if (ratio < 0.42) return "left";
  if (ratio > 0.58) return "right";
  return "center";
}

function classifyHand(landmarks) {
  // 손목(0) -> 중지끝(12) 벡터로 가리키는 방향 판단
  const wrist = landmarks[0];
  const tip = landmarks[12];
  let dx = tip.x - wrist.x; // 원본좌표
  dx = -dx;                  // 미러 환산
  const dy = tip.y - wrist.y;
  // 수평 성분이 충분히 크면 좌/우, 아니면 가운데
  if (Math.abs(dx) > 0.12 && Math.abs(dx) > Math.abs(dy) * 0.7) {
    return dx < 0 ? "left" : "right";
  }
  return "center";
}

// ---------- 인식 루프 ----------
function detectionLoop() {
  if (video.readyState >= 2) {
    const ts = performance.now();
    let dir = "center";
    if (mode === "attack") {
      // 손 인식
      const res = handLandmarker.detectForVideo(video, ts);
      if (res.landmarks && res.landmarks.length) {
        dir = classifyHand(res.landmarks[0]);
        drawHand(res.landmarks[0]);
      } else {
        clearCanvas();
      }
    } else {
      // 얼굴 인식
      const res = faceLandmarker.detectForVideo(video, ts);
      if (res.faceLandmarks && res.faceLandmarks.length) {
        dir = classifyFace(res.faceLandmarks[0]);
      }
      clearCanvas();
    }
    liveDir = dir;
    dirBadge.textContent = DIR_KO[dir];
  }
  requestAnimationFrame(detectionLoop);
}

function clearCanvas() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}
function drawHand(lm) {
  clearCanvas();
  ctx.fillStyle = "rgba(77,208,255,.9)";
  for (const p of lm) {
    ctx.beginPath();
    ctx.arc(p.x * canvas.width, p.y * canvas.height, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---------- 자리표시자 (실제 PNG 없을 때 폴백) ----------
function placeholderSVG(label, dir, color) {
  const arrow = dir === "left" ? "◀" : dir === "right" ? "▶" : "●";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300">
    <rect width="400" height="300" fill="#23263d"/>
    <text x="200" y="120" font-size="80" text-anchor="middle" fill="${color}">${arrow}</text>
    <text x="200" y="200" font-size="28" text-anchor="middle" fill="#9aa0c0" font-family="sans-serif">${label}</text>
  </svg>`;
  return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
}

// ---------- 상대 이미지 ----------
function setOpponentImage(kind, dir) {
  const color = kind === "face" ? "#ff4d6d" : "#4dd0ff";
  const label = (kind === "face" ? "얼굴 " : "손날 ") + DIR_KO[dir];
  oppImg.onerror = () => {
    oppImg.onerror = null;
    oppImg.src = placeholderSVG(label, dir, color);
  };
  oppImg.classList.remove("mirror");
  oppImg.src = ASSET[kind][dir];
}

let idleTimer = null;
function startIdle() {
  let i = 0;
  oppImg.classList.remove("mirror");
  const tick = () => {
    const idx = i % ASSET.idle.length;
    oppImg.onerror = () => {
      oppImg.onerror = null;
      oppImg.src = placeholderSVG("대기중 " + (idx + 1), "center", "#9aa0c0");
    };
    oppImg.src = ASSET.idle[idx];
    i++;
  };
  tick();
  idleTimer = setInterval(tick, 600);
}
function stopIdle() {
  if (idleTimer) clearInterval(idleTimer);
  idleTimer = null;
}

// 승리/패배 반응 (2장 반복)
let reactionTimer = null;
function startReaction(frames) {
  stopReaction();
  oppImg.classList.remove("mirror");
  let i = 0;
  const tick = () => {
    oppImg.onerror = null;
    oppImg.src = frames[i % frames.length];
    i++;
  };
  tick();
  reactionTimer = setInterval(tick, 380);
}
function stopReaction() {
  if (reactionTimer) clearInterval(reactionTimer);
  reactionTimer = null;
}

// ---------- 게임 흐름 ----------
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function hideOverlay() {
  overlay.hidden = true;
}

// 카운트다운: "참 참 참" 위에 숫자(3·2·1)를 겹쳐 표시
function showCountdownBeat(idx, num) {
  overlay.hidden = false;
  countdownGroup.hidden = false;
  resultText.hidden = true;
  [...chamRow.children].forEach((s, i) => s.classList.toggle("active", i === idx));
  countNum.textContent = num;
  countNum.style.animation = "none";
  void countNum.offsetWidth;
  countNum.style.animation = "";
}

// 결과: 승리/패배 텍스트
function showResult(text, cls) {
  overlay.hidden = false;
  countdownGroup.hidden = true;
  resultText.hidden = false;
  resultText.className = "result-text " + cls;
  resultText.textContent = text;
  resultText.style.animation = "none";
  void resultText.offsetWidth;
  resultText.style.animation = "";
}

async function playRound() {
  if (playing) return;
  playing = true;
  startBtn.disabled = true;
  startBtn.style.visibility = "hidden";
  stopIdle();
  stopReaction();

  const oppKind = mode === "attack" ? "face" : "hand"; // 상대가 보여줄 자산
  const oppDir = REVEAL_DIRS[Math.floor(Math.random() * REVEAL_DIRS.length)]; // 좌/우만

  // 대기/가운데 상태로 시작 — 공격: 대기중 사진(idle), 수비: 손날 가운데
  if (mode === "attack") startIdle();
  else setOpponentImage("hand", "center");

  // "참 참 참" 위에 3·2·1 — 동시에 진행
  showCountdownBeat(0, "3");
  await wait(680);
  showCountdownBeat(1, "2");
  await wait(680);
  // "1" 박자에서 상대가 방향 공개 + 플레이어 방향 동시 확정
  showCountdownBeat(2, "1");
  const playerDir = liveDir;
  stopIdle();
  setOpponentImage(oppKind, oppDir);
  await wait(850);

  // 판정 — 공격: 일치하면 승 / 수비: 일치하면 패
  const match = playerDir === oppDir;
  const playerWon = mode === "attack" ? match : !match;

  if (playerWon) score.win++;
  else score.lose++;
  scoreWinEl.textContent = score.win;
  scoreLoseEl.textContent = score.lose;

  showResult(playerWon ? "승리!" : "패배!", playerWon ? "win" : "lose");
  startReaction(playerWon ? ASSET.win : ASSET.lose); // 상대 반응 2장 반복
  hint.textContent = `나: ${DIR_KO[playerDir]} · 상대: ${DIR_KO[oppDir]}`;

  await wait(1800);
  stopReaction();
  hideOverlay();
  startIdle();
  startBtn.disabled = false;
  startBtn.style.visibility = "visible";
  startBtn.textContent = "다시 대결!";
  playing = false;
}

// ---------- 모드 전환 ----------
modeToggle.addEventListener("click", (e) => {
  const btn = e.target.closest(".mode-btn");
  if (!btn || playing) return;
  mode = btn.dataset.mode;
  [...modeToggle.children].forEach((b) => b.classList.toggle("active", b === btn));
  if (mode === "attack") {
    playerLabel.textContent = "나 (손)";
    oppLabel.textContent = "상대 (얼굴)";
  } else {
    playerLabel.textContent = "나 (얼굴)";
    oppLabel.textContent = "상대 (손날)";
  }
});

startBtn.addEventListener("click", playRound);

// ---------- 부트 ----------
(async function init() {
  try {
    startIdle();
    oppLabel.textContent = "상대 (얼굴)";
    await startCamera();
    hint.textContent = "AI 모델 로딩중…";
    await loadModels();
    detectionLoop();
    startBtn.disabled = false;
    startBtn.textContent = "대결 시작!";
    hint.textContent = "손/고개를 좌·우로 움직여 방향을 확인해 보세요.";
  } catch (err) {
    console.error(err);
    hint.textContent = "초기화 실패: " + err.message + " (웹캠 권한/네트워크 확인)";
  }
})();
