'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#7986cb', // J - indigo
  '#ffb74d', // L - orange
];

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
];

const LINE_SCORES = [0, 100, 300, 500, 800];

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const themeBtn = document.getElementById('theme-btn');

// Colores del canvas leídos de las variables CSS (cacheados al cambiar de tema)
let themeColors = { grid: '#22222e', highlight: 'rgba(255,255,255,0.12)', ghostAlpha: 0.2, edge: 'transparent' };

function readThemeColors() {
  const cs = getComputedStyle(document.documentElement);
  const get = n => cs.getPropertyValue(n).trim();
  themeColors = {
    grid: get('--grid'),
    highlight: get('--highlight'),
    ghostAlpha: parseFloat(get('--ghost-alpha')) || 0.2,
    edge: get('--block-edge'),
  };
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem('theme', theme); } catch (e) {}
  const isLight = theme === 'light';
  themeBtn.textContent = isLight ? '🌙 Tema oscuro' : '☀️ Tema claro';
  themeBtn.setAttribute('aria-label', isLight ? 'Cambiar a tema oscuro' : 'Cambiar a tema claro');
  readThemeColors();
  // repintar también en pausa o game over
  if (current && next) { draw(); drawNext(); }
  else { ctx.clearRect(0, 0, canvas.width, canvas.height); drawGrid(); } // pantalla de inicio
}

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
let combo = 0, maxCombo = 0; // combo = bloqueos consecutivos que limpian ≥1 línea

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * 7) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = Math.floor(lines / 10) + 1;
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
    updateHUD();
  }
  return cleared;
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  merge();
  const cleared = clearLines();
  combo = cleared ? combo + 1 : 0;
  maxCombo = Math.max(maxCombo, combo);
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const color = COLORS[colorIndex];
  context.globalAlpha = alpha ?? 1;
  context.fillStyle = color;
  context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = themeColors.highlight;
  context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
  context.strokeStyle = themeColors.edge;
  context.lineWidth = 1;
  context.strokeRect(x * size + 1.5, y * size + 1.5, size - 3, size - 3);
  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = themeColors.grid;
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, themeColors.ghostAlpha);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  restartBtn.textContent = 'Reiniciar';
  showGameOverRecords();
  overlay.classList.remove('hidden');
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    overlayTitle.textContent = 'PAUSA';
    overlayScore.textContent = '';
    recordsPanel.classList.add('hidden');
    overlay.classList.remove('hidden');
  }
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  draw();
  if (gameOver) return; // endGame() pudo dispararse en lockPiece → spawn
  animId = requestAnimationFrame(loop);
}

