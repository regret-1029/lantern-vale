// Lantern Vale — world constants, palette and the fixed geography of the vale.
// The world is one continuous 2400x1600 valley crossed entirely on foot:
// village gate in the south, terraces and bamboo in the middle, a river with
// one stone bridge, and the summit lookout under the northern ridge.

export const VIEW_W = 1280;
export const VIEW_H = 800;
export const WORLD_W = 2400;
export const WORLD_H = 1600;

// Low-saturation dusk palette (film-like, no neon).
export const PAL = {
  skyTop: '#2b3a55', skyMid: '#7a5a63', skyLow: '#c97b4a', skyGlow: '#e8b06a',
  farRidge: '#55657d', nearRidge: '#3d4a63',
  pine: '#2e4038', bamboo: '#47624e', bambooLight: '#5d7d5f',
  meadow: '#5a6b4a', meadowDark: '#47573c', earth: '#6d5b43', path: '#a8895f',
  terraceWater: '#d9a05b', terraceBank: '#54683f',
  river: '#4a6b7d', riverLight: '#8fb0b8',
  roof: '#4a3a36', roofTile: '#5d4a42', wall: '#cbb59a',
  cream: '#f2ead9', ink: '#1c2433',
  lampCore: '#ffd98a', lampHalo: '#ff9d4d',
  fog: 'rgba(196,205,220,',
};

// The twelve stone lantern towers, ordered near -> far -> high so a first
// run teaches the valley in a natural route. `name` is shown on the map.
export const TOWERS = [
  { x: 1180, y: 1330, name: 'Gate Tower' },
  { x: 760,  y: 1260, name: 'Old Well Tower' },
  { x: 1620, y: 1240, name: 'East Field Tower' },
  { x: 520,  y: 1030, name: 'Terrace Tower' },
  { x: 1900, y: 1020, name: 'Tea Garden Tower' },
  { x: 1050, y: 980,  name: 'Bamboo Tower' },
  { x: 1420, y: 880,  name: 'Ford Tower' },
  { x: 380,  y: 760,  name: 'West Slope Tower' },
  { x: 2050, y: 700,  name: 'Abandoned Tea House' },
  { x: 820,  y: 620,  name: 'Bridge Tower' },
  { x: 1560, y: 520,  name: 'Pine Ridge Tower' },
  { x: 1200, y: 300,  name: 'Summit Tower' },
];

// Three villagers, one line each, each pointing at the next stretch of route.
export const NPCS = [
  { x: 1265, y: 1415, name: 'Grandma Luo', coat: '#7d4a4a', hat: '#c9b083',
    line: 'Twelve towers, child. Light them all, then come home to the gate.' },
  { x: 905, y: 700, name: 'Old Bridge Keeper', coat: '#4a5d6b', hat: '#8a7a5a',
    line: 'Cross my bridge before dark — the fog swallows the ford first.' },
  { x: 1760, y: 940, name: 'Tea Picker A-Qing', coat: '#5d7d5f', hat: '#d9c9a3',
    line: 'Follow the fireflies uphill. The tea house tower hides in the pines.' },
];

export const VILLAGE = { x: 1200, y: 1450 };   // gate / start / finish
export const SUMMIT = { x: 1200, y: 300 };
export const RIVER_Y = 660;                    // river band centre line
export const BRIDGE_X = 880;                   // the one dry crossing

export const PLAYER_SPEED = 196;               // px per second on foot
export const SPRINT_MULT = 1.55;
export const LIGHT_RADIUS = 86;                // how close E must be pressed
export const NIGHT_SECONDS = 420;              // fog fully closes after this
export const FIREFLY_COUNT = 46;

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }

// Deterministic RNG so the valley is identical on every load (and in shots).
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Colour helpers for the dusk -> night grade.
export function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function mixHex(a, b, t) {
  const A = hexRgb(a), B = hexRgb(b);
  const c = A.map((v, i) => Math.round(lerp(v, B[i], clamp(t, 0, 1))));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
