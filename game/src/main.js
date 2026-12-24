// Lantern Vale — game loop and rules.
// You are the lantern child of a mountain village. At dusk you walk out
// across one continuous valley — terraces, bamboo, a river with one stone
// bridge, pine ridges — lighting twelve stone towers before the night fog
// closes over the rim, then come home to the village gate. Fireflies feed
// your lantern oil; sprinting burns it; the fog slows your feet and, if it
// takes the whole valley, puts you back at the last tower you lit.

import {
  VIEW_W, VIEW_H, WORLD_W, WORLD_H, TOWERS, NPCS, VILLAGE,
  PLAYER_SPEED, SPRINT_MULT, LIGHT_RADIUS, clamp, dist,
} from './config.js';
import {
  buildWorld, newRun, nightPhase, inFog, inRiver, saveBest, rankFor,
} from './world.js';
import { makeGround, draw } from './render.js';
import { initInput, moveVector, wasPressed, endFrame } from './input.js';
import {
  initAudio, updateAmbience, sfxStep, sfxLightTower, sfxFirefly,
  sfxTalk, sfxSplash, sfxWin, sfxFog, setMuted, isMuted,
} from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261224;

const world = buildWorld(seed === 7 ? 20261224 : seed);
const ground = makeGround(world);
let state = newRun(world);
let globalT = 0;
let stepTimer = 0;
let splashTimer = 0;

if (params.get('shot')) applyShot(state, world, params.get('shot'));

initInput(canvas, () => initAudio());

function restart() {
  const best = state.best;
  for (const f of world.fireflies) f.taken = false;
  state = newRun(world);
  state.best = best;
  state.mode = 'play';
  state.toast = { text: 'Dusk falls on the vale — light the twelve towers', until: globalT + 4.5 };
}

function lightTower(i) {
  state.lit[i] = true;
  state.litCount++;
  state.lastLit = i;
  state.oil = clamp(state.oil + 0.18, 0, 1);
  sfxLightTower(state.litCount);
  const tw = TOWERS[i];
  for (let k = 0; k < 46; k++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 30 + Math.random() * 90;
    state.sparks.push({
      x: tw.x, y: tw.y - 98,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 70,
      life: 0.7 + Math.random() * 0.8,
    });
  }
  state.toast = {
    text: state.litCount >= 12
      ? 'All twelve towers burn — come home to the gate!'
      : `${tw.name} lit — ${12 - state.litCount} to go`,
    until: globalT + 3.6,
  };
}

function fogTakesYou() {
  // No punishment beyond the walk back: progress stays lit, oil refills.
  sfxFog();
  const anchor = state.lastLit >= 0 ? TOWERS[state.lastLit] : VILLAGE;
  state.player.x = anchor.x + 40;
  state.player.y = anchor.y + 52;
  state.player.vx = 0; state.player.vy = 0;
  state.oil = Math.max(state.oil, 0.6);
  state.time = Math.max(0, state.time - 45);   // the fog gives back a little dusk
  state.fogWarned = false;
  state.toast = { text: 'The fog took your light — you wake by the last lit tower', until: globalT + 4.5 };
}

function finishRun() {
  const seconds = Math.round(state.time);
  state.result = { seconds, fireflies: state.firefliesGot, rank: rankFor(seconds, state.firefliesGot) };
  state.best = saveBest(state.result);
  state.mode = 'done';
  sfxWin();
}