function init() {
  commitPendingRecord(); // si se reinicia sin pulsar Guardar, no perder el récord
  recordsPanel.classList.add('hidden');
  restartBtn.textContent = 'Reiniciar';
  restartBtn.blur();
  combo = 0;
  maxCombo = 0;
  board = createBoard();
  score = 0;
  lines = 0;
  level = 1;
  paused = false;
  gameOver = false;
  dropInterval = 1000;
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

// ---- Tabla de records local (localStorage) ----
const RECORDS_KEY = 'tetrisRecords';
const BESTS_KEY = 'tetrisBests';
const MAX_RECORDS = 5;
const MAX_NAME_LEN = 12;
const DEFAULT_NAME = 'Anónimo';

const recordsPanel = document.getElementById('records-panel');
const recordForm = document.getElementById('record-form');
const recordNameInput = document.getElementById('record-name');
const recordMsg = document.getElementById('record-msg');
const recordsBody = document.getElementById('records-body');
const recordsBests = document.getElementById('records-bests');
const recordsResetBtn = document.getElementById('records-reset-btn');

let pendingRecord = null; // récord de la partida actual aún sin guardar
let resetConfirmTimer = null;

const isCount = v => Number.isFinite(v) && v >= 0;

function sanitizeName(name) {
  const clean = String(name ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_NAME_LEN);
  return clean || DEFAULT_NAME;
}

function loadRecords() {
  try {
    const data = JSON.parse(localStorage.getItem(RECORDS_KEY));
    if (!Array.isArray(data)) return [];
    return data
      .filter(r => r && typeof r === 'object' && typeof r.name === 'string' &&
        isCount(r.score) && isCount(r.lines) && isCount(r.combo))
      .map(r => ({
        name: sanitizeName(r.name),
        score: r.score,
        lines: r.lines,
        combo: r.combo,
        date: typeof r.date === 'string' ? r.date : '',
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_RECORDS);
  } catch (e) {
    return [];
  }
}

function saveRecords(list) {
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify(list)); } catch (e) {}
}

function loadBests() {
  try {
    const data = JSON.parse(localStorage.getItem(BESTS_KEY));
    if (data && typeof data === 'object') {
      return { combo: isCount(data.combo) ? data.combo : 0, lines: isCount(data.lines) ? data.lines : 0 };
    }
  } catch (e) {}
  return { combo: 0, lines: 0 };
}

function saveBests(bests) {
  try { localStorage.setItem(BESTS_KEY, JSON.stringify(bests)); } catch (e) {}
}

function qualifiesForTop(s) {
  if (s <= 0) return false;
  const list = loadRecords();
  return list.length < MAX_RECORDS || s > list[list.length - 1].score;
}

// Inserta el récord y devuelve su índice (0-based) o -1 si no entra en el top
function insertRecord(record) {
  const list = loadRecords();
  let idx = list.findIndex(r => record.score > r.score);
  if (idx === -1) idx = list.length;
  if (idx >= MAX_RECORDS) return -1;
  list.splice(idx, 0, record);
  saveRecords(list.slice(0, MAX_RECORDS));
  return idx;
}

function formatDate(iso) {
  const d = new Date(iso);
  return isNaN(d) ? '' : d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

function renderRecords(highlightIdx = -1) {
  const list = loadRecords();
  recordsBody.replaceChildren();
  if (!list.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 6;
    td.className = 'records-empty';
    td.textContent = 'Sin récords todavía';
    tr.appendChild(td);
    recordsBody.appendChild(tr);
  }
  list.forEach((r, i) => {
    const tr = document.createElement('tr');
    if (i === highlightIdx) tr.className = 'records-new';
    for (const val of [i + 1, r.name, r.score.toLocaleString(), r.lines, r.combo, formatDate(r.date)]) {
      const td = document.createElement('td');
      td.textContent = val;
      tr.appendChild(td);
    }
    tr.cells[1].title = r.name;
    recordsBody.appendChild(tr);
  });
  const bests = loadBests();
  recordsBests.textContent = `Mejor combo: ${bests.combo} · Líneas máx.: ${bests.lines}`;
}

function resetRecordsConfirmState() {
  clearTimeout(resetConfirmTimer);
  resetConfirmTimer = null;
  recordsResetBtn.classList.remove('confirm');
  recordsResetBtn.textContent = 'Borrar récords';
}

function commitPendingRecord() {
  if (!pendingRecord) return -1;
  const record = { ...pendingRecord, name: sanitizeName(recordNameInput.value) };
  pendingRecord = null;
  recordForm.classList.add('hidden');
  recordNameInput.blur();
  return insertRecord(record);
}

function showGameOverRecords() {
  const bests = loadBests();
  saveBests({ combo: Math.max(bests.combo, maxCombo), lines: Math.max(bests.lines, lines) });

  resetRecordsConfirmState();
  recordMsg.textContent = '';
  pendingRecord = null;
  if (qualifiesForTop(score)) {
    pendingRecord = { name: DEFAULT_NAME, score, lines, combo: maxCombo, date: new Date().toISOString() };
    recordNameInput.value = '';
    recordForm.classList.remove('hidden');
  } else {
    recordForm.classList.add('hidden');
  }
  renderRecords();
  recordsPanel.classList.remove('hidden');
  if (pendingRecord) recordNameInput.focus();
}

function showStartScreen() {
  board = createBoard();
  gameOver = true; // nada corre detrás de la pantalla de inicio
  paused = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();
  overlayTitle.textContent = 'TETRIS';
  overlayScore.textContent = '';
  recordMsg.textContent = '';
  recordForm.classList.add('hidden');
  renderRecords();
  recordsPanel.classList.remove('hidden');
  restartBtn.textContent = 'Jugar';
  overlay.classList.remove('hidden');
}

recordForm.addEventListener('submit', e => {
  e.preventDefault();
  const idx = commitPendingRecord();
  recordMsg.textContent = idx >= 0 ? `¡Nuevo récord! Posición #${idx + 1}` : '';
  renderRecords(idx);
});

recordsResetBtn.addEventListener('click', () => {
  if (!resetConfirmTimer) {
    recordsResetBtn.classList.add('confirm');
    recordsResetBtn.textContent = '¿Seguro? Pulsa otra vez';
    resetConfirmTimer = setTimeout(resetRecordsConfirmState, 3000);
    return;
  }
  resetRecordsConfirmState();
  try {
    localStorage.removeItem(RECORDS_KEY);
    localStorage.removeItem(BESTS_KEY);
  } catch (e) {}
  recordMsg.textContent = '';
  renderRecords();
  recordsResetBtn.blur();
});

document.addEventListener('keydown', e => {
  if (e.target instanceof HTMLInputElement) return; // escribiendo el nombre del récord
  if (e.code === 'KeyP') { togglePause(); return; }
  if (paused || gameOver) return;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', init);

themeBtn.addEventListener('click', () => {
  applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
  themeBtn.blur();
});

applyTheme(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
showStartScreen();
