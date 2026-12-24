// Lantern Vale — all drawing. Native Canvas 2D, zero assets: the valley is
// painted from shapes each frame over a pre-rendered ground, under a dusk
// sky whose sun sets as towers are lit. A horizon band of layered ridges
// parallaxes at the top of the screen so every view keeps its mountains.

import {
  VIEW_W, VIEW_H, WORLD_W, WORLD_H, PAL, TOWERS, NPCS, VILLAGE,
  BRIDGE_X, clamp, lerp, mixHex, mulberry32, dist,
} from './config.js';
import { riverYAt, TERRACES, nightPhase, fogRadius, nearestUnlit } from './world.js';
import { touch } from './input.js';

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = '"Segoe UI", system-ui, sans-serif';

// ---------------------------------------------------------------- ground
export function makeGround(world) {
  const c = document.createElement('canvas');
  c.width = WORLD_W; c.height = WORLD_H;
  const g = c.getContext('2d');
  const rng = mulberry32(777);

  const base = g.createLinearGradient(0, 0, 0, WORLD_H);
  base.addColorStop(0, '#3c4c40');
  base.addColorStop(0.45, PAL.meadow);
  base.addColorStop(1, '#6b7050');
  g.fillStyle = base;
  g.fillRect(0, 0, WORLD_W, WORLD_H);

  // Soft zone tints: bamboo shade mid-valley, warm fields in the east.
  const tint = (x, y, r, color) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  tint(1100, 950, 520, 'rgba(46,64,56,0.35)');
  tint(1900, 1150, 560, 'rgba(201,123,74,0.16)');
  tint(1200, 1450, 480, 'rgba(232,176,106,0.14)');
  tint(1200, 300, 460, 'rgba(61,74,99,0.30)');

  // East field patches.
  for (let i = 0; i < 9; i++) {
    g.save();
    g.translate(1560 + rng() * 700, 1080 + rng() * 380);
    g.rotate((rng() - 0.5) * 0.35);
    g.fillStyle = i % 2 ? 'rgba(150,138,84,0.35)' : 'rgba(110,124,74,0.4)';
    g.fillRect(-90, -34, 180, 68);
    g.strokeStyle = 'rgba(70,84,52,0.5)';
    for (let r = -28; r < 34; r += 11) {
      g.beginPath(); g.moveTo(-90, r); g.lineTo(90, r); g.stroke();
    }
    g.restore();
  }

  // Terraces: bank arcs holding still water that mirrors the sunset.
  for (const t of TERRACES) {
    g.beginPath(); g.arc(t.cx, t.cy, t.r, t.a0, t.a1);
    g.strokeStyle = PAL.terraceBank; g.lineWidth = 30; g.stroke();
    g.beginPath(); g.arc(t.cx, t.cy, t.r, t.a0 + 0.04, t.a1 - 0.04);
    g.strokeStyle = PAL.terraceWater; g.lineWidth = 19; g.stroke();
    g.beginPath(); g.arc(t.cx, t.cy, t.r - 5, t.a0 + 0.1, t.a1 - 0.1);
    g.strokeStyle = 'rgba(242,234,217,0.35)'; g.lineWidth = 3; g.stroke();
  }

  // The walking route: worn dirt from the gate, tower to tower, to the top.
  const route = world.route;
  const strokeRoute = (width, style) => {
    g.beginPath();
    g.moveTo(route[0].x, route[0].y);
    for (let i = 1; i < route.length - 1; i++) {
      const mx = (route[i].x + route[i + 1].x) / 2;
      const my = (route[i].y + route[i + 1].y) / 2;
      g.quadraticCurveTo(route[i].x, route[i].y, mx, my);
    }
    g.lineTo(route[route.length - 1].x, route[route.length - 1].y);
    g.strokeStyle = style; g.lineWidth = width;
    g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke();
  };
  strokeRoute(30, 'rgba(109,91,67,0.55)');
  strokeRoute(19, PAL.path);
  strokeRoute(7, 'rgba(216,190,143,0.65)');

  // River: banks, water, light riffles; then the stone bridge over it.
  const riverPath = (dy) => {
    g.beginPath();
    for (let x = -40; x <= WORLD_W + 40; x += 40) {
      const y = riverYAt(x) + dy;
      if (x === -40) g.moveTo(x, y); else g.lineTo(x, y);
    }
  };
  riverPath(0); g.strokeStyle = '#7a6a4e'; g.lineWidth = 92; g.stroke();
  riverPath(0); g.strokeStyle = PAL.river; g.lineWidth = 72; g.stroke();
  riverPath(-14); g.strokeStyle = 'rgba(143,176,184,0.5)'; g.lineWidth = 16; g.stroke();
  riverPath(16); g.strokeStyle = 'rgba(232,176,106,0.28)'; g.lineWidth = 9; g.stroke();

  const by = riverYAt(BRIDGE_X);
  g.fillStyle = '#8d8578';
  g.fillRect(BRIDGE_X - 46, by - 74, 92, 148);
  g.fillStyle = '#a39a89';
  for (let i = 0; i < 8; i++) g.fillRect(BRIDGE_X - 42, by - 70 + i * 18, 84, 13);
  g.fillStyle = '#6e665a';
  g.fillRect(BRIDGE_X - 50, by - 78, 9, 156);
  g.fillRect(BRIDGE_X + 41, by - 78, 9, 156);

  // Village plaza and summit clearing.
  g.fillStyle = 'rgba(168,137,95,0.75)';
  g.beginPath(); g.ellipse(VILLAGE.x, VILLAGE.y + 6, 250, 104, 0, 0, 7); g.fill();
  g.fillStyle = 'rgba(141,133,120,0.55)';
  g.beginPath(); g.ellipse(1200, 322, 190, 86, 0, 0, 7); g.fill();

  // Grass tufts, flowers, speckle — texture at walking scale.
  g.strokeStyle = 'rgba(52,72,48,0.8)'; g.lineWidth = 2;
  for (const t of world.tufts) {
    g.beginPath();
    g.moveTo(t.x, t.y); g.lineTo(t.x - 4, t.y - 9 * t.s);
    g.moveTo(t.x, t.y); g.lineTo(t.x + 1, t.y - 12 * t.s);
    g.moveTo(t.x, t.y); g.lineTo(t.x + 5, t.y - 8 * t.s);
    g.stroke();
  }
  for (const f of world.flowers) {
    g.fillStyle = f.seed % 3 < 1 ? '#d9c9a3' : f.seed % 3 < 2 ? '#c98a7a' : '#e8e3d3';
    g.beginPath(); g.arc(f.x, f.y, 3, 0, 7); g.fill();
  }
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.07)' : 'rgba(255,244,214,0.05)';
    g.fillRect(rng() * WORLD_W, rng() * WORLD_H, 3, 3);
  }
  return c;
}