function update(dt) {
  globalT += dt;
  if (params.get('shot')) return;   // staged screenshot: hold the moment still
  const p = state.player;

  if (state.mode === 'title') {
    if (wasPressed('Enter', 'Space', 'MouseClick', 'KeyE')) restart();
    return;
  }
  if (state.mode === 'done') {
    if (wasPressed('KeyR', 'Enter', 'MouseClick')) restart();
    return;
  }
  if (wasPressed('KeyM') && (state.mode === 'play' || state.mode === 'map')) {
    state.mode = state.mode === 'map' ? 'play' : 'map';
  }
  if (wasPressed('Escape') && state.mode === 'map') state.mode = 'play';
  if (wasPressed('KeyP') || (wasPressed('Escape') && state.mode !== 'map')) {
    state.mode = state.mode === 'pause' ? 'play' : 'pause';
  }
  if (state.mode === 'pause') {
    if (wasPressed('KeyR')) restart();
    return;
  }
  if (state.mode === 'map') return;

  // ---- play
  state.time += dt;
  const phase = nightPhase(state);

  // wind gusts: mood, bamboo sway, a brief push at your back
  state.windTimer -= dt;
  if (state.windTimer <= 0) {
    state.windTimer = 9 + Math.random() * 14;
    state.windTarget = Math.random() < 0.55 ? 0.7 + Math.random() * 0.3 : 0.08;
  }
  state.wind += ((state.windTarget ?? 0.1) - state.wind) * dt * 0.5;

  const mv = moveVector();
  const foggy = inFog(state, p.x, p.y);
  const wet = inRiver(p.x, p.y);
  const wantSprint = mv.sprint && state.oil > 0.02 && (mv.x || mv.y);
  p.sprinting = !!wantSprint;
  if (p.sprinting) state.oil = clamp(state.oil - dt * 0.055, 0, 1);
  else state.oil = clamp(state.oil + dt * 0.006, 0, 1);

  let speed = PLAYER_SPEED * (p.sprinting ? SPRINT_MULT : 1);
  if (foggy) speed *= 0.58;
  if (wet) speed *= 0.45;
  const accel = 9;   // weighty starts and stops, not ice
  p.vx += (mv.x * speed - p.vx) * Math.min(1, accel * dt);
  p.vy += (mv.y * speed - p.vy) * Math.min(1, accel * dt);
  p.x = clamp(p.x + p.vx * dt, 46, WORLD_W - 46);
  p.y = clamp(p.y + p.vy * dt, 96, WORLD_H - 40);
  p.moving = Math.hypot(p.vx, p.vy) > 24;
  if (Math.abs(p.vx) > 18) p.face = p.vx > 0 ? 1 : -1;
  if (p.moving) {
    p.walkPhase += dt * (p.sprinting ? 13 : 9.5);
    stepTimer -= dt;
    if (stepTimer <= 0) {
      stepTimer = p.sprinting ? 0.27 : 0.38;
      if (wet) sfxSplash(); else sfxStep(p.sprinting);
    }
  }
  if (wet) {
    splashTimer -= dt;
    if (splashTimer <= 0 && p.moving) { splashTimer = 0.5; }
  }

  // camera: smooth follow with a look-ahead toward travel
  const lookX = p.x + p.vx * 0.55, lookY = p.y + p.vy * 0.4 - 30;
  state.cam.x += (lookX - state.cam.x) * Math.min(1, dt * 3.4);
  state.cam.y += (lookY - state.cam.y) * Math.min(1, dt * 3.4);
  state.cam.x = clamp(state.cam.x, VIEW_W / 2 - 90, WORLD_W - VIEW_W / 2 + 90);
  state.cam.y = clamp(state.cam.y, VIEW_H / 2 - 120, WORLD_H - VIEW_H / 2 + 70);

  // fireflies feed the lantern
  for (const f of world.fireflies) {
    if (!f.taken && dist(p.x, p.y, f.x, f.y) < 44) {
      f.taken = true;
      state.firefliesGot++;
      state.oil = clamp(state.oil + 0.16, 0, 1);
      sfxFirefly();
    }
  }

  // interaction prompt + E
  state.prompt = null;
  let nearTower = -1, nearNpc = null;
  TOWERS.forEach((tw, i) => {
    if (!state.lit[i] && dist(p.x, p.y, tw.x, tw.y) < LIGHT_RADIUS) nearTower = i;
  });
  for (const n of NPCS) {
    if (dist(p.x, p.y, n.x, n.y) < 92) nearNpc = n;
  }
  if (nearTower >= 0) state.prompt = `E — Light the ${TOWERS[nearTower].name}`;
  else if (nearNpc) state.prompt = `E — Talk with ${nearNpc.name}`;
  if (wasPressed('KeyE')) {
    if (nearTower >= 0) lightTower(nearTower);
    else if (nearNpc) {
      state.talk = { npc: nearNpc, until: globalT + 6 };
      sfxTalk();
    }
  }
  if (state.talk && state.talk.until && globalT > state.talk.until) state.talk = null;

  // sparks
  for (const s of state.sparks) {
    s.x += s.vx * dt; s.y += s.vy * dt;
    s.vy += 130 * dt; s.life -= dt;
  }
  state.sparks = state.sparks.filter((s) => s.life > 0);

  // the fog: warn, then take you if night fully closes with towers dark
  if (foggy && !state.fogWarned && phase > 0.35) {
    state.fogWarned = true;
    state.toast = { text: 'Night fog — your feet slow and the lantern dims', until: globalT + 3.6 };
  }
  if (!foggy) state.fogWarned = false;
  if (phase >= 1 && state.litCount < 12) fogTakesYou();

  // home
  if (state.litCount >= 12 && dist(p.x, p.y, VILLAGE.x, VILLAGE.y + 30) < 105) {
    finishRun();
  }

  const riverNear = clamp(1 - Math.abs(p.y - 660) / 420, 0, 1);
  updateAmbience(dt, state.wind, riverNear, phase);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw(ctx, state, world, ground, globalT);
  endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Small handle for automated play-tests (state inspection only).
window.__lanternVale = {
  get state() { return state; },
  world,
  restart,
  setMuted, isMuted,
};
