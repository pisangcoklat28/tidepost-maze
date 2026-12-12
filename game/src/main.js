// Tidepost — Pos Terakhir Kampung Tenggelam.
// You are the last night courier of a flooded kampung: deliver three letters
// to the stilt houses whose lamps still burn, then reach the sampan before
// the tide timer closes the bamboo alleys. Keyboard and mouse, no network.

import {
  DELIVERY_SCORE, EXPLORED_RADIUS, GATE_PERIOD, INVULNERABLE_SECONDS,
  PLAYER_SPEED, SPIRIT_PENALTY_SECONDS, SPIRIT_SPEED, STAMP_SCORE,
  STAMP_SECONDS, STEP_SCORE, VIEW, WIN_BONUS_PER_SECOND,
} from './config.js';
import { sfx, unlockAudio } from './audio.js';
import { bindInput } from './input.js';
import { boardGeometry, render } from './render.js';
import { stageShot } from './shots.js';
import { canMove, findRoute, generateWorld, keyOf, spiritPosition } from './world.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const initialSeed = Number.isFinite(seedParam) && seedParam > 0
  ? seedParam
  : 1000 + Math.floor(Math.random() * 999000);
const shotKind = params.get('shot');

const state = {
  seed: initialSeed,
  roundIndex: 0,
  world: null,
  mode: 'title',
  elapsed: 0,
  timeLeft: 0,
  score: 0,
  steps: 0,
  delivered: 0,
  stampsTaken: 0,
  explored: new Set(),
  player: { x: 0, y: 0, cell: { x: 0, y: 0 }, target: null },
  path: [],
  queuedDir: null,
  invulnerable: 0,
  flash: 0,
  message: 'Lentera menyala. Tiga rumah menunggu suratnya.',
  lastBell: 0,
  statusTimer: 0,
};

function markExplored(cell) {
  const { cols, rows } = state.world;
  for (let dy = -EXPLORED_RADIUS; dy <= EXPLORED_RADIUS; dy++) {
    for (let dx = -EXPLORED_RADIUS; dx <= EXPLORED_RADIUS; dx++) {
      const x = cell.x + dx;
      const y = cell.y + dy;
      if (x >= 0 && y >= 0 && x < cols && y < rows) state.explored.add(keyOf(x, y));
    }
  }
}

function newRound(roundIndex, keepScore) {
  state.roundIndex = roundIndex;
  state.world = generateWorld(state.seed, roundIndex);
  state.elapsed = 0;
  state.lastBell = 0;
  state.timeLeft = state.world.round.seconds;
  state.steps = 0;
  state.delivered = 0;
  state.stampsTaken = 0;
  if (!keepScore) state.score = 0;
  state.explored.clear();
  state.path = [];
  state.queuedDir = null;
  state.invulnerable = 0;
  state.flash = 0;
  state.player.x = state.world.start.x;
  state.player.y = state.world.start.y;
  state.player.cell = { ...state.world.start };
  state.player.target = null;
  markExplored(state.world.start);
  state.message = `Ronde ${roundIndex + 1}: ${state.world.round.name}. Antar 3 surat!`;
}

function startRun() {
  newRound(0, false);
  state.mode = 'playing';
}

function confirm() {
  unlockAudio();
  if (state.mode === 'title') {
    state.mode = 'playing';
    state.message = 'Jalan! Ikuti lampu rumah yang masih menyala.';
  } else if (state.mode === 'won') {
    if (state.roundIndex < 2) {
      newRound(state.roundIndex + 1, true);
      state.mode = 'playing';
    } else {
      state.seed += 1;
      startRun();
    }
  } else if (state.mode === 'lost') {
    state.seed += 1;
    startRun();
  }
}

function tryStep(dir) {
  const from = state.player.cell;
  const to = { x: from.x + dir.x, y: from.y + dir.y };
  if (canMove(state.world, from, to, state.elapsed)) {
    state.player.target = to;
    return true;
  }
  state.message = 'Gang tertutup bambu. Cari jalan lain.';
  sfx.blocked();
  return false;
}

