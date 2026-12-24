// Lantern Vale — deterministic screenshot staging (?shot=<name>&seed=7).
// Each shot puts the real game into a named moment — same code, same world,
// fixed clock — so screenshots are honest renders of play, never mockups.
//   vale   dusk on the terraces, six towers lit, quest + minimap + trail
//   map    the big valley map: route, landmarks, fog ring, labels
//   night  eleven towers lit, fog banks, talking with the bridge keeper
//   home   results at the gate after a full crossing

import { TOWERS, NPCS, VILLAGE } from './config.js';

function lightFirst(state, n) {
  state.lit = TOWERS.map((_, i) => i < n);
  state.litCount = n;
  state.lastLit = n - 1;
}

export function applyShot(state, world, name) {
  state.mode = 'play';
  if (name === 'vale') {
    lightFirst(state, 6);
    state.time = 168;
    state.firefliesGot = 9;
    state.oil = 0.78;
    // Standing on the terrace path looking north over the bamboo valley:
    // lit towers behind, the ford tower's ember ahead, sun low.
    state.player.x = 1128; state.player.y = 1088;
    state.player.face = 1;
    state.cam.x = 1060; state.cam.y = 745;
    state.toast = { text: 'Six towers lit — six to go', until: 1e9 };
  } else if (name === 'map') {
    lightFirst(state, 5);
    state.time = 205;
    state.firefliesGot = 11;
    state.oil = 0.66;
    state.player.x = 1085; state.player.y = 1010;
    state.cam.x = 1085; state.cam.y = 900;
    state.mode = 'map';
  } else if (name === 'night') {
    lightFirst(state, 11);
    state.time = 356;
    state.firefliesGot = 23;
    state.oil = 0.58;
    const keeper = NPCS[1];
    state.player.x = keeper.x - 64; state.player.y = keeper.y + 118;
    state.player.face = 1;
    state.cam.x = keeper.x + 40; state.cam.y = keeper.y - 30;
    state.talk = { npc: keeper };
  } else if (name === 'home') {
    lightFirst(state, 12);
    state.time = 318;
    state.firefliesGot = 27;
    state.oil = 0.84;
    state.player.x = VILLAGE.x; state.player.y = VILLAGE.y + 66;
    state.player.face = 1;
    state.cam.x = VILLAGE.x; state.cam.y = VILLAGE.y - 95;
    state.result = { seconds: 318, fireflies: 27, rank: 'S' };
    state.best = { seconds: 318, fireflies: 27, rank: 'S' };
    state.mode = 'done';
  } else if (name === 'title') {
    state.mode = 'title';
  }
  // A few fireflies already gathered, so the world matches the HUD count.
  world.fireflies.forEach((f, i) => { f.taken = i < state.firefliesGot; });
}
