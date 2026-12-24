// Lantern Vale — all sound is synthesized with WebAudio: wind through the
// bamboo, the river under the bridge, soft footsteps, the chime of a tower
// catching light, and a sparse plucked-string figure as night falls.
// No audio files, no network. The context starts on the first user gesture.

let ctx = null;
let master = null;
let muted = false;
let windGain = null;
let riverGain = null;
let padTimer = 0;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.55;
  master.connect(ctx.destination);

  // Looping filtered noise = wind; a second, brighter loop = river.
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    last = last * 0.96 + white * 0.04;      // brownish, soft
    data[i] = last * 3.2;
  }
  const mkLoop = (freq, type, gain) => {
    const src = ctx.createBufferSource();
    src.buffer = noise; src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type; filter.frequency.value = freq;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(filter).connect(g).connect(master);
    src.start();
    return g;
  };
  windGain = mkLoop(420, 'lowpass', 0.05);
  riverGain = mkLoop(2400, 'bandpass', 0.0);
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.55;
}
export function isMuted() { return muted; }

// Called every frame: wind follows gusts, river follows distance to water,
// and a slow pentatonic pluck drifts in once dusk deepens.
export function updateAmbience(dt, wind, riverNear, phase) {
  if (!ctx) return;
  const t = ctx.currentTime;
  if (windGain) windGain.gain.setTargetAtTime(0.035 + wind * 0.11, t, 0.4);
  if (riverGain) riverGain.gain.setTargetAtTime(riverNear * 0.05, t, 0.3);
  padTimer -= dt;
  if (padTimer <= 0 && phase > 0.25) {
    padTimer = 3.5 + Math.random() * 4;
    const scale = [220, 261.6, 293.7, 329.6, 392, 440];
    pluck(scale[Math.floor(Math.random() * scale.length)], 0.05, 2.6);
  }
}

function pluck(freq, vol = 0.12, decay = 1.4) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'triangle'; osc.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  osc.connect(g).connect(master);
  osc.start(t); osc.stop(t + decay + 0.05);
}

export function sfxStep(sprint) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(sprint ? 96 : 78, t);
  osc.frequency.exponentialRampToValueAtTime(48, t + 0.09);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.05, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
  osc.connect(g).connect(master);
  osc.start(t); osc.stop(t + 0.12);
}

export function sfxLightTower(count) {
  // A rising pentatonic chime; the twelfth tower resolves to the tonic.
  const scale = [293.7, 329.6, 392, 440, 523.3, 587.3];
  pluck(scale[Math.min(count - 1, scale.length - 1)], 0.2, 2.2);
  setTimeout(() => pluck(587.3, 0.1, 2.4), 140);
  if (count >= 12) [440, 523.3, 587.3, 880].forEach((f, i) =>
    setTimeout(() => pluck(f, 0.14, 3), 220 * i));
}

export function sfxFirefly() { pluck(1318.5, 0.07, 0.7); }
export function sfxTalk() { pluck(392, 0.08, 0.5); }
export function sfxSplash() { pluck(196, 0.05, 0.4); }
export function sfxWin() {
  [293.7, 392, 440, 587.3, 880].forEach((f, i) =>
    setTimeout(() => pluck(f, 0.16, 3.2), 260 * i));
}
export function sfxFog() { pluck(146.8, 0.12, 2.8); }