function onDirection(dir) {
  unlockAudio();
  if (state.mode !== 'playing') return;
  state.path = []; // keyboard input cancels any click route
  state.queuedDir = dir;
  if (!state.player.target) tryStep(dir);
}

function onClick(px, py) {
  unlockAudio();
  if (state.mode !== 'playing') {
    confirm();
    return;
  }
  const geo = boardGeometry(state.world);
  const cell = {
    x: Math.floor((px - geo.x) / geo.cell),
    y: Math.floor((py - geo.y) / geo.cell),
  };
  if (cell.x < 0 || cell.y < 0 || cell.x >= state.world.cols || cell.y >= state.world.rows) return;
  const from = state.player.target ?? state.player.cell;
  const route = findRoute(state.world, from, cell, state.elapsed);
  if (!route || route.length < 2) {
    state.message = 'Tidak ada rute ke sana saat gerbang begini.';
    return;
  }
  state.queuedDir = null;
  state.path = route.slice(1);
  state.message = `Rute ${state.path.length} langkah digambar di air.`;
  if (!state.player.target) advanceAlongPath();
}

function advanceAlongPath() {
  if (state.path.length === 0) return;
  const next = state.path[0];
  if (canMove(state.world, state.player.cell, next, state.elapsed)) {
    state.player.target = next;
    state.path = state.path.slice(1);
  } else {
    state.path = [];
    state.message = 'Gerbang bambu menutup rute. Klik lagi untuk rute baru.';
  }
}

function arrive(cell) {
  state.player.cell = { ...cell };
  state.player.x = cell.x;
  state.player.y = cell.y;
  state.player.target = null;
  state.steps += 1;
  state.score += STEP_SCORE;
  markExplored(cell);
  sfx.step();

  const stamp = state.world.stamps.find((s) => !s.taken && s.x === cell.x && s.y === cell.y);
  if (stamp) {
    stamp.taken = true;
    state.stampsTaken += 1;
    state.score += STAMP_SCORE;
    state.timeLeft += STAMP_SECONDS;
    state.message = `Perangko basah! +${STAMP_SCORE} skor, +${STAMP_SECONDS} detik pasang.`;
    sfx.stamp();
  }
  const house = state.world.houses.find((h) => !h.delivered && h.x === cell.x && h.y === cell.y);
  if (house) {
    house.delivered = true;
    state.delivered += 1;
    state.score += DELIVERY_SCORE;
    state.message = state.delivered >= 3
      ? `Surat terakhir sampai di ${house.name}. Sampan menyala — lari!`
      : `Surat sampai di ${house.name}. ${3 - state.delivered} lagi.`;
    sfx.deliver();
  }
  if (cell.x === state.world.exit.x && cell.y === state.world.exit.y && state.delivered >= 3) {
    state.mode = 'won';
    const bonus = Math.floor(state.timeLeft) * WIN_BONUS_PER_SECOND;
    state.score += bonus;
    state.message = `Naik sampan! Bonus sisa pasang +${bonus}.`;
    sfx.win();
    return;
  }
  // Honour a queued direction for smooth cornering, else follow the route.
  if (state.queuedDir) {
    const dir = state.queuedDir;
    state.queuedDir = null;
    if (tryStep(dir)) return;
  }
  advanceAlongPath();
}

