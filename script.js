// RoboBlocks — HTML5 Canvas Coding Puzzle Game

const DIRECTIONS = [
  { name: "Up", dx: 0, dy: -1, angle: -Math.PI / 2 },    // 0: North
  { name: "Right", dx: 1, dy: 0, angle: 0 },             // 1: East
  { name: "Down", dx: 0, dy: 1, angle: Math.PI / 2 },    // 2: South
  { name: "Left", dx: -1, dy: 0, angle: Math.PI },       // 3: West
];

const BLOCK_DEFS = {
  forward: { label: "Move Forward", icon: "▲", category: "motion", desc: "Moves the robot 1 tile forward." },
  left: { label: "Turn Left", icon: "↺", category: "motion", desc: "Rotates the robot 90° counter-clockwise." },
  right: { label: "Turn Right", icon: "↻", category: "motion", desc: "Rotates the robot 90° clockwise." },
  pickup: { label: "Pick Up", icon: "◆", category: "action", desc: "Collects a gem on the current tile." },
  repeat: { label: "Repeat", icon: "🔁", category: "control", desc: "Repeats inner blocks 2–6 times." },
};

const LEVELS = [
  {
    id: 1,
    name: "First Steps",
    goalText: "Guide the robot around the walls to the green goal.",
    tutorialTip: "Tutorial: Click or drag Move Forward, Turn Left, and Turn Right into the Program Queue, then press ▶ Start.",
    cols: 5,
    rows: 5,
    start: { x: 0, y: 3, dir: 1 },
    goal: { x: 3, y: 1 },
    walls: [
      { x: 2, y: 2 },
      { x: 3, y: 3 },
    ],
    hazards: [],
    gems: [],
    allowedBlocks: ["forward", "left", "right"],
    maxBlocks: 10,
    optimalBlocks: 7,
    timeLimit: 60,
  },
  {
    id: 2,
    name: "Loop & Collect",
    goalText: "Use Repeat loops to grab the gem, then reach the goal.",
    tutorialTip: "Tip: Add Repeat N×, place Move Forward inside it, exit Repeat, and use Pick Up on the purple gem.",
    cols: 6,
    rows: 6,
    start: { x: 0, y: 4, dir: 1 },
    goal: { x: 4, y: 1 },
    walls: [
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { x: 3, y: 3 },
    ],
    hazards: [
      { x: 1, y: 3 },
      { x: 2, y: 5 },
      { x: 2, y: 4, period: 2, activeOn: 1 },
    ],
    gems: [{ x: 4, y: 4 }],
    allowedBlocks: ["forward", "left", "right", "pickup", "repeat"],
    maxBlocks: 7,
    optimalBlocks: 6,
    timeLimit: 90,
  },
];

// DOM references
const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");
const startScreenEl = document.getElementById("startScreen");
const startGameBtn = document.getElementById("startGameBtn");
const startLevelBtnsEl = document.getElementById("startLevelBtns");
const homeBtn = document.getElementById("homeBtn");
const levelTabsEl = document.getElementById("levelTabs");
const hudLevelEl = document.getElementById("hudLevel");
const stepCounterEl = document.getElementById("stepCounter");
const timerCounterEl = document.getElementById("timerCounter");
const scoreCounterEl = document.getElementById("scoreCounter");
const blockProgressFillEl = document.getElementById("blockProgressFill");
const optimalBadgeEl = document.getElementById("optimalBadge");
const levelTitleEl = document.getElementById("levelTitle");
const levelGoalEl = document.getElementById("levelGoal");
const gemCounterEl = document.getElementById("gemCounter");
const gemLegendEl = document.getElementById("gemLegend");
const blockCounterEl = document.getElementById("blockCounter");
const paletteEl = document.getElementById("palette");
const targetHintEl = document.getElementById("targetHint");
const clearTargetBtn = document.getElementById("clearTargetBtn");
const programQueueEl = document.getElementById("programQueue");
const runBtn = document.getElementById("runBtn");
const resetBtn = document.getElementById("resetBtn");
const clearBtn = document.getElementById("clearBtn");
const statusBarEl = document.getElementById("statusBar");
const statusTextEl = document.getElementById("statusText");
const tutorialTipEl = document.getElementById("tutorialTip");
const tutorialPanelEl = document.getElementById("tutorialPanel");
const toggleTutorialBtn = document.getElementById("toggleTutorialBtn");
const tutorialObjectiveEl = document.getElementById("tutorialObjective");
const tutorialStepsEl = document.getElementById("tutorialSteps");
const tutorialBlocksEl = document.getElementById("tutorialBlocks");
const winOverlayEl = document.getElementById("winOverlay");
const soundBtn = document.getElementById("soundBtn");
const winTitleEl = document.getElementById("winTitle");
const winSummaryEl = document.getElementById("winSummary");
const replayBtn = document.getElementById("replayBtn");
const nextLevelBtn = document.getElementById("nextLevelBtn");
const loseOverlayEl = document.getElementById("loseOverlay");
const loseSummaryEl = document.getElementById("loseSummary");
const retryBtn = document.getElementById("retryBtn");

if (!ctx) {
  throw new Error("Could not initialize 2D canvas context.");
}

// Game state
let currentLevelIndex = 0;
let completedLevels = new Set();
let program = [];
let nextBlockId = 1;
let activeRepeatId = null; // Repeat block currently receiving added blocks
let activeStepId = null;   // Block currently highlighted during execution
let isRunning = false;
let runToken = 0;
let stepsTaken = 0;
let timeRemaining = 60;
let timerActive = false;
let levelScores = {};
let dragState = null;      // Active drag-and-drop payload
let soundEnabled = true;
let audioCtx = null;
let collectedGems = new Set();

