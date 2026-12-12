// World generation and pathfinding. Pure logic, no DOM: the same module is
// swept headlessly over hundreds of seeds to prove every maze is solvable.

import { HOUSE_NAMES, ROUNDS } from './config.js';
import { makeRng, shuffle } from './random.js';

export const keyOf = (x, y) => `${x},${y}`;
export const edgeKey = (a, b) =>
  a.x < b.x || (a.x === b.x && a.y < b.y)
    ? `${a.x},${a.y}|${b.x},${b.y}`
    : `${b.x},${b.y}|${a.x},${a.y}`;

const DIRS = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

export function neighbours(cols, rows, cell) {
  const out = [];
  for (const d of DIRS) {
    const nx = cell.x + d.x;
    const ny = cell.y + d.y;
    if (nx >= 0 && ny >= 0 && nx < cols && ny < rows) out.push({ x: nx, y: ny });
  }
  return out;
}

// A move is legal through a carved passage, or through a bamboo gate whose
// phase is open right now. With `elapsed === null` every gate counts closed,
// which is the solvability guarantee: gates are shortcuts, never requirements.
export function gateIsOpen(gate, elapsed) {
  if (elapsed === null || elapsed === undefined) return false;
  return (Math.floor(elapsed / 14) + gate.parity) % 2 === 0;
}

export function canMove(world, from, to, elapsed) {
  if (Math.abs(from.x - to.x) + Math.abs(from.y - to.y) !== 1) return false;
  if (to.x < 0 || to.y < 0 || to.x >= world.cols || to.y >= world.rows) return false;
  const k = edgeKey(from, to);
  if (world.passages.has(k)) return true;
  const gate = world.gateByEdge.get(k);
  return gate !== undefined && gateIsOpen(gate, elapsed);
}

// Breadth-first route from `from` to `to` (both included), or null.
export function findRoute(world, from, to, elapsed) {
  const prev = new Map([[keyOf(from.x, from.y), null]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    if (cell.x === to.x && cell.y === to.y) {
      const route = [];
      let cur = cell;
      while (cur) {
        route.push(cur);
        cur = prev.get(keyOf(cur.x, cur.y));
      }
      return route.reverse();
    }
    for (const next of neighbours(world.cols, world.rows, cell)) {
      const k = keyOf(next.x, next.y);
      if (!prev.has(k) && canMove(world, cell, next, elapsed)) {
        prev.set(k, cell);
        queue.push(next);
      }
    }
  }
  return null;
}

export function bfsDistances(world, from) {
  const dist = new Map([[keyOf(from.x, from.y), 0]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const d = dist.get(keyOf(cell.x, cell.y));
    for (const next of neighbours(world.cols, world.rows, cell)) {
      const k = keyOf(next.x, next.y);
      if (!dist.has(k) && canMove(world, cell, next, null)) {
        dist.set(k, d + 1);
        queue.push(next);
      }
    }
  }
  return dist;
}

function carveMaze(rng, cols, rows, start) {
  // Recursive-backtracker spanning tree, iterative so big rounds stay safe.
  const passages = new Set();
  const visited = new Set([keyOf(start.x, start.y)]);
  const stack = [start];
  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = neighbours(cols, rows, cell).filter((n) => !visited.has(keyOf(n.x, n.y)));
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const next = options[Math.floor(rng() * options.length)];
    passages.add(edgeKey(cell, next));
    visited.add(keyOf(next.x, next.y));
    stack.push(next);
  }
  return passages;
}

function closedInternalEdges(cols, rows, passages) {
  const closed = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (x + 1 < cols && !passages.has(edgeKey({ x, y }, { x: x + 1, y }))) {
        closed.push([{ x, y }, { x: x + 1, y }]);
      }
      if (y + 1 < rows && !passages.has(edgeKey({ x, y }, { x, y: y + 1 }))) {
        closed.push([{ x, y }, { x, y: y + 1 }]);
      }
    }
  }
  return closed;
}

function placeHouses(rng, world, dist) {
  const { cols, rows, start, exit } = world;
  const minDist = 0.55 * (cols + rows);
  const ranked = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if ((x === start.x && y === start.y) || (x === exit.x && y === exit.y)) continue;
      const d = dist.get(keyOf(x, y));
      if (d !== undefined && d > minDist) ranked.push({ x, y, rank: d + rng() * 6 });
    }
  }
  ranked.sort((a, b) => b.rank - a.rank);
  const houses = [];
  const spacing = cols / 3;
  for (const cell of ranked) {
    if (houses.length >= 3) break;
    if (houses.every((h) => Math.abs(h.x - cell.x) + Math.abs(h.y - cell.y) >= spacing)) {
      houses.push({ x: cell.x, y: cell.y });
    }
  }
  // Fallback: spaced picks from the ranked list if the greedy pass starved.
  for (let i = 0; houses.length < 3 && i < ranked.length; i += Math.max(1, Math.floor(ranked.length / 6))) {
    const cell = ranked[i];
    if (!houses.some((h) => h.x === cell.x && h.y === cell.y)) houses.push({ x: cell.x, y: cell.y });
  }
  return houses.slice(0, 3).map((h, i) => ({ ...h, name: HOUSE_NAMES[i], delivered: false }));
}