function update(dt) {
  if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 1.4);
  if (state.mode !== 'playing') return;

  state.elapsed += dt;
  state.timeLeft -= dt;
  if (state.invulnerable > 0) state.invulnerable -= dt;

  const bell = Math.floor(state.elapsed / GATE_PERIOD);
  if (bell !== state.lastBell) {
    state.lastBell = bell;
    sfx.bell();
    state.message = '🔔 Lonceng pasang! Gerbang bambu bergeser.';
    // Re-route the remaining click path against the new gate phase.
    if (state.path.length > 0) {
      const goal = state.path[state.path.length - 1];
      const from = state.player.target ?? state.player.cell;
      const route = findRoute(state.world, from, goal, state.elapsed);
      state.path = route ? route.slice(1) : [];
      if (!route) state.message = '🔔 Lonceng! Rute lama tertutup gerbang.';
    }
  }

  if (state.timeLeft <= 0) {
    state.timeLeft = 0;
    state.mode = 'lost';
    state.message = 'Pasang menelan gang terakhir…';
    sfx.lose();
    return;
  }

  // Smooth cell-to-cell travel.
  const target = state.player.target;
  if (target) {
    const dx = target.x - state.player.x;
    const dy = target.y - state.player.y;
    const dist = Math.hypot(dx, dy);
    const step = PLAYER_SPEED * dt;
    if (step >= dist) {
      arrive(target);
    } else {
      state.player.x += (dx / dist) * step;
      state.player.y += (dy / dist) * step;
    }
  }

  // Water spirits patrol their flooded lanes.
  for (const spirit of state.world.spirits) {
    spirit.travelled += SPIRIT_SPEED * dt;
    const pos = spiritPosition(spirit);
    spirit.x = pos.x;
    spirit.y = pos.y;
    const near = Math.hypot(spirit.x - state.player.x, spirit.y - state.player.y) < 0.45;
    if (near && state.invulnerable <= 0 && state.mode === 'playing') {
      state.invulnerable = INVULNERABLE_SECONDS;
      state.flash = 0.35;
      state.timeLeft -= SPIRIT_PENALTY_SECONDS;
      state.message = `Roh air menyentuhmu! Pasang mencuri ${SPIRIT_PENALTY_SECONDS} detik.`;
      sfx.hurt();
      if (state.timeLeft <= 0) {
        state.timeLeft = 0;
        state.mode = 'lost';
        sfx.lose();
      }
    }
  }

  state.statusTimer -= dt;
  if (state.statusTimer <= 0) {
    state.statusTimer = 1;
    statusEl.textContent =
      `${state.mode}. Surat ${state.delivered} dari 3. Pasang ${Math.ceil(state.timeLeft)} detik. ${state.message}`;
  }
}

bindInput(canvas, VIEW, {
  onDirection,
  onConfirm: confirm,
  onPause() {
    if (state.mode === 'playing') state.mode = 'paused';
    else if (state.mode === 'paused') state.mode = 'playing';
  },
  onRestart() {
    if (state.mode === 'playing' || state.mode === 'paused' || state.mode === 'lost') {
      newRound(state.roundIndex, false);
      state.mode = 'playing';
    }
  },
  onMap() {
    state.message = `Peta terisi ${state.explored.size} dari ${state.world.cols * state.world.rows} petak.`;
  },
  onClick,
});

newRound(0, false);
state.mode = 'title';
if (shotKind) stageShot(state, shotKind, { markExplored });

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shotKind) update(dt);
  render(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Headless verification hook: state snapshot plus deterministic stepping.
window.__tidepost = {
  snapshot() {
    return {
      mode: state.mode,
      seed: state.seed,
      round: state.roundIndex + 1,
      steps: state.steps,
      score: state.score,
      delivered: state.delivered,
      stampsTaken: state.stampsTaken,
      explored: state.explored.size,
      cells: state.world.cols * state.world.rows,
      timeLeft: Math.round(state.timeLeft * 10) / 10,
      playerCell: { ...state.player.cell },
      pathLength: state.path.length,
      message: state.message,
    };
  },
  start: confirm,
  update,
  clickCell(x, y) {
    const geo = boardGeometry(state.world);
    onClick(geo.x + (x + 0.5) * geo.cell, geo.y + (y + 0.5) * geo.cell);
  },
  solve() {
    const route = findRoute(state.world, state.world.start, state.world.exit, null);
    return route ? route.length - 1 : null;
  },
  worldInfo() {
    return {
      cols: state.world.cols,
      rows: state.world.rows,
      houses: state.world.houses.map((h) => ({ x: h.x, y: h.y, name: h.name })),
      gates: state.world.gates.length,
      spirits: state.world.spirits.map((s) => s.route.length),
    };
  },
};