function playSound(type) {
  if (!soundEnabled) return;
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    const now = audioCtx.currentTime;

    if (type === "step") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.06);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (type === "turn") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(260, now);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.start(now);
      osc.stop(now + 0.06);
    } else if (type === "pickup") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.14);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.16);
    } else if (type === "win") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(554, now + 0.09);
      osc.frequency.setValueAtTime(659, now + 0.18);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.start(now);
      osc.stop(now + 0.35);
    } else if (type === "fail") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.22);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.start(now);
      osc.stop(now + 0.24);
    }
  } catch {
    // Ignore audio errors if blocked by browser policy
  }
}
let particles = [];
let shakeTime = 0;
let errorFlash = 0;
let lastFrameTime = performance.now();

const robot = {
  x: 0,
  y: 0,
  dir: 1,
  renderX: 0,
  renderY: 0,
  renderAngle: 0,
  status: "idle",
};

// Helpers
function getLevel() {
  return LEVELS[currentLevelIndex];
}

function posKey(x, y) {
  return `${x},${y}`;
}

function countBlocks(list = program) {
  let total = 0;
  for (const block of list) {
    total += 1;
    if (block.type === "repeat" && Array.isArray(block.body)) {
      total += countBlocks(block.body);
    }
  }
  return total;
}

function isWall(level, x, y) {
  return level.walls.some((w) => w.x === x && w.y === y);
}

function isHazardActive(hazard, step = stepsTaken) {
  if (!hazard.period) return true;
  return step % hazard.period === (hazard.activeOn ?? 0);
}

function getHazardAt(level, x, y) {
  if (!Array.isArray(level.hazards)) return null;
  return level.hazards.find((h) => h.x === x && h.y === y) || null;
}

function isHazard(level, x, y, step = stepsTaken) {
  const hazard = getHazardAt(level, x, y);
  return hazard ? isHazardActive(hazard, step) : false;
}

function hasUncollectedGem(level, x, y) {
  return level.gems.some((g) => g.x === x && g.y === y && !collectedGems.has(posKey(g.x, g.y)));
}

function findRepeatBlock(id) {
  return program.find((b) => b.id === id && b.type === "repeat") || null;
}

function findBlockLocation(id, list = program, parentRepeatId = null) {
  for (let i = 0; i < list.length; i++) {
    const block = list[i];
    if (block.id === id) {
      return { list, index: i, block, parentRepeatId };
    }
    if (block.type === "repeat") {
      const nested = findBlockLocation(id, block.body, block.id);
      if (nested) return nested;
    }
  }
  return null;
}

function isValidDrop(targetParentRepeatId) {
  if (!dragState || isRunning) return false;
  const level = getLevel();
  if (dragState.source === "palette" && countBlocks() >= level.maxBlocks) {
    return false;
  }
  const dragType = dragState.source === "palette" ? dragState.type : dragState.blockType;
  if (targetParentRepeatId !== null) {
    if (dragType === "repeat") return false;
    if (dragState.source === "queue" && dragState.blockId === targetParentRepeatId) {
      return false;
    }
  }
  return true;
}

function clearDropIndicators() {
  programQueueEl.classList.remove("drag-over", "drag-invalid");
  document.querySelectorAll(".repeat-body").forEach((el) => {
    el.classList.remove("drag-over", "drag-invalid");
  });
  document.querySelectorAll(".q-block").forEach((el) => {
    el.classList.remove("drop-before", "drop-after");
  });
}

function applyDrop(targetList, targetIndex, targetParentRepeatId) {
  if (!isValidDrop(targetParentRepeatId)) {
    const level = getLevel();
    if (dragState?.source === "palette" && countBlocks() >= level.maxBlocks) {
      setStatus("warn", `Block limit reached (${level.maxBlocks}). Remove a block first.`);
    } else {
      setStatus("warn", "Cannot place a Repeat block inside another Repeat block.");
    }
    return;
  }

  if (dragState.source === "palette") {
    const newBlock =
      dragState.type === "repeat"
        ? { id: nextBlockId++, type: "repeat", count: 3, body: [] }
        : { id: nextBlockId++, type: dragState.type };
    targetList.splice(targetIndex, 0, newBlock);
    if (newBlock.type === "repeat") {
      activeRepeatId = newBlock.id;
    }
  } else if (dragState.source === "queue") {
    const loc = findBlockLocation(dragState.blockId);
    if (!loc) return;
    const [moved] = loc.list.splice(loc.index, 1);
    let insertAt = targetIndex;
    if (loc.list === targetList && loc.index < targetIndex) {
      insertAt -= 1;
    }
    targetList.splice(Math.max(0, insertAt), 0, moved);
  }

  updateStats();
  renderPalette();
  renderProgram();
}

function setStatus(state, message) {
  statusBarEl.dataset.state = state;
  statusTextEl.textContent = message;
}

