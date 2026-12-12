// Screenshot staging: `?shot=start|play|delivery|end&seed=12` freezes the
// game in a deterministic, story-telling state. Each shot is a real render
// of the game's own code; normal play never depends on this module.

import { SPIRIT_SPEED } from './config.js';
import { findRoute, keyOf, spiritPosition } from './world.js';

function placePlayer(state, cell) {
  state.player.x = cell.x;
  state.player.y = cell.y;
  state.player.cell = { x: cell.x, y: cell.y };
  state.player.target = null;
}

function trailExplored(state, route, upto, api) {
  state.explored.clear();
  for (let i = 0; i <= upto && i < route.length; i++) api.markExplored(route[i]);
}

function advanceSpirits(state, seconds) {
  for (const spirit of state.world.spirits) {
    spirit.travelled += SPIRIT_SPEED * seconds;
    const pos = spiritPosition(spirit);
    spirit.x = pos.x;
    spirit.y = pos.y;
  }
}

export function stageShot(state, kind, api) {
  const { world } = state;
  const firstHouse = world.houses[0];
  const route = findRoute(world, world.start, firstHouse, null) ?? [world.start];
  state.path = [];
  state.invulnerable = 0;
  state.flash = 0;

  if (kind === 'start') {
    state.mode = 'title';
    state.elapsed = 23.4; // bell card reads 5 seconds
    state.timeLeft = world.round.seconds;
    state.score = 0;
    state.steps = 0;
    placePlayer(state, world.start);
    trailExplored(state, route, Math.min(13, route.length - 1), api);
    state.message = 'Lentera menyala. Tiga rumah menunggu suratnya.';
    advanceSpirits(state, 6);
  } else if (kind === 'play') {
    const upto = Math.max(1, Math.floor((route.length - 1) * 0.62));
    state.mode = 'playing';
    state.elapsed = 54;
    state.timeLeft = 96; // 1:36
    state.score = 210;
    state.steps = upto;
    placePlayer(state, route[upto]);
    trailExplored(state, route, upto, api);
    world.stamps.slice(0, 2).forEach((s) => { s.taken = true; });
    state.stampsTaken = 2;
    state.path = route.slice(upto + 1);
    state.message = 'Cahaya lentera membuka gang berikutnya…';
    advanceSpirits(state, 21);
  } else if (kind === 'delivery') {
    state.mode = 'playing';
    state.elapsed = 71;
    state.timeLeft = 84;
    state.score = 760;
    state.steps = route.length - 1;
    placePlayer(state, firstHouse);
    trailExplored(state, route, route.length - 1, api);
    firstHouse.delivered = true;
    state.delivered = 1;
    world.stamps.slice(0, 2).forEach((s) => { s.taken = true; });
    state.stampsTaken = 2;
    state.message = `Surat sampai di ${firstHouse.name}. Lampunya berubah hijau.`;
    advanceSpirits(state, 30);
  } else if (kind === 'end') {
    state.mode = 'won';
    state.elapsed = 132;
    state.timeLeft = 47;
    state.score = 2380;
    state.steps = 118;
    placePlayer(state, world.exit);
    state.explored.clear();
    for (let y = 0; y < world.rows; y++) {
      for (let x = 0; x < world.cols; x++) state.explored.add(keyOf(x, y));
    }
    world.houses.forEach((h) => { h.delivered = true; });
    state.delivered = world.houses.length;
    world.stamps.slice(0, 4).forEach((s) => { s.taken = true; });
    state.stampsTaken = 4;
    state.message = 'Sampan berangkat. Kampung tenggelam di belakangmu.';
    advanceSpirits(state, 44);
  }
  return state;
}