function placeStamps(rng, world, dist, count) {
  const taken = new Set([
    keyOf(world.start.x, world.start.y),
    keyOf(world.exit.x, world.exit.y),
    ...world.houses.map((h) => keyOf(h.x, h.y)),
  ]);
  const cells = [];
  for (let y = 0; y < world.rows; y++) {
    for (let x = 0; x < world.cols; x++) {
      if (!taken.has(keyOf(x, y)) && (dist.get(keyOf(x, y)) ?? 0) > 8) cells.push({ x, y });
    }
  }
  return shuffle(rng, cells).slice(0, count).map((c) => ({ ...c, taken: false }));
}

function placeSpirits(rng, world, count) {
  const { cols, rows } = world;
  const anchorPairs = [
    [{ x: 0, y: 0 }, { x: cols - 1, y: 0 }],
    [{ x: cols - 1, y: rows - 1 }, { x: 0, y: rows - 1 }],
    [{ x: Math.floor(cols / 2), y: 0 }, { x: Math.floor(cols / 2), y: rows - 1 }],
    [{ x: 0, y: Math.floor(rows / 2) }, { x: cols - 1, y: Math.floor(rows / 2) }],
  ];
  const spirits = [];
  for (let i = 0; i < count; i++) {
    const [a, b] = anchorPairs[i % anchorPairs.length];
    const route = findRoute(world, a, b, null) ?? [a, b];
    spirits.push({
      route,
      travelled: rng() * Math.max(1, route.length - 1),
      x: route[0].x,
      y: route[0].y,
    });
  }
  return spirits;
}

// Position of a spirit after travelling `travelled` cells along its route,
// ping-ponging at both ends.
export function spiritPosition(spirit) {
  const route = spirit.route;
  const span = route.length - 1;
  if (span <= 0) return { x: route[0].x, y: route[0].y };
  const cycle = span * 2;
  let t = spirit.travelled % cycle;
  if (t < 0) t += cycle;
  if (t > span) t = cycle - t;
  const i = Math.min(span - 1, Math.floor(t));
  const f = t - i;
  return {
    x: route[i].x + (route[i + 1].x - route[i].x) * f,
    y: route[i].y + (route[i + 1].y - route[i].y) * f,
  };
}

export function generateWorld(seed, roundIndex) {
  const round = ROUNDS[roundIndex];
  const { cols, rows } = round;
  const rng = makeRng((seed * 2654435761 + (roundIndex + 1) * 40503) >>> 0);
  const start = { x: 0, y: rows - 1 };
  const exit = { x: cols - 1, y: 0 };

  const passages = carveMaze(rng, cols, rows, start);
  const closed = shuffle(rng, closedInternalEdges(cols, rows, passages));
  // Braid: open a fraction of the remaining walls to create loops.
  const braidCount = Math.round(round.braid * closed.length);
  for (let i = 0; i < braidCount; i++) passages.add(edgeKey(closed[i][0], closed[i][1]));
  // Gates come from the next closed edges in the same shuffled order, so a
  // gate is never part of the spanning tree and never a braided passage.
  const gates = [];
  const gateByEdge = new Map();
  for (let i = 0; i < round.gates && braidCount + i < closed.length; i++) {
    const [a, b] = closed[braidCount + i];
    const gate = { a, b, parity: i % 2 };
    gates.push(gate);
    gateByEdge.set(edgeKey(a, b), gate);
  }

  const world = {
    seed, roundIndex, round, cols, rows, start, exit,
    passages, gates, gateByEdge, houses: [], stamps: [], spirits: [],
  };
  const dist = bfsDistances(world, start);
  world.houses = placeHouses(rng, world, dist);
  world.stamps = placeStamps(rng, world, dist, round.stamps);
  world.spirits = placeSpirits(rng, world, round.spirits);
  for (const spirit of world.spirits) {
    const pos = spiritPosition(spirit);
    spirit.x = pos.x;
    spirit.y = pos.y;
  }
  return world;
}