// ---------------------------------------------------------------- helpers
function glow(ctx, x, y, r, inner, outer) {
  const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, inner);
  gr.addColorStop(1, outer);
  ctx.fillStyle = gr;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
}

function ridge(ctx, baseY, amp, seed, color, parallaxX) {
  const rng = mulberry32(seed);
  const peaks = [];
  for (let x = -160; x <= VIEW_W + 160; x += 130) {
    peaks.push({ x, y: baseY - amp * (0.35 + rng() * 0.85) });
  }
  ctx.beginPath();
  ctx.moveTo(-160, baseY + 4);
  for (let i = 0; i < peaks.length - 1; i++) {
    const p = peaks[i], q = peaks[i + 1];
    ctx.lineTo(p.x - parallaxX, p.y);
    ctx.quadraticCurveTo((p.x + q.x) / 2 - parallaxX, Math.max(p.y, q.y) + amp * 0.28,
      q.x - parallaxX, q.y);
  }
  ctx.lineTo(VIEW_W + 160, baseY + 4);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

const STARS = (() => {
  const rng = mulberry32(4242);
  return Array.from({ length: 150 }, () => ({
    x: rng() * VIEW_W, y: rng() * 300, r: 0.7 + rng() * 1.5, tw: rng() * 7,
  }));
})();

// ---------------------------------------------------------------- entities
function drawPine(ctx, x, y, s, phase) {
  ctx.fillStyle = 'rgba(20,26,20,0.35)';
  ctx.beginPath(); ctx.ellipse(x + 8 * s, y + 3, 26 * s, 8 * s, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#4a3a2e';
  ctx.fillRect(x - 3 * s, y - 26 * s, 6 * s, 26 * s);
  const layers = [[34, 0], [27, 30], [19, 58]];
  for (const [w, dy] of layers) {
    ctx.beginPath();
    ctx.moveTo(x - w * s, y - (18 + dy) * s);
    ctx.lineTo(x, y - (66 + dy) * s);
    ctx.lineTo(x + w * s, y - (18 + dy) * s);
    ctx.closePath();
    ctx.fillStyle = mixHex(PAL.pine, '#1d2c33', phase * 0.7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,176,106,0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y - (66 + dy) * s);
    ctx.lineTo(x + w * s, y - (18 + dy) * s);
    ctx.stroke();
  }
}

function drawBamboo(ctx, x, y, s, wind, t) {
  ctx.fillStyle = 'rgba(20,26,20,0.3)';
  ctx.beginPath(); ctx.ellipse(x + 6, y + 3, 22 * s, 7 * s, 0, 0, 7); ctx.fill();
  const rng = mulberry32(Math.floor(x * 7 + y));
  for (let i = 0; i < 6; i++) {
    const bx = x + (rng() - 0.5) * 34 * s;
    const h = (74 + rng() * 46) * s;
    const sway = Math.sin(t * 1.3 + bx * 0.05) * (2 + wind * 9);
    ctx.strokeStyle = i % 2 ? PAL.bamboo : PAL.bambooLight;
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.moveTo(bx, y);
    ctx.quadraticCurveTo(bx + sway * 0.4, y - h * 0.6, bx + sway, y - h);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(93,125,95,0.9)';
    ctx.lineWidth = 2;
    for (let j = 0; j < 4; j++) {
      const ly = y - h * (0.55 + j * 0.13);
      const lx = bx + sway * (0.55 + j * 0.13);
      ctx.beginPath();
      ctx.moveTo(lx, ly); ctx.lineTo(lx - 15 * s, ly - 7 * s);
      ctx.moveTo(lx, ly); ctx.lineTo(lx + 15 * s, ly - 9 * s);
      ctx.stroke();
    }
  }
}

function drawHouse(ctx, h, x, y, phase) {
  const w = h.w, wallH = w * 0.52;
  ctx.fillStyle = 'rgba(20,26,20,0.35)';
  ctx.beginPath(); ctx.ellipse(x + 10, y + 6, w * 0.58, 13, 0, 0, 7); ctx.fill();
  // stilts
  ctx.strokeStyle = '#4a3a2e'; ctx.lineWidth = 5;
  for (const dx of [-0.38, -0.13, 0.13, 0.38]) {
    ctx.beginPath(); ctx.moveTo(x + dx * w, y - 16); ctx.lineTo(x + dx * w, y + 4); ctx.stroke();
  }
  // walls
  ctx.fillStyle = mixHex(PAL.wall, '#8a7a68', phase * 0.6);
  ctx.fillRect(x - w / 2, y - 16 - wallH, w, wallH);
  ctx.strokeStyle = 'rgba(74,58,46,0.65)'; ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(x - w / 2 + (w / 4) * i, y - 16 - wallH);
    ctx.lineTo(x - w / 2 + (w / 4) * i, y - 16);
    ctx.stroke();
  }
  // lit windows as night falls
  const winGlow = 0.25 + phase * 0.75;
  ctx.fillStyle = `rgba(255,205,120,${winGlow})`;
  ctx.fillRect(x - w * 0.32, y - 16 - wallH * 0.68, w * 0.17, wallH * 0.4);
  ctx.fillRect(x + w * 0.14, y - 16 - wallH * 0.68, w * 0.17, wallH * 0.4);
  // door
  ctx.fillStyle = '#4a3a2e';
  ctx.fillRect(x - w * 0.07, y - 16 - wallH * 0.62, w * 0.14, wallH * 0.62);
  // tiled roof with upturned eaves
  const roofY = y - 16 - wallH;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.66, roofY + 4);
  ctx.quadraticCurveTo(x - w * 0.3, roofY - w * 0.34, x, roofY - w * 0.4);
  ctx.quadraticCurveTo(x + w * 0.3, roofY - w * 0.34, x + w * 0.66, roofY + 4);
  ctx.quadraticCurveTo(x, roofY - w * 0.1, x - w * 0.66, roofY + 4);
  ctx.closePath();
  ctx.fillStyle = mixHex(PAL.roofTile, '#33292b', phase * 0.6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(232,176,106,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.66, roofY + 4);
  ctx.quadraticCurveTo(x, roofY - w * 0.1, x + w * 0.66, roofY + 4);
  ctx.stroke();
}

function drawTower(ctx, tower, x, y, lit, phase, t, near) {
  if (lit) glow(ctx, x, y - 92, 150 + Math.sin(t * 2.4 + x) * 8,
    'rgba(255,190,100,0.5)', 'rgba(255,157,77,0)');
  ctx.fillStyle = 'rgba(20,26,20,0.4)';
  ctx.beginPath(); ctx.ellipse(x + 8, y + 4, 34, 10, 0, 0, 7); ctx.fill();
  // stone base and pillar
  ctx.fillStyle = mixHex('#8d8578', '#5d5a55', phase * 0.6);
  ctx.beginPath();
  ctx.moveTo(x - 30, y); ctx.lineTo(x - 20, y - 26); ctx.lineTo(x + 20, y - 26);
  ctx.lineTo(x + 30, y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = mixHex('#7d7669', '#4e4c4a', phase * 0.6);
  ctx.fillRect(x - 9, y - 78, 18, 54);
  ctx.fillRect(x - 17, y - 84, 34, 8);
  // lantern chamber
  const flicker = lit ? 0.92 + Math.sin(t * 9 + x * 0.1) * 0.08 : 1;
  ctx.fillStyle = lit
    ? `rgba(255,${Math.round(205 * flicker)},120,1)`
    : mixHex('#5d5648', '#3a3f47', phase * 0.6);
  ctx.fillRect(x - 15, y - 112, 30, 28);
  ctx.strokeStyle = '#3c342c'; ctx.lineWidth = 3;
  ctx.strokeRect(x - 15, y - 112, 30, 28);
  ctx.beginPath();
  ctx.moveTo(x, y - 112); ctx.lineTo(x, y - 84);
  ctx.moveTo(x - 15, y - 98); ctx.lineTo(x + 15, y - 98);
  ctx.lineWidth = 2; ctx.stroke();
  if (!lit) {  // a sleeping ember, so unlit towers still read at dusk
    glow(ctx, x, y - 98, 26, 'rgba(255,170,90,0.35)', 'rgba(255,157,77,0)');
  }
  // cap roof + finial
  ctx.beginPath();
  ctx.moveTo(x - 27, y - 112);
  ctx.quadraticCurveTo(x, y - 140, x + 27, y - 112);
  ctx.quadraticCurveTo(x, y - 122, x - 27, y - 112);
  ctx.closePath();
  ctx.fillStyle = mixHex(PAL.roof, '#2c2426', phase * 0.6);
  ctx.fill();
  ctx.fillStyle = lit ? PAL.lampCore : '#6e665a';
  ctx.beginPath(); ctx.arc(x, y - 136, 4.5, 0, 7); ctx.fill();
  if (near) {
    ctx.font = `600 15px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(20,26,38,0.55)';
    const w = ctx.measureText(tower.name).width + 18;
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - 176, w, 24, 7); ctx.fill();
    ctx.fillStyle = PAL.cream;
    ctx.fillText(tower.name, x, y - 159);
  }
}

function drawFigure(ctx, x, y, opts) {
  const { coat, hat, face, bob, scale = 1, lantern = 0, t = 0 } = opts;
  ctx.fillStyle = 'rgba(20,26,20,0.4)';
  ctx.beginPath(); ctx.ellipse(x + 4 * scale, y + 3, 17 * scale, 6 * scale, 0, 0, 7); ctx.fill();
  const by = y - bob;
  // cloak
  ctx.beginPath();
  ctx.moveTo(x - 15 * scale, by);
  ctx.quadraticCurveTo(x - 13 * scale, by - 38 * scale, x, by - 44 * scale);
  ctx.quadraticCurveTo(x + 13 * scale, by - 38 * scale, x + 15 * scale, by);
  ctx.quadraticCurveTo(x, by + 5 * scale, x - 15 * scale, by);
  ctx.closePath();
  ctx.fillStyle = coat; ctx.fill();
  ctx.strokeStyle = 'rgba(232,176,106,0.4)'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + face * 13 * scale, by - 4 * scale);
  ctx.quadraticCurveTo(x + face * 12 * scale, by - 36 * scale, x + face * 2 * scale, by - 43 * scale);
  ctx.stroke();
  // head + straw hat
  ctx.fillStyle = '#d9a37e';
  ctx.beginPath(); ctx.arc(x, by - 50 * scale, 9.5 * scale, 0, 7); ctx.fill();
  ctx.fillStyle = hat;
  ctx.beginPath(); ctx.ellipse(x, by - 56 * scale, 19 * scale, 6 * scale, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x, by - 60 * scale, 10 * scale, 6 * scale, 0, Math.PI, 7); ctx.fill();
  if (lantern > 0) {
    const swing = Math.sin(t * 3.1) * 5 * scale;
    const lx = x + face * 24 * scale + swing;
    const ly = by - 30 * scale + Math.abs(Math.cos(t * 3.1)) * 3;
    glow(ctx, lx, ly, 66 * scale * lantern, 'rgba(255,205,120,0.55)', 'rgba(255,157,77,0)');
    ctx.strokeStyle = '#3c342c'; ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x + face * 10 * scale, by - 36 * scale);
    ctx.lineTo(lx, ly - 13 * scale);
    ctx.stroke();
    ctx.fillStyle = PAL.lampCore;
    ctx.beginPath(); ctx.roundRect(lx - 7 * scale, ly - 11 * scale, 14 * scale, 20 * scale, 5 * scale); ctx.fill();
    ctx.strokeStyle = '#7d4a2e'; ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(lx - 7 * scale, ly - 3 * scale); ctx.lineTo(lx + 7 * scale, ly - 3 * scale);
    ctx.moveTo(lx - 7 * scale, ly + 4 * scale); ctx.lineTo(lx + 7 * scale, ly + 4 * scale);
    ctx.stroke();
  }
}

function drawGate(ctx, x, y, allLit, phase, t) {
  if (allLit) glow(ctx, x, y - 120, 210, 'rgba(255,200,110,0.55)', 'rgba(255,157,77,0)');
  ctx.fillStyle = mixHex('#5d4632', '#3a2e26', phase * 0.6);
  ctx.fillRect(x - 86, y - 132, 15, 132);
  ctx.fillRect(x + 71, y - 132, 15, 132);
  ctx.fillRect(x - 112, y - 152, 224, 17);
  ctx.fillRect(x - 92, y - 118, 184, 11);
  ctx.beginPath();
  ctx.moveTo(x - 124, y - 152);
  ctx.quadraticCurveTo(x, y - 186, x + 124, y - 152);
  ctx.quadraticCurveTo(x, y - 164, x - 124, y - 152);
  ctx.closePath();
  ctx.fillStyle = mixHex(PAL.roofTile, '#33292b', phase * 0.6);
  ctx.fill();
  // the great gate lantern
  const ly = y - 96;
  if (allLit) glow(ctx, x, ly, 90, 'rgba(255,214,140,0.7)', 'rgba(255,157,77,0)');
  ctx.strokeStyle = '#3c342c'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x, y - 118); ctx.lineTo(x, ly - 24); ctx.stroke();
  ctx.fillStyle = allLit ? PAL.lampCore : '#8a6a4a';
  ctx.beginPath(); ctx.ellipse(x, ly, 24, 28, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#7d4a2e'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.font = `700 26px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = allLit ? '#7d4a2e' : 'rgba(60,44,32,0.8)';
  ctx.fillText('灯', x, ly + 10);
}

// ---------------------------------------------------------------- sky
function drawSky(ctx, state, phase, t) {
  const cam = state.cam;
  const horizonY = clamp(330 - (cam.y - 400) * 0.34, 26, 344);
  const grad = ctx.createLinearGradient(0, 0, 0, horizonY + 60);
  grad.addColorStop(0, mixHex(PAL.skyTop, '#101827', phase));
  grad.addColorStop(0.55, mixHex(PAL.skyMid, '#26314a', phase * 0.85));
  grad.addColorStop(0.88, mixHex(PAL.skyLow, '#5a3f4a', phase * 0.8));
  grad.addColorStop(1, mixHex(PAL.skyGlow, '#7d5248', phase * 0.75));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, horizonY + 2);

  if (phase > 0.3) {
    for (const s of STARS) {
      const a = (phase - 0.3) / 0.7 * (0.45 + 0.55 * Math.abs(Math.sin(t * 0.8 + s.tw)));
      ctx.fillStyle = `rgba(242,234,217,${a.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(s.x, s.y * (horizonY / 330), s.r, 0, 7); ctx.fill();
    }
  }
  // setting sun, then the moon taking its watch
  const sunX = 900 - (cam.x - 1200) * 0.14;
  const sunY = horizonY - 128 + phase * 168;
  if (sunY < horizonY + 40) {
    glow(ctx, sunX, sunY, 230, 'rgba(255,190,110,0.55)', 'rgba(201,123,74,0)');
    ctx.fillStyle = mixHex('#f4c47e', '#c97b4a', phase);
    ctx.beginPath(); ctx.arc(sunX, sunY, 44, 0, 7); ctx.fill();
  }
  if (phase > 0.45) {
    const mx = 300 - (cam.x - 1200) * 0.08;
    const my = 74 + (1 - phase) * 60;
    glow(ctx, mx, my, 90, 'rgba(220,228,242,0.35)', 'rgba(220,228,242,0)');
    ctx.fillStyle = '#e6ebf2';
    ctx.beginPath(); ctx.arc(mx, my, 24, 0, 7); ctx.fill();
    ctx.fillStyle = mixHex(PAL.skyTop, '#101827', phase);
    ctx.beginPath(); ctx.arc(mx + 11, my - 5, 20, 0, 7); ctx.fill();
  }
  ridge(ctx, horizonY + 2, 118, 11, mixHex(PAL.farRidge, '#232f47', phase), (cam.x - 1200) * 0.05);
  ridge(ctx, horizonY + 2, 74, 29, mixHex(PAL.nearRidge, '#1a2436', phase), (cam.x - 1200) * 0.11);
  return horizonY;
}

// ---------------------------------------------------------------- HUD
function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(24,32,48,${alpha})`;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(242,234,217,0.22)'; ctx.lineWidth = 1.5; ctx.stroke();
}

export function fmtTime(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function objective(state) {
  if (state.litCount >= TOWERS.length) return 'All twelve lit — come home to the village gate';
  const n = nearestUnlit(state);
  return `Nearest dark tower: ${TOWERS[n].name} · ${Math.round(dist(state.player.x, state.player.y, TOWERS[n].x, TOWERS[n].y) / 10)} paces`;
}

function drawMinimap(ctx, state, world, x, y, w, labels) {
  const h = w * WORLD_H / WORLD_W;
  const sx = (wx) => x + wx / WORLD_W * w;
  const sy = (wy) => y + wy / WORLD_H * h;
  panel(ctx, x - 8, y - 8, w + 16, h + 16, labels ? 0.88 : 0.6);
  const bg = ctx.createLinearGradient(0, y, 0, y + h);
  bg.addColorStop(0, '#33453c'); bg.addColorStop(1, '#55613f');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.clip();
  // terraces + river + route
  ctx.strokeStyle = 'rgba(217,160,91,0.75)';
  for (const t of TERRACES) {
    ctx.beginPath();
    ctx.arc(sx(t.cx), sy(t.cy), t.r / WORLD_W * w, t.a0, t.a1);
    ctx.lineWidth = labels ? 5 : 3; ctx.stroke();
  }
  ctx.beginPath();
  for (let wx = 0; wx <= WORLD_W; wx += 60) {
    const px = sx(wx), py = sy(riverYAt(wx));
    if (wx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.strokeStyle = '#7fa6b5'; ctx.lineWidth = labels ? 9 : 5; ctx.stroke();
  ctx.beginPath();
  world.route.forEach((p, i) => i ? ctx.lineTo(sx(p.x), sy(p.y)) : ctx.moveTo(sx(p.x), sy(p.y)));
  ctx.strokeStyle = 'rgba(255,217,138,0.95)';
  ctx.lineWidth = labels ? 3.5 : 2.5;
  ctx.setLineDash([7, 6]); ctx.stroke(); ctx.setLineDash([]);
  // fog ring
  ctx.beginPath();
  ctx.arc(sx(WORLD_W / 2), sy(WORLD_H / 2), fogRadius(state) / WORLD_W * w, 0, 7);
  ctx.strokeStyle = 'rgba(210,220,238,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  // village + towers + player
  ctx.fillStyle = state.litCount >= 12 ? PAL.lampCore : '#d9c9a3';
  ctx.beginPath(); ctx.arc(sx(VILLAGE.x), sy(VILLAGE.y), labels ? 8 : 5, 0, 7); ctx.fill();
  TOWERS.forEach((t, i) => {
    const px = sx(t.x), py = sy(t.y);
    if (state.lit[i]) glow(ctx, px, py, labels ? 22 : 13, 'rgba(255,200,110,0.8)', 'rgba(255,157,77,0)');
    ctx.fillStyle = state.lit[i] ? PAL.lampCore : 'rgba(200,205,215,0.75)';
    ctx.beginPath(); ctx.arc(px, py, labels ? 6 : 4, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(24,32,48,0.8)'; ctx.lineWidth = 1.5; ctx.stroke();
    if (labels) {
      ctx.font = `600 14px ${SANS}`; ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(20,26,38,0.6)';
      const label = t.name;
      ctx.fillRect(px + 9, py - 10, ctx.measureText(label).width + 8, 19);
      ctx.fillStyle = PAL.cream;
      ctx.fillText(label, px + 13, py + 4);
    }
  });
  const px = sx(state.player.x), py = sy(state.player.y);
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(px, py, labels ? 7 : 5, 0, 7); ctx.fill();
  ctx.strokeStyle = '#7d4a2e'; ctx.lineWidth = 2.5; ctx.stroke();
  if (labels) {
    ctx.font = `italic 600 17px ${SERIF}`; ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(242,234,217,0.92)';
    const marks = [
      ['Summit Lookout', 1200, 215], ['Stone Bridge', BRIDGE_X, 590],
      ['Bamboo Grove', 1100, 900], ['Terraces', 430, 900],
      ['Tea Gardens', 1950, 1150], ['Village Gate', VILLAGE.x, 1560],
    ];
    for (const [name, wx, wy] of marks) ctx.fillText(name, sx(wx) - 40, sy(wy));
  }
  return h;
}

function drawHUD(ctx, state, world, t) {
  // quest panel
  panel(ctx, 22, 20, 430, 108);
  ctx.textAlign = 'left';
  ctx.font = `700 24px ${SERIF}`;
  ctx.fillStyle = PAL.cream;
  ctx.fillText(`Light the twelve towers  ${state.litCount} / 12`, 42, 54);
  ctx.font = `15px ${SANS}`;
  ctx.fillStyle = 'rgba(242,234,217,0.85)';
  ctx.fillText(objective(state), 42, 80);
  // oil + fireflies + clock
  ctx.fillText('Lantern oil', 42, 108);
  ctx.fillStyle = 'rgba(242,234,217,0.2)';
  ctx.beginPath(); ctx.roundRect(128, 97, 130, 11, 5); ctx.fill();
  ctx.fillStyle = state.oil > 0.25 ? '#ffb45e' : '#e07a4a';
  ctx.beginPath(); ctx.roundRect(128, 97, 130 * clamp(state.oil, 0, 1), 11, 5); ctx.fill();
  ctx.fillStyle = 'rgba(242,234,217,0.9)';
  ctx.fillText(`✦ ${state.firefliesGot} fireflies`, 278, 108);
  ctx.fillText(`☾ ${fmtTime(state.time)}`, 386, 108);

  drawMinimap(ctx, state, world, VIEW_W - 262, 28, 226, false);
  ctx.font = `13px ${SANS}`; ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(242,234,217,0.75)';
  ctx.fillText('M — valley map', VIEW_W - 36, 28 + 226 * WORLD_H / WORLD_W + 34);

  // interaction prompt
  if (state.prompt) {
    ctx.font = `600 19px ${SANS}`; ctx.textAlign = 'center';
    const w = ctx.measureText(state.prompt).width + 44;
    panel(ctx, VIEW_W / 2 - w / 2, VIEW_H - 86, w, 42, 0.72);
    ctx.fillStyle = PAL.lampCore;
    ctx.fillText(state.prompt, VIEW_W / 2, VIEW_H - 58);
  }
  if (state.toast && t < state.toast.until) {
    const a = clamp((state.toast.until - t) / 0.6, 0, 1);
    ctx.font = `italic 600 26px ${SERIF}`; ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(255,217,138,${a})`;
    ctx.fillText(state.toast.text, VIEW_W / 2, 92);
  }
  if (state.talk) {
    panel(ctx, 240, VIEW_H - 168, 800, 92, 0.8);
    ctx.textAlign = 'left';
    ctx.font = `700 19px ${SERIF}`; ctx.fillStyle = PAL.lampCore;
    ctx.fillText(state.talk.npc.name, 272, VIEW_H - 132);
    ctx.font = `italic 20px ${SERIF}`; ctx.fillStyle = PAL.cream;
    ctx.fillText(`“${state.talk.npc.line}”`, 272, VIEW_H - 100);
  }
  if (touch.used) {
    if (touch.active) {
      ctx.strokeStyle = 'rgba(242,234,217,0.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(touch.ox, touch.oy, 56, 0, 7); ctx.stroke();
      ctx.fillStyle = 'rgba(255,217,138,0.8)';
      ctx.beginPath(); ctx.arc(touch.ox + touch.dx, touch.oy + touch.dy, 24, 0, 7); ctx.fill();
    }
    ctx.font = `700 17px ${SANS}`; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(24,32,48,0.55)';
    ctx.beginPath(); ctx.arc(1166, 682, 52, 0, 7); ctx.fill();
    ctx.fillStyle = PAL.lampCore;
    ctx.fillText('LIGHT', 1166, 688);
  }
}

// ---------------------------------------------------------------- screens
function drawTitle(ctx, state, t) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, PAL.skyTop);
  grad.addColorStop(0.42, PAL.skyMid);
  grad.addColorStop(0.68, PAL.skyLow);
  grad.addColorStop(1, '#3c4c40');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const fakeCam = { cam: { x: 1200 + Math.sin(t * 0.05) * 60, y: 400 } };
  ridge(ctx, 560, 210, 11, PAL.farRidge, (fakeCam.cam.x - 1200) * 0.4);
  // low sun sinking between the two ridges
  glow(ctx, 940, 452, 300, 'rgba(255,190,110,0.65)', 'rgba(201,123,74,0)');
  ctx.fillStyle = '#f4c47e';
  ctx.beginPath(); ctx.arc(940, 452, 54, 0, 7); ctx.fill();
  ridge(ctx, 620, 150, 29, PAL.nearRidge, (fakeCam.cam.x - 1200) * 0.8);
  // terrace arcs sweeping the foreground, water catching the last light
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.arc(180, 1060, 330 + i * 62, -2.3, -0.62);
    ctx.strokeStyle = i % 2 ? 'rgba(71,87,60,0.9)' : 'rgba(201,150,88,0.75)';
    ctx.lineWidth = 17; ctx.stroke();
  }
  // pine silhouettes on the near ridge
  for (const [x, y, s] of [[90, 648, 1.15], [210, 632, 0.9], [1085, 640, 1.05], [1205, 656, 0.85], [700, 626, 0.8]]) {
    drawPine(ctx, x, y, s, 0.45);
  }
  ctx.fillStyle = '#2e4038';
  ctx.beginPath();
  ctx.moveTo(0, 800); ctx.quadraticCurveTo(420, 640, 820, 712);
  ctx.quadraticCurveTo(1080, 752, 1280, 700);
  ctx.lineTo(1280, 800); ctx.closePath(); ctx.fill();
  // stilt-house silhouettes with lit windows
  const houses = [[150, 700, 120], [300, 726, 96], [1010, 716, 118], [1150, 742, 92]];
  for (const [x, y, w] of houses) {
    drawHouse(ctx, { w }, x, y, 0.55);
  }
  // two towers already glowing on the ridge
  drawTower(ctx, TOWERS[11], 560, 596, true, 0.4, t, false);
  drawTower(ctx, TOWERS[10], 760, 640, true, 0.4, t, false);
  drawTower(ctx, TOWERS[5], 420, 668, false, 0.4, t, false);
  // the lantern child, foreground
  drawFigure(ctx, 640, 782, {
    coat: '#3d4a63', hat: '#c9b083', face: 1, bob: Math.sin(t * 2) * 2,
    scale: 2.1, lantern: 1.15, t,
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(20,26,38,0.35)';
  ctx.font = `700 92px ${SERIF}`;
  ctx.fillText('LANTERN VALE', VIEW_W / 2 + 3, 163);
  ctx.fillStyle = PAL.cream;
  ctx.fillText('LANTERN VALE', VIEW_W / 2, 160);
  ctx.font = `italic 25px ${SERIF}`;
  ctx.fillStyle = 'rgba(242,234,217,0.92)';
  ctx.fillText('Light the twelve towers before the night fog closes — then come home.', VIEW_W / 2, 206);
  ctx.font = `600 19px ${SANS}`;
  ctx.fillStyle = 'rgba(242,234,217,0.88)';
  ctx.fillText('WASD / arrows walk · Shift sprint · E light & talk · M valley map · P pause', VIEW_W / 2, 246);
  const pulse = 0.65 + Math.sin(t * 2.6) * 0.35;
  ctx.font = `700 26px ${SANS}`;
  ctx.fillStyle = `rgba(255,217,138,${pulse})`;
  ctx.fillText('Press Enter or tap to begin', VIEW_W / 2, 300);
  if (state.best) {
    ctx.font = `16px ${SANS}`;
    ctx.fillStyle = 'rgba(242,234,217,0.8)';
    ctx.fillText(`Best crossing: ${fmtTime(state.best.seconds)} · rank ${state.best.rank} · ${state.best.fireflies} fireflies`,
      VIEW_W / 2, 338);
  }
}

function drawOverlay(ctx, title, lines, footer) {
  ctx.fillStyle = 'rgba(16,22,34,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 340, 190, 600, 420, 0.88);
  ctx.textAlign = 'center';
  ctx.font = `700 52px ${SERIF}`;
  ctx.fillStyle = PAL.cream;
  ctx.fillText(title, VIEW_W / 2, 282);
  ctx.font = `21px ${SANS}`;
  ctx.fillStyle = 'rgba(242,234,217,0.92)';
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 348 + i * 42));
  ctx.font = `600 19px ${SANS}`;
  ctx.fillStyle = PAL.lampCore;
  ctx.fillText(footer, VIEW_W / 2, 566);
}

// ---------------------------------------------------------------- main draw
export function draw(ctx, state, world, ground, t) {
  const phase = nightPhase(state);
  if (state.mode === 'title') { drawTitle(ctx, state, t); return; }

  const cam = state.cam;
  const ox = VIEW_W / 2 - cam.x, oy = VIEW_H / 2 - cam.y;
  ctx.drawImage(ground, ox, oy);
  // beyond the valley rim
  ctx.fillStyle = mixHex('#33453c', '#1a2436', phase);
  if (ox > 0) ctx.fillRect(0, 0, ox, VIEW_H);
  if (ox + WORLD_W < VIEW_W) ctx.fillRect(ox + WORLD_W, 0, VIEW_W, VIEW_H);
  if (oy + WORLD_H < VIEW_H) ctx.fillRect(0, oy + WORLD_H, VIEW_W, VIEW_H);

  drawSky(ctx, state, phase, t);

  const sx = (wx) => wx + ox, sy = (wy) => wy + oy;
  const onScreen = (x, y, m = 190) =>
    x > cam.x - VIEW_W / 2 - m && x < cam.x + VIEW_W / 2 + m &&
    y > cam.y - VIEW_H / 2 - m && y < cam.y + VIEW_H / 2 + m;

  // firefly guide-trail toward the next dark tower (or home)
  const targetIdx = nearestUnlit(state);
  const target = targetIdx >= 0 ? TOWERS[targetIdx] : VILLAGE;
  const p = state.player;
  const td = dist(p.x, p.y, target.x, target.y);
  if (td > 130) {
    for (let d = 70; d < Math.min(td - 40, 620); d += 46) {
      const tt = d / td;
      const wob = Math.sin(t * 2.2 - d * 0.05) * 9;
      const gx = lerp(p.x, target.x, tt) + wob;
      const gy = lerp(p.y, target.y, tt) + Math.cos(t * 1.7 - d * 0.04) * 7;
      const a = 0.55 * (1 - d / 680);
      glow(ctx, sx(gx), sy(gy), 13, `rgba(255,220,150,${a})`, 'rgba(255,180,90,0)');
      ctx.fillStyle = `rgba(255,236,190,${a + 0.25})`;
      ctx.beginPath(); ctx.arc(sx(gx), sy(gy), 2.6, 0, 7); ctx.fill();
    }
  }

  // collectable fireflies
  for (const f of world.fireflies) {
    if (f.taken || !onScreen(f.x, f.y, 60)) continue;
    const fx = f.x + Math.sin(t * 1.4 + f.phase) * 16;
    const fy = f.y + Math.cos(t * 1.9 + f.phase) * 11 - 14;
    const a = 0.55 + Math.sin(t * 3 + f.phase * 3) * 0.35;
    glow(ctx, sx(fx), sy(fy), 20, `rgba(255,230,160,${a * 0.7})`, 'rgba(255,190,90,0)');
    ctx.fillStyle = `rgba(255,244,200,${a})`;
    ctx.beginPath(); ctx.arc(sx(fx), sy(fy), 3.2, 0, 7); ctx.fill();
  }

  // y-sorted world entities
  const ents = [];
  for (const h of world.houses) if (onScreen(h.x, h.y)) ents.push({ y: h.y, fn: () => drawHouse(ctx, h, sx(h.x), sy(h.y), phase) });
  for (const r of world.rocks) if (onScreen(r.x, r.y, 80)) ents.push({
    y: r.y, fn: () => {
      ctx.fillStyle = mixHex('#7d7669', '#4e4c4a', phase * 0.6);
      ctx.beginPath();
      ctx.ellipse(sx(r.x), sy(r.y) - 6 * r.s, 17 * r.s, 11 * r.s, 0, 0, 7);
      ctx.fill();
      ctx.fillStyle = 'rgba(232,176,106,0.3)';
      ctx.beginPath();
      ctx.ellipse(sx(r.x) + 5 * r.s, sy(r.y) - 11 * r.s, 9 * r.s, 5 * r.s, -0.4, 0, 7);
      ctx.fill();
    },
  });
  for (const tr of world.pines) if (onScreen(tr.x, tr.y)) ents.push({ y: tr.y, fn: () => drawPine(ctx, sx(tr.x), sy(tr.y), tr.s, phase) });
  for (const b of world.bamboo) if (onScreen(b.x, b.y)) ents.push({ y: b.y, fn: () => drawBamboo(ctx, sx(b.x), sy(b.y), b.s, state.wind, t) });
  TOWERS.forEach((tw, i) => {
    if (!onScreen(tw.x, tw.y, 240)) return;
    const near = dist(p.x, p.y, tw.x, tw.y) < 210;
    ents.push({ y: tw.y, fn: () => drawTower(ctx, tw, sx(tw.x), sy(tw.y), state.lit[i], phase, t, near) });
  });
  NPCS.forEach((n) => {
    if (!onScreen(n.x, n.y, 120)) return;
    ents.push({
      y: n.y, fn: () => {
        drawFigure(ctx, sx(n.x), sy(n.y), {
          coat: n.coat, hat: n.hat, face: p.x >= n.x ? 1 : -1,
          bob: Math.sin(t * 1.6 + n.x) * 1.4, scale: 0.96, lantern: 0.45, t,
        });
        if (dist(p.x, p.y, n.x, n.y) < 190) {
          ctx.font = `600 14px ${SANS}`; ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(20,26,38,0.55)';
          const w = ctx.measureText(n.name).width + 16;
          ctx.beginPath(); ctx.roundRect(sx(n.x) - w / 2, sy(n.y) - 104, w, 22, 7); ctx.fill();
          ctx.fillStyle = PAL.cream;
          ctx.fillText(n.name, sx(n.x), sy(n.y) - 88);
        }
      },
    });
  });
  if (onScreen(VILLAGE.x, VILLAGE.y, 320)) {
    ents.push({ y: VILLAGE.y + 24, fn: () => drawGate(ctx, sx(VILLAGE.x), sy(VILLAGE.y + 24), state.litCount >= 12, phase, t) });
  }
  ents.sort((a, b) => a.y - b.y);
  for (const e of ents) e.fn();
  // the lantern child always reads clearly against the valley
  drawFigure(ctx, sx(p.x), sy(p.y), {
    coat: '#3d4a63', hat: '#c9b083', face: p.face,
    bob: p.moving ? Math.abs(Math.sin(p.walkPhase)) * 5 : Math.sin(t * 2) * 1.2,
    scale: 1.08, lantern: 0.55 + state.oil * 0.6, t,
  });

  // sparks from a freshly lit tower
  for (const s of state.sparks) {
    const a = clamp(s.life, 0, 1);
    ctx.fillStyle = `rgba(255,${190 + Math.floor(a * 40)},120,${a})`;
    ctx.beginPath(); ctx.arc(sx(s.x), sy(s.y), 2.6, 0, 7); ctx.fill();
  }

  // dusk grade + vignette
  ctx.fillStyle = `rgba(35,48,78,${(phase * 0.3).toFixed(3)})`;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const warm = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  warm.addColorStop(0, `rgba(232,176,106,${((1 - phase) * 0.13).toFixed(3)})`);
  warm.addColorStop(0.6, 'rgba(232,176,106,0)');
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // night fog closing in from the rim
  const fr = fogRadius(state);
  const fcx = sx(WORLD_W / 2), fcy = sy(WORLD_H / 2);
  const fogGrad = ctx.createRadialGradient(fcx, fcy, fr * 0.72, fcx, fcy, fr * 1.25);
  fogGrad.addColorStop(0, 'rgba(196,205,220,0)');
  fogGrad.addColorStop(0.75, `rgba(196,205,220,${0.16 + phase * 0.3})`);
  fogGrad.addColorStop(1, `rgba(180,192,212,${0.34 + phase * 0.42})`);
  ctx.fillStyle = fogGrad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // drifting fog banks along the rim
  const rng = mulberry32(99);
  for (let i = 0; i < 26; i++) {
    const ang = rng() * Math.PI * 2;
    const rr = fr * (0.92 + rng() * 0.3);
    const bx = fcx + Math.cos(ang) * rr + Math.sin(t * 0.11 + i * 2.4) * 34;
    const by = fcy + Math.sin(ang) * rr * 0.78 + Math.cos(t * 0.09 + i) * 18;
    if (bx < -260 || bx > VIEW_W + 260 || by < -160 || by > VIEW_H + 160) continue;
    glow(ctx, bx, by, 150 + rng() * 130,
      `rgba(205,214,230,${0.1 + phase * 0.16})`, 'rgba(205,214,230,0)');
  }

  const vig = ctx.createRadialGradient(640, 400, 420, 640, 400, 860);
  vig.addColorStop(0, 'rgba(10,14,24,0)');
  vig.addColorStop(1, 'rgba(10,14,24,0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  drawHUD(ctx, state, world, t);

  if (state.mode === 'map') {
    ctx.fillStyle = 'rgba(16,22,34,0.66)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.font = `700 40px ${SERIF}`;
    ctx.fillStyle = PAL.cream;
    ctx.fillText('The Lantern Vale', VIEW_W / 2, 74);
    ctx.font = `italic 19px ${SERIF}`;
    ctx.fillStyle = 'rgba(242,234,217,0.9)';
    ctx.fillText(objective(state), VIEW_W / 2, 106);
    drawMinimap(ctx, state, world, 150, 128, 980, true);
    ctx.font = `600 17px ${SANS}`;
    ctx.fillStyle = PAL.lampCore;
    ctx.fillText('Gold dots — the old lantern route · ring — the night fog · M / Esc to close',
      VIEW_W / 2, 128 + 980 * WORLD_H / WORLD_W + 52);
  }
  if (state.mode === 'pause') {
    drawOverlay(ctx, 'Paused', [
      `Towers lit: ${state.litCount} of 12`,
      `Fireflies gathered: ${state.firefliesGot}`,
      `Time in the vale: ${fmtTime(state.time)}`,
      'WASD walk · Shift sprint · E light & talk · M map',
    ], 'P / Esc to keep walking · R to start the evening over');
  }
  if (state.mode === 'done' && state.result) {
    const r = state.result;
    ctx.fillStyle = 'rgba(16,22,34,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    panel(ctx, 330, 150, 620, 500, 0.9);
    ctx.textAlign = 'center';
    ctx.font = `700 46px ${SERIF}`;
    ctx.fillStyle = PAL.cream;
    ctx.fillText('The vale is lit', VIEW_W / 2, 232);
    ctx.font = `italic 21px ${SERIF}`;
    ctx.fillStyle = 'rgba(242,234,217,0.9)';
    ctx.fillText('Twelve towers burn, and the gate lantern answers.', VIEW_W / 2, 270);
    ctx.font = `700 130px ${SERIF}`;
    ctx.fillStyle = PAL.lampCore;
    ctx.fillText(r.rank, VIEW_W / 2, 420);
    ctx.font = `21px ${SANS}`;
    ctx.fillStyle = 'rgba(242,234,217,0.95)';
    ctx.fillText(`Crossing time  ${fmtTime(r.seconds)}      Fireflies  ${r.fireflies}`, VIEW_W / 2, 478);
    if (state.best) {
      ctx.fillText(`Best crossing  ${fmtTime(state.best.seconds)} · rank ${state.best.rank}`, VIEW_W / 2, 518);
    }
    ctx.font = `600 19px ${SANS}`;
    ctx.fillStyle = PAL.lampCore;
    ctx.fillText('R / Enter — walk the vale again', VIEW_W / 2, 586);
  }
}
