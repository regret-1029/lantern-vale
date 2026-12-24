// Lantern Vale — seeded world generation and run state.
// Everything decorative (pines, bamboo, rocks, houses, fireflies, grass
// tufts) is placed once from a fixed seed, so the valley a player learns is
// the valley in the screenshots. The static ground is pre-rendered to an
// offscreen canvas in render.js from the shapes described here.

import {
  WORLD_W, WORLD_H, TOWERS, NPCS, VILLAGE, RIVER_Y, BRIDGE_X,
  FIREFLY_COUNT, NIGHT_SECONDS, mulberry32, clamp, dist,
} from './config.js';

// The walking route: a dirt path from the village gate that visits the
// towers in order and climbs to the summit. Drawn on the ground and, dotted,
// on the big map — the route the quest asks you to choose and follow.
export function routePoints() {
  const pts = [{ x: VILLAGE.x, y: VILLAGE.y }];
  for (const t of TOWERS) pts.push({ x: t.x, y: t.y + 46 });
  return pts;
}

// River centre line: a lazy S-curve across the valley at RIVER_Y.
export function riverYAt(x) {
  return RIVER_Y + Math.sin(x / 420) * 46 + Math.sin(x / 173 + 1.7) * 18;
}
export function inRiver(x, y) {
  if (Math.abs(x - BRIDGE_X) < 52) return false;      // the stone bridge
  return Math.abs(y - riverYAt(x)) < 34;
}

// Terrace bands on the west slope: concentric arcs that catch the sunset.
export const TERRACES = [];
for (let i = 0; i < 7; i++) {
  TERRACES.push({ cx: 430, cy: 1180, r: 130 + i * 62, a0: -2.5, a1: -0.35 });
}
for (let i = 0; i < 5; i++) {
  TERRACES.push({ cx: 1980, cy: 1290, r: 110 + i * 58, a0: -2.75, a1: -0.6 });
}

function scatter(rng, count, accept) {
  const out = [];
  let guard = count * 40;
  while (out.length < count && guard-- > 0) {
    const x = 60 + rng() * (WORLD_W - 120);
    const y = 120 + rng() * (WORLD_H - 200);
    if (accept(x, y)) out.push({ x, y, s: 0.75 + rng() * 0.6, seed: rng() * 1000 });
  }
  return out;
}

function clearOfLandmarks(x, y, pad) {
  if (dist(x, y, VILLAGE.x, VILLAGE.y) < pad + 90) return false;
  for (const t of TOWERS) if (dist(x, y, t.x, t.y) < pad) return false;
  for (const n of NPCS) if (dist(x, y, n.x, n.y) < pad * 0.7) return false;
  return true;
}