function shortestAngleDiff(current, target) {
  return ((target - current + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
}

// Canvas DPR sizing
function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const size = Math.max(240, Math.round(rect.width));
  if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
    canvas.width = size * dpr;
    canvas.height = size * dpr;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return size;
}

// Level & robot management
function loadLevel(index) {
  stopExecution();
  currentLevelIndex = index;
  program = [];
  activeRepeatId = null;
  activeStepId = null;
  timeRemaining = getLevel().timeLimit;
  timerActive = !startScreenEl.classList.contains("hidden");
  resetRobot(true);
  renderLevelTabs();
  renderStartLevels();
  renderPalette();
  renderProgram();
  updateLevelHeader();
  setStatus("idle", "Add coding blocks, then press Start.");
}

function resetRobot(silent = false) {
  const level = getLevel();
  robot.x = level.start.x;
  robot.y = level.start.y;
  robot.dir = level.start.dir;
  robot.renderX = level.start.x;
  robot.renderY = level.start.y;
  robot.renderAngle = DIRECTIONS[level.start.dir].angle;
  robot.status = "idle";
  stepsTaken = 0;
  collectedGems = new Set();
  particles = [];
  activeStepId = null;
  shakeTime = 0;
  errorFlash = 0;
  winOverlayEl.hidden = true;
  loseOverlayEl.hidden = true;
  updateStats();
  if (!silent) {
    setStatus("idle", "Robot restarted. Edit your blocks or press Start.");
  }
}

function stopExecution() {
  runToken += 1;
  isRunning = false;
  activeStepId = null;
  runBtn.textContent = "▶ Start";
  runBtn.classList.remove("stop-mode");
  resetBtn.disabled = false;
  clearBtn.disabled = false;
  renderPalette();
  renderProgram();
}

function updateLevelHeader() {
  const level = getLevel();
  hudLevelEl.textContent = `${level.id} · ${level.name}`;
  levelTitleEl.textContent = `Level ${level.id} — ${level.name}`;
  levelGoalEl.textContent = level.goalText;
  tutorialTipEl.textContent = level.tutorialTip || "";
  tutorialTipEl.hidden = !level.tutorialTip;
  renderTutorialPanel(level);
  optimalBadgeEl.textContent = `Optimal: ${level.optimalBlocks}`;
  gemLegendEl.hidden = level.gems.length === 0;
  updateStats();
}

function updateStats() {
  const level = getLevel();
  const used = countBlocks();
  const pct = Math.min(100, Math.round((used / level.maxBlocks) * 100));
  blockCounterEl.textContent = `${used} / ${level.maxBlocks}`;
  blockCounterEl.classList.toggle("at-limit", used >= level.maxBlocks);
  blockProgressFillEl.style.width = `${pct}%`;
  blockProgressFillEl.classList.toggle("at-limit", used >= level.maxBlocks);
  stepCounterEl.textContent = String(stepsTaken);
  gemCounterEl.textContent =
    level.gems.length > 0 ? `💎 ${collectedGems.size} / ${level.gems.length}` : "—";

  const secs = Math.max(0, Math.ceil(timeRemaining));
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  timerCounterEl.textContent = `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  timerCounterEl.classList.toggle("time-low", secs <= 10);

  const totalScore = Object.values(levelScores).reduce((sum, val) => sum + val, 0);
  scoreCounterEl.textContent = String(totalScore);
}

function showStartScreen() {
  stopExecution();
  timerActive = false;
  startScreenEl.classList.remove("hidden");
  renderStartLevels();
}

function startGame(levelIndex = currentLevelIndex) {
  startScreenEl.classList.add("hidden");
  if (levelIndex !== currentLevelIndex) {
    loadLevel(levelIndex);
  } else {
    timerActive = true;
  }
}

// UI rendering
function renderTutorialPanel(level) {
  if (level.id !== 1) {
    tutorialPanelEl.hidden = true;
    return;
  }
  tutorialPanelEl.hidden = false;
  tutorialObjectiveEl.textContent =
    "Objective: Program the robot to reach the green ★ goal tile without hitting walls or arena edges.";

  const steps = [
    "Click or drag blocks from Coding Blocks into the Program Queue.",
    "Arrange your sequence to steer around the walls.",
    "Press ▶ Start to run your program and watch the robot move.",
  ];
  tutorialStepsEl.innerHTML = "";
  steps.forEach((text) => {
    const li = document.createElement("li");
    li.textContent = text;
    tutorialStepsEl.appendChild(li);
  });

  tutorialBlocksEl.innerHTML = "";
  level.allowedBlocks.forEach((type) => {
    const def = BLOCK_DEFS[type];
    const item = document.createElement("div");
    item.className = "tutorial-block-item";
    item.innerHTML = `<strong>${def.icon} ${def.label}</strong><span>${def.desc}</span>`;
    tutorialBlocksEl.appendChild(item);
  });
}

function renderStartLevels() {
  startLevelBtnsEl.innerHTML = "";
  LEVELS.forEach((level, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "start-level-btn";
    const done = completedLevels.has(level.id) ? " ✓" : "";
    btn.innerHTML = `Level ${level.id}${done}<small>${level.name}</small>`;
    btn.addEventListener("click", () => startGame(idx));
    startLevelBtnsEl.appendChild(btn);
  });
}

function renderLevelTabs() {
  levelTabsEl.innerHTML = "";
  LEVELS.forEach((level, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "level-tab";
    if (idx === currentLevelIndex) btn.classList.add("active");
    if (completedLevels.has(level.id)) btn.classList.add("completed");
    btn.textContent = `Level ${level.id}`;
    btn.title = `Level ${level.id}: ${level.name}`;
    btn.addEventListener("click", () => {
      if (idx !== currentLevelIndex) loadLevel(idx);
    });
    levelTabsEl.appendChild(btn);
  });
}

function renderPalette() {
  const level = getLevel();
  const full = countBlocks() >= level.maxBlocks;
  const targetRepeat = activeRepeatId ? findRepeatBlock(activeRepeatId) : null;

  targetHintEl.textContent = targetRepeat
    ? `Adding inside Repeat ${targetRepeat.count}×`
    : "Appending to Main Queue";
  clearTargetBtn.hidden = !targetRepeat || isRunning;

  paletteEl.innerHTML = "";
  level.allowedBlocks.forEach((type) => {
    const def = BLOCK_DEFS[type];
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `palette-btn cat-${def.category}`;
    if (level.id === 1 && program.length === 0 && !isRunning) {
      btn.classList.add("tutorial-highlight");
    }
    btn.disabled = isRunning || full || (type === "repeat" && Boolean(targetRepeat));
    btn.title =
      type === "repeat" && targetRepeat
        ? "Exit the current Repeat block before adding another Repeat"
        : def.label;
    btn.innerHTML = `<span class="block-icon">${def.icon}</span><span>${
      type === "repeat" ? "Repeat N×" : def.label
    }</span>`;
    btn.draggable = !btn.disabled;
    btn.addEventListener("dragstart", (e) => {
      if (btn.disabled) {
        e.preventDefault();
        return;
      }
      dragState = { source: "palette", type };
      e.dataTransfer.effectAllowed = "copy";
      e.dataTransfer.setData("text/plain", type);
    });
    btn.addEventListener("dragend", () => {
      dragState = null;
      clearDropIndicators();
    });
    btn.addEventListener("click", () => addBlock(type));
    paletteEl.appendChild(btn);
  });
}

function addBlock(type) {
  if (isRunning) return;
  const level = getLevel();
  if (countBlocks() >= level.maxBlocks) {
    setStatus("warn", `Block limit reached (${level.maxBlocks}). Remove a block or use Repeat.`);
    return;
  }

  const targetRepeat = activeRepeatId ? findRepeatBlock(activeRepeatId) : null;
  if (type === "repeat") {
    if (targetRepeat) return;
    const block = { id: nextBlockId++, type: "repeat", count: 3, body: [] };
    program.push(block);
    activeRepeatId = block.id;
    setStatus("idle", "Added Repeat block. Click a block to nest inside it.");
  } else {
    const block = { id: nextBlockId++, type };
    if (targetRepeat) {
      targetRepeat.body.push(block);
    } else {
      program.push(block);
    }
  }

  updateStats();
  renderPalette();
  renderProgram();
}

function removeBlock(id, parentList = program) {
  if (isRunning) return;
  const idx = parentList.findIndex((b) => b.id === id);
  if (idx !== -1) {
    const [removed] = parentList.splice(idx, 1);
    if (removed.id === activeRepeatId) activeRepeatId = null;
    updateStats();
    renderPalette();
    renderProgram();
    return;
  }
  for (const b of parentList) {
    if (b.type === "repeat") {
      removeBlock(id, b.body);
    }
  }
}

function moveBlock(list, idx, delta) {
  if (isRunning) return;
  const newIdx = idx + delta;
  if (newIdx < 0 || newIdx >= list.length) return;
  const temp = list[idx];
  list[idx] = list[newIdx];
  list[newIdx] = temp;
  renderProgram();
}

function createQueueItemElement(block, idx, list, isNested = false, parentRepeatId = null) {
  const def = BLOCK_DEFS[block.type];
  const card = document.createElement("div");
  card.className = `q-block cat-${def.category}`;
  card.dataset.blockId = String(block.id);
  card.draggable = !isRunning;

  card.addEventListener("dragstart", (e) => {
    if (isRunning) {
      e.preventDefault();
      return;
    }
    e.stopPropagation();
    dragState = { source: "queue", blockId: block.id, blockType: block.type };
    card.classList.add("dragging");
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(block.id));
  });

  card.addEventListener("dragend", (e) => {
    e.stopPropagation();
    card.classList.remove("dragging");
    dragState = null;
    clearDropIndicators();
  });

  card.addEventListener("dragover", (e) => {
    if (!dragState) return;
    e.preventDefault();
    e.stopPropagation();
    clearDropIndicators();
    if (!isValidDrop(parentRepeatId)) return;
    const rect = card.getBoundingClientRect();
    const isBefore = e.clientY < rect.top + rect.height / 2;
    card.classList.add(isBefore ? "drop-before" : "drop-after");
  });

  card.addEventListener("drop", (e) => {
    if (!dragState) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = card.getBoundingClientRect();
    const isBefore = e.clientY < rect.top + rect.height / 2;
    const targetIndex = isBefore ? idx : idx + 1;
    clearDropIndicators();
    applyDrop(list, targetIndex, parentRepeatId);
    dragState = null;
  });

  if (block.id === activeStepId) card.classList.add("active-step");
  if (block.type === "repeat" && block.id === activeRepeatId && !isRunning) {
    card.classList.add("target-repeat");
  }

  const row = document.createElement("div");
  row.className = "q-row";

  const label = document.createElement("div");
  label.className = "q-label";

  const indexSpan = document.createElement("span");
  indexSpan.className = "q-index";
  indexSpan.textContent = isNested ? "·" : String(idx + 1);
  label.appendChild(indexSpan);

  const iconSpan = document.createElement("span");
  iconSpan.textContent = def.icon;
  label.appendChild(iconSpan);

  const textSpan = document.createElement("span");
  textSpan.textContent = def.label;
  label.appendChild(textSpan);

  if (block.type === "repeat") {
    const select = document.createElement("select");
    select.className = "q-count-select";
    select.disabled = isRunning;
    select.setAttribute("aria-label", "Repeat count");
    for (let n = 2; n <= 6; n++) {
      const opt = document.createElement("option");
      opt.value = String(n);
      opt.textContent = `${n}×`;
      if (n === block.count) opt.selected = true;
      select.appendChild(opt);
    }
    select.addEventListener("change", () => {
      block.count = Number(select.value);
      renderPalette();
    });
    label.appendChild(select);
  }

  const actions = document.createElement("div");
  actions.className = "q-actions";

  if (block.type === "repeat") {
    const nestBtn = document.createElement("button");
    nestBtn.type = "button";
    nestBtn.className = "icon-btn nest-btn";
    const isTarget = activeRepeatId === block.id;
    if (isTarget) nestBtn.classList.add("active");
    nestBtn.disabled = isRunning;
    nestBtn.textContent = isTarget ? "Adding…" : "+ Inside";
    nestBtn.addEventListener("click", () => {
      activeRepeatId = isTarget ? null : block.id;
      renderPalette();
      renderProgram();
    });
    actions.appendChild(nestBtn);
  }

  const upBtn = document.createElement("button");
  upBtn.type = "button";
  upBtn.className = "icon-btn";
  upBtn.textContent = "↑";
  upBtn.title = "Move up";
  upBtn.disabled = isRunning || idx === 0;
  upBtn.addEventListener("click", () => moveBlock(list, idx, -1));

  const downBtn = document.createElement("button");
  downBtn.type = "button";
  downBtn.className = "icon-btn";
  downBtn.textContent = "↓";
  downBtn.title = "Move down";
  downBtn.disabled = isRunning || idx === list.length - 1;
  downBtn.addEventListener("click", () => moveBlock(list, idx, 1));

  const delBtn = document.createElement("button");
  delBtn.type = "button";
  delBtn.className = "icon-btn remove-btn";
  delBtn.textContent = "×";
  delBtn.title = "Remove block";
  delBtn.disabled = isRunning;
  delBtn.addEventListener("click", () => removeBlock(block.id));

  actions.append(upBtn, downBtn, delBtn);
  row.append(label, actions);
  card.appendChild(row);

  if (block.type === "repeat") {
    const bodyEl = document.createElement("div");
    bodyEl.className = "repeat-body";

    bodyEl.addEventListener("dragover", (e) => {
      if (!dragState) return;
      e.preventDefault();
      e.stopPropagation();
      clearDropIndicators();
      bodyEl.classList.add(isValidDrop(block.id) ? "drag-over" : "drag-invalid");
    });

    bodyEl.addEventListener("drop", (e) => {
      if (!dragState) return;
      e.preventDefault();
      e.stopPropagation();
      clearDropIndicators();
      applyDrop(block.body, block.body.length, block.id);
      dragState = null;
    });

    if (block.body.length === 0) {
      const empty = document.createElement("div");
      empty.className = "repeat-empty";
      empty.textContent = "No blocks inside yet.";
      bodyEl.appendChild(empty);
    } else {
      block.body.forEach((child, cIdx) => {
        bodyEl.appendChild(createQueueItemElement(child, cIdx, block.body, true, block.id));
      });
    }
    card.appendChild(bodyEl);
  }

  return card;
}

function renderProgram() {
  programQueueEl.innerHTML = "";
  if (program.length === 0) {
    const empty = document.createElement("div");
    empty.className = "queue-empty";
    empty.textContent = "Your program is empty. Click blocks above to build your sequence.";
    programQueueEl.appendChild(empty);
    return;
  }

  program.forEach((block, idx) => {
    programQueueEl.appendChild(createQueueItemElement(block, idx, program, false));
  });

  if (activeStepId !== null) {
    const activeEl = programQueueEl.querySelector(`[data-block-id="${activeStepId}"]`);
    if (activeEl) activeEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
}

// Execution engine
function wait(ms, token) {
  return new Promise((resolve) => {
    setTimeout(() => resolve(token === runToken), ms);
  });
}

function spawnParticles(gridX, gridY, color, count = 16) {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const speed = 1.2 + Math.random() * 2.6;
    particles.push({
      gx: gridX,
      gy: gridY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 1,
      decay: 1.5 + Math.random() * 0.8,
      size: 2.5 + Math.random() * 3.5,
      color,
    });
  }
}

function failRun(message) {
  playSound("fail");
  robot.status = "crashed";
  shakeTime = 0.35;
  errorFlash = 0.45;
  setStatus("error", message);
  loseSummaryEl.textContent = message;
  loseOverlayEl.hidden = false;
  stopExecution();
}

function winRun() {
  playSound("win");
  const level = getLevel();
  const used = countBlocks();
  robot.status = "won";
  timerActive = false;
  completedLevels.add(level.id);

  const basePoints = 100;
  const timeBonus = Math.max(0, Math.round(timeRemaining)) * 2;
  const efficiencyBonus = used <= level.optimalBlocks ? 50 : 0;
  const earned = basePoints + timeBonus + efficiencyBonus;
  levelScores[level.id] = Math.max(levelScores[level.id] || 0, earned);
  updateStats();

  spawnParticles(level.goal.x, level.goal.y, "#34d399", 26);
  spawnParticles(level.goal.x, level.goal.y, "#38bdf8", 16);
  setStatus("won", `Level ${level.id} complete! +${earned} pts`);

  winTitleEl.textContent = used <= level.optimalBlocks ? "Optimal Solution!" : "Level Complete!";
  winSummaryEl.textContent = `Solved "${level.name}" in ${used} block${
    used === 1 ? "" : "s"
  } (optimal: ${level.optimalBlocks}). Earned ${earned} pts (+${timeBonus} time, +${efficiencyBonus} efficiency).`;

  const hasNext = currentLevelIndex < LEVELS.length - 1;
  nextLevelBtn.hidden = !hasNext;
  winOverlayEl.hidden = false;

  renderLevelTabs();
  stopExecution();
}

function checkWinCondition() {
  const level = getLevel();
  const onGoal = robot.x === level.goal.x && robot.y === level.goal.y;
  const allGems = collectedGems.size >= level.gems.length;
  return onGoal && allGems;
}

async function executeBlockList(list, token) {
  const level = getLevel();

  for (const block of list) {
    if (token !== runToken) return "stopped";

    if (block.type === "repeat") {
      if (block.body.length === 0) {
        activeStepId = block.id;
        renderProgram();
        failRun("Empty Repeat block — add at least one block inside it.");
        return "ended";
      }
      for (let i = 0; i < block.count; i++) {
        const result = await executeBlockList(block.body, token);
        if (result !== "continue") return result;
      }
      continue;
    }

    activeStepId = block.id;
    stepsTaken += 1;
    updateStats();
    renderProgram();

    if (block.type === "forward") {
      const dir = DIRECTIONS[robot.dir];
      const nx = robot.x + dir.dx;
      const ny = robot.y + dir.dy;
      if (nx < 0 || nx >= level.cols || ny < 0 || ny >= level.rows) {
        failRun("Robot went out of bounds!");
        return "ended";
      }
      if (isWall(level, nx, ny)) {
        failRun("Robot hit a wall!");
        return "ended";
      }
      if (isHazard(level, nx, ny, stepsTaken)) {
        failRun("Robot stepped on an active hazard!");
        return "ended";
      }
      robot.x = nx;
      robot.y = ny;
      playSound("step");
    } else if (block.type === "left") {
      robot.dir = (robot.dir + 3) % 4;
      playSound("turn");
    } else if (block.type === "right") {
      robot.dir = (robot.dir + 1) % 4;
      playSound("turn");
    } else if (block.type === "pickup") {
      if (hasUncollectedGem(level, robot.x, robot.y)) {
        collectedGems.add(posKey(robot.x, robot.y));
        spawnParticles(robot.x, robot.y, "#c084fc", 20);
        playSound("pickup");
        updateStats();
        setStatus("running", "Gem collected!");
      } else {
        failRun("No gem here to pick up!");
        return "ended";
      }
    }

    const ok = await wait(440, token);
    if (!ok) return "stopped";

    if (checkWinCondition()) {
      winRun();
      return "ended";
    }
  }

  return "continue";
}

async function runProgram() {
  if (isRunning) {
    stopExecution();
    resetRobot(true);
    setStatus("idle", "Run stopped. Robot returned to start.");
    return;
  }

  if (timeRemaining <= 0) {
    setStatus("warn", "Time's up! Press ↺ Restart to reset the timer.");
    return;
  }

  if (program.length === 0) {
    setStatus("warn", "Add at least one coding block before running.");
    return;
  }

  resetRobot(true);
  activeRepeatId = null;
  isRunning = true;
  robot.status = "running";
  const token = ++runToken;

  runBtn.textContent = "■ Stop";
  runBtn.classList.add("stop-mode");
  resetBtn.disabled = true;
  clearBtn.disabled = true;
  renderPalette();
  renderProgram();
  setStatus("running", "Running program...");

  const result = await executeBlockList(program, token);
  if (result === "continue" && token === runToken) {
    const level = getLevel();
    if (robot.x === level.goal.x && robot.y === level.goal.y && collectedGems.size < level.gems.length) {
      setStatus("warn", "Reached the goal, but a gem is still missing! Use Pick Up on it.");
    } else {
      setStatus("warn", "Goal not reached — edit your blocks and retry.");
    }
    stopExecution();
  }
}

// Program queue container drag-and-drop
programQueueEl.addEventListener("dragover", (e) => {
  if (!dragState) return;
  e.preventDefault();
  clearDropIndicators();
  programQueueEl.classList.add(isValidDrop(null) ? "drag-over" : "drag-invalid");
});

programQueueEl.addEventListener("dragleave", (e) => {
  if (!programQueueEl.contains(e.relatedTarget)) {
    programQueueEl.classList.remove("drag-over", "drag-invalid");
  }
});

programQueueEl.addEventListener("drop", (e) => {
  if (!dragState) return;
  e.preventDefault();
  clearDropIndicators();
  applyDrop(program, program.length, null);
  dragState = null;
});

// Event listeners
startGameBtn.addEventListener("click", () => startGame(currentLevelIndex));
homeBtn.addEventListener("click", showStartScreen);
soundBtn.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  soundBtn.textContent = soundEnabled ? "🔊 Sound" : "🔇 Muted";
});
runBtn.addEventListener("click", runProgram);

resetBtn.addEventListener("click", () => {
  if (isRunning) return;
  timeRemaining = getLevel().timeLimit;
  timerActive = true;
  resetRobot(false);
});

clearBtn.addEventListener("click", () => {
  if (isRunning) return;
  program = [];
  activeRepeatId = null;
  if (timeRemaining <= 0) {
    timeRemaining = getLevel().timeLimit;
    timerActive = true;
  }
  resetRobot(true);
  renderPalette();
  renderProgram();
  setStatus("idle", "Program cleared. Add blocks to begin.");
});

clearTargetBtn.addEventListener("click", () => {
  activeRepeatId = null;
  renderPalette();
  renderProgram();
});

toggleTutorialBtn.addEventListener("click", () => {
  tutorialPanelEl.hidden = true;
});

replayBtn.addEventListener("click", () => {
  timeRemaining = getLevel().timeLimit;
  timerActive = true;
  resetRobot(false);
});

retryBtn.addEventListener("click", () => {
  if (timeRemaining <= 0) {
    timeRemaining = getLevel().timeLimit;
  }
  timerActive = true;
  resetRobot(false);
});

nextLevelBtn.addEventListener("click", () => {
  if (currentLevelIndex < LEVELS.length - 1) {
    loadLevel(currentLevelIndex + 1);
  }
});

// Canvas drawing
function drawRoundedRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawScene(now, dt) {
  const size = resizeCanvas();
  const level = getLevel();
  const padding = 28;
  const gridPixels = size - padding * 2;
  const cell = gridPixels / Math.max(level.cols, level.rows);
  const offsetX = (size - cell * level.cols) / 2;
  const offsetY = (size - cell * level.rows) / 2;
  const t = now * 0.001;

  // Smooth robot interpolation
  const lerpRate = Math.min(1, dt * 11);
  robot.renderX += (robot.x - robot.renderX) * lerpRate;
  robot.renderY += (robot.y - robot.renderY) * lerpRate;
  robot.renderAngle += shortestAngleDiff(robot.renderAngle, DIRECTIONS[robot.dir].angle) * lerpRate;

  // Decay shake & flash
  shakeTime = Math.max(0, shakeTime - dt);
  errorFlash = Math.max(0, errorFlash - dt);

  ctx.save();
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, size, size);

  if (shakeTime > 0) {
    const mag = 7 * (shakeTime / 0.35);
    ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
  }

  // Arena outer boundary & backdrop
  const arenaX = offsetX - 8;
  const arenaY = offsetY - 8;
  const arenaW = cell * level.cols + 16;
  const arenaH = cell * level.rows + 16;
  drawRoundedRect(arenaX, arenaY, arenaW, arenaH, 14);
  ctx.fillStyle = "#162033";
  ctx.fill();
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Inner boundary inset
  drawRoundedRect(offsetX - 2, offsetY - 2, cell * level.cols + 4, cell * level.rows + 4, 10);
  ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Subtle coordinate labels
  ctx.fillStyle = "#64748b";
  ctx.font = "600 11px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let c = 0; c < level.cols; c++) {
    ctx.fillText(String(c), offsetX + (c + 0.5) * cell, offsetY - 17);
  }
  for (let r = 0; r < level.rows; r++) {
    ctx.fillText(String(r), offsetX - 17, offsetY + (r + 0.5) * cell);
  }

  // Tiles
  for (let r = 0; r < level.rows; r++) {
    for (let c = 0; c < level.cols; c++) {
      const x = offsetX + c * cell;
      const y = offsetY + r * cell;
      const gap = 3;

      drawRoundedRect(x + gap, y + gap, cell - gap * 2, cell - gap * 2, 10);
      ctx.fillStyle = (r + c) % 2 === 0 ? "#1e293b" : "#1a2436";
      ctx.fill();
      ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Start tile
      if (c === level.start.x && r === level.start.y) {
        drawRoundedRect(x + gap + 3, y + gap + 3, cell - (gap + 3) * 2, cell - (gap + 3) * 2, 8);
        ctx.fillStyle = "rgba(56, 189, 248, 0.14)";
        ctx.fill();
        ctx.strokeStyle = "rgba(56, 189, 248, 0.5)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = "rgba(125, 211, 252, 0.85)";
        ctx.font = `700 ${Math.max(9, Math.round(cell * 0.13))}px system-ui, sans-serif`;
        ctx.fillText("START", x + cell / 2, y + cell - 11);
      }

      // Goal tile
      if (c === level.goal.x && r === level.goal.y) {
        const cx = x + cell / 2;
        const cy = y + cell / 2;
        const pulse = 0.5 + 0.5 * Math.sin(t * 4);
        const allReady = collectedGems.size >= level.gems.length;

        drawRoundedRect(x + gap + 3, y + gap + 3, cell - (gap + 3) * 2, cell - (gap + 3) * 2, 8);
        ctx.fillStyle = allReady ? "rgba(52, 211, 153, 0.2)" : "rgba(148, 163, 184, 0.12)";
        ctx.fill();
        ctx.strokeStyle = allReady ? `rgba(52, 211, 153, ${0.55 + pulse * 0.4})` : "rgba(148, 163, 184, 0.35)";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Beacon ring
        ctx.beginPath();
        ctx.arc(cx, cy, cell * (0.18 + pulse * 0.09), 0, Math.PI * 2);
        ctx.strokeStyle = allReady ? `rgba(52, 211, 153, ${0.65 - pulse * 0.4})` : "rgba(148, 163, 184, 0.25)";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Goal star
        ctx.fillStyle = allReady ? "#34d399" : "#94a3b8";
        ctx.font = `700 ${Math.round(cell * 0.34)}px system-ui, sans-serif`;
        ctx.fillText("★", cx, cy + 1);
      }

      // Hazard tile (safe vs unsafe zone)
      const hazard = getHazardAt(level, c, r);
      if (hazard) {
        const hx = x + gap + 3;
        const hy = y + gap + 3;
        const hw = cell - (gap + 3) * 2;
        const active = isHazardActive(hazard, stepsTaken);

        drawRoundedRect(hx, hy, hw, hw, 8);
        if (active) {
          const pulse = 0.5 + 0.5 * Math.sin(t * 6);
          ctx.fillStyle = `rgba(248, 113, 113, ${0.18 + pulse * 0.14})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(248, 113, 113, ${0.65 + pulse * 0.3})`;
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.fillStyle = "#fca5a5";
          ctx.font = `700 ${Math.round(cell * 0.32)}px system-ui, sans-serif`;
          ctx.fillText("⚠", x + cell / 2, y + cell / 2 + 1);
        } else {
          ctx.fillStyle = "rgba(52, 211, 153, 0.08)";
          ctx.fill();
          ctx.strokeStyle = "rgba(52, 211, 153, 0.4)";
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 4]);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = "rgba(110, 231, 183, 0.75)";
          ctx.font = `700 ${Math.max(9, Math.round(cell * 0.13))}px system-ui, sans-serif`;
          ctx.fillText("SAFE", x + cell / 2, y + cell / 2 + 1);
        }
      }

      // Wall tile
      if (isWall(level, c, r)) {
        const wx = x + gap + 2;
        const wy = y + gap + 2;
        const ww = cell - (gap + 2) * 2;
        const wh = cell - (gap + 2) * 2;

        drawRoundedRect(wx, wy, ww, wh, 9);
        ctx.fillStyle = "#334155";
        ctx.fill();

        // Raised bevel face
        drawRoundedRect(wx + 4, wy + 3, ww - 8, wh - 9, 6);
        const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        grad.addColorStop(0, "#64748b");
        grad.addColorStop(1, "#475569");
        ctx.fillStyle = grad;
        ctx.fill();

        // Subtle diagonal hazard bars
        ctx.save();
        drawRoundedRect(wx + 8, wy + 7, ww - 16, wh - 17, 4);
        ctx.clip();
        ctx.strokeStyle = "rgba(15, 23, 42, 0.24)";
        ctx.lineWidth = 6;
        for (let d = -ww; d < ww * 2; d += 14) {
          ctx.beginPath();
          ctx.moveTo(wx + d, wy);
          ctx.lineTo(wx + d - wh, wy + wh);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  // Gems
  level.gems.forEach((gem) => {
    if (collectedGems.has(posKey(gem.x, gem.y))) return;
    const cx = offsetX + (gem.x + 0.5) * cell;
    const cy = offsetY + (gem.y + 0.5) * cell + Math.sin(t * 4) * 3.5;
    const r = cell * 0.22;

    // Soft glow
    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, r * 1.9);
    glow.addColorStop(0, "rgba(192, 132, 252, 0.55)");
    glow.addColorStop(1, "rgba(192, 132, 252, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.9, 0, Math.PI * 2);
    ctx.fill();

    // Diamond shape
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.85, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r * 0.85, 0);
    ctx.closePath();
    const gemGrad = ctx.createLinearGradient(-r, -r, r, r);
    gemGrad.addColorStop(0, "#e9d5ff");
    gemGrad.addColorStop(0.5, "#a855f7");
    gemGrad.addColorStop(1, "#6b21a8");
    ctx.fillStyle = gemGrad;
    ctx.fill();
    ctx.strokeStyle = "#f3e8ff";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  });

  // Robot
  const rx = offsetX + (robot.renderX + 0.5) * cell;
  const ry = offsetY + (robot.renderY + 0.5) * cell;
  const bob = Math.sin(t * 5) * (isRunning ? 1.5 : 1);
  const scale = cell * 0.34;

  ctx.save();
  ctx.translate(rx, ry + bob);

  // Drop shadow
  ctx.beginPath();
  ctx.ellipse(0, scale * 0.72, scale * 0.78, scale * 0.28, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
  ctx.fill();

  ctx.rotate(robot.renderAngle);

  // Side treads
  drawRoundedRect(-scale * 0.78, -scale * 0.88, scale * 1.48, scale * 0.32, 5);
  ctx.fillStyle = "#0f172a";
  ctx.fill();
  drawRoundedRect(-scale * 0.78, scale * 0.56, scale * 1.48, scale * 0.32, 5);
  ctx.fill();

  // Chassis
  drawRoundedRect(-scale * 0.72, -scale * 0.68, scale * 1.44, scale * 1.36, 10);
  const bodyColor =
    robot.status === "crashed"
      ? "#f87171"
      : robot.status === "won"
        ? "#34d399"
        : "#38bdf8";
  const bodyGrad = ctx.createLinearGradient(-scale, -scale, scale, scale);
  bodyGrad.addColorStop(0, "#e0f2fe");
  bodyGrad.addColorStop(0.28, bodyColor);
  bodyGrad.addColorStop(1, robot.status === "crashed" ? "#991b1b" : "#0369a1");
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.strokeStyle = "#f8fafc";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Facing nose chevron
  ctx.beginPath();
  ctx.moveTo(scale * 0.96, 0);
  ctx.lineTo(scale * 0.52, -scale * 0.32);
  ctx.lineTo(scale * 0.52, scale * 0.32);
  ctx.closePath();
  ctx.fillStyle = "#fef08a";
  ctx.fill();

  // Visor & eyes
  drawRoundedRect(-scale * 0.08, -scale * 0.42, scale * 0.52, scale * 0.84, 6);
  ctx.fillStyle = "#0f172a";
  ctx.fill();

  ctx.fillStyle = robot.status === "crashed" ? "#fca5a5" : "#7dd3fc";
  ctx.beginPath();
  ctx.arc(scale * 0.2, -scale * 0.19, scale * 0.12, 0, Math.PI * 2);
  ctx.arc(scale * 0.2, scale * 0.19, scale * 0.12, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.gx += p.vx * dt;
    p.gy += p.vy * dt;
    p.life -= p.decay * dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(offsetX + (p.gx + 0.5) * cell, offsetY + (p.gy + 0.5) * cell, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Error flash vignette
  if (errorFlash > 0) {
    ctx.fillStyle = `rgba(248, 113, 113, ${errorFlash * 0.42})`;
    ctx.fillRect(0, 0, size, size);
  }

  ctx.restore();
}

function gameLoop(now) {
  const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
  lastFrameTime = now;

  if (timerActive && robot.status !== "won") {
    const prevSec = Math.ceil(timeRemaining);
    timeRemaining = Math.max(0, timeRemaining - dt);
    const nextSec = Math.ceil(timeRemaining);
    if (nextSec !== prevSec) {
      updateStats();
    }
    if (timeRemaining <= 0) {
      timerActive = false;
      if (isRunning) stopExecution();
      const msg = "Time's up! Press Retry to try again.";
      setStatus("error", msg);
      loseSummaryEl.textContent = msg;
      loseOverlayEl.hidden = false;
    }
  }

  drawScene(now, dt);
  requestAnimationFrame(gameLoop);
}

// Boot
loadLevel(0);
requestAnimationFrame(gameLoop);