export function buildWorld(seed = 20261224) {
  const rng = mulberry32(seed);

  // Pines thicken toward the northern ridge; bamboo groves hug the river
  // and the middle valley; both keep clear of paths' landmarks and water.
  const pines = scatter(rng, 210, (x, y) =>
    !inRiver(x, y) && clearOfLandmarks(x, y, 64) &&
    rng() < clamp(1.25 - y / WORLD_H, 0.18, 1));
  const bamboo = scatter(rng, 130, (x, y) =>
    !inRiver(x, y) && clearOfLandmarks(x, y, 58) &&
    (Math.abs(y - riverYAt(x)) < 190 || (x > 880 && x < 1330 && y > 780 && y < 1150)));
  const rocks = scatter(rng, 90, (x, y) => clearOfLandmarks(x, y, 44));
  const tufts = scatter(rng, 520, (x, y) => !inRiver(x, y));
  const flowers = scatter(rng, 130, (x, y) => !inRiver(x, y) && y > 700);

  // Stilt houses: a village cluster by the gate, a few farmsteads beyond.
  const houses = [
    { x: 1010, y: 1408, w: 118, flip: 1 }, { x: 1402, y: 1418, w: 128, flip: -1 },
    { x: 920, y: 1310, w: 96, flip: 1 }, { x: 1500, y: 1322, w: 104, flip: -1 },
    { x: 1108, y: 1522, w: 92, flip: -1 }, { x: 1330, y: 1530, w: 98, flip: 1 },
    { x: 640, y: 1160, w: 88, flip: 1 }, { x: 1830, y: 1130, w: 94, flip: -1 },
    { x: 2058, y: 762, w: 86, flip: 1 },   // the abandoned tea house
    { x: 560, y: 860, w: 84, flip: -1 }, { x: 1690, y: 640, w: 90, flip: 1 },
  ].map((h) => ({ ...h, seed: rng() * 1000 }));

  // Fireflies drift along the route so collecting them teaches the way.
  const route = routePoints();
  const fireflies = [];
  for (let i = 0; i < FIREFLY_COUNT; i++) {
    const seg = Math.floor(rng() * (route.length - 1));
    const t = rng();
    const x = route[seg].x + (route[seg + 1].x - route[seg].x) * t + (rng() - 0.5) * 300;
    const y = route[seg].y + (route[seg + 1].y - route[seg].y) * t + (rng() - 0.5) * 240;
    fireflies.push({
      x: clamp(x, 70, WORLD_W - 70), y: clamp(y, 150, WORLD_H - 90),
      phase: rng() * Math.PI * 2, taken: false,
    });
  }

  return { pines, bamboo, rocks, tufts, flowers, houses, fireflies, route };
}

// Fresh run state. `phase` 0..1 is dusk -> night, driven by towers lit and
// by the clock; the fog ring closes in from the valley rim as it rises.
export function newRun(world) {
  return {
    mode: 'title',            // title | play | pause | map | talk | done
    time: 0,                  // seconds since the run started
    player: {
      x: VILLAGE.x, y: VILLAGE.y - 30, vx: 0, vy: 0,
      face: 1, walkPhase: 0, moving: false, sprinting: false,
    },
    cam: { x: VILLAGE.x, y: VILLAGE.y - 160 },
    lit: TOWERS.map(() => false),
    litCount: 0,
    oil: 1,                   // lantern oil 0..1, spent sprinting, fed by fireflies
    firefliesGot: 0,
    lastLit: -1,              // respawn anchor tower index
    talk: null,               // { npc, until }
    toast: null,              // { text, until }
    wind: 0,                  // gust strength 0..1, purely a mood system
    windTimer: 14,
    sparks: [],
    best: loadBest(),
    result: null,
    fogWarned: false,
  };
}

export function nightPhase(state) {
  const byTowers = state.litCount / TOWERS.length;
  const byClock = clamp(state.time / NIGHT_SECONDS, 0, 1);
  return clamp(Math.max(byTowers * 0.92, byClock), 0, 1);
}

// Radius of clear air around the valley centre; outside it the night fog
// slows your feet and dims the lantern.
export function fogRadius(state) {
  return 1750 - nightPhase(state) * 1180;
}
export function inFog(state, x, y) {
  return dist(x, y, WORLD_W / 2, WORLD_H / 2) > fogRadius(state);
}

export function nearestUnlit(state) {
  let best = -1, bd = Infinity;
  TOWERS.forEach((t, i) => {
    if (state.lit[i]) return;
    const d = dist(state.player.x, state.player.y, t.x, t.y);
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}

const BEST_KEY = 'lantern-vale-best';
export function loadBest() {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}
export function saveBest(result) {
  try {
    const prev = loadBest();
    if (!prev || result.seconds < prev.seconds) {
      localStorage.setItem(BEST_KEY, JSON.stringify(result));
      return result;
    }
    return prev;
  } catch { return result; }
}

export function rankFor(seconds, fireflies) {
  const score = seconds - fireflies * 4;
  if (score <= 300) return 'S';
  if (score <= 390) return 'A';
  if (score <= 500) return 'B';
  return 'C';
}
