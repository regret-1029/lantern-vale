// Lantern Vale — keyboard and touch input.
// WASD / arrows walk, Shift sprints (burns lantern oil), E lights a tower
// or talks, M opens the valley map, P / Esc pauses, R restarts on the
// results screen. Touch gets a virtual joystick plus LIGHT and MAP buttons,
// drawn by render.js from the state kept here.

export const keys = new Set();
export const pressed = new Set();       // edge-triggered, cleared each frame
export const touch = {
  active: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0,
  light: false, map: false, used: false,
};

const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft',
  'ArrowRight', 'ShiftLeft', 'ShiftRight', 'KeyE', 'KeyM', 'KeyP', 'KeyR',
  'Escape', 'Enter', 'Space',
]);

export function initInput(canvas, onAnyGesture) {
  window.addEventListener('keydown', (e) => {
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code);
    onAnyGesture();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  const toCanvas = (t) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: (t.clientX - r.left) / r.width * canvas.width,
      y: (t.clientY - r.top) / r.height * canvas.height,
    };
  };
  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault(); onAnyGesture(); touch.used = true;
    for (const t of e.changedTouches) {
      const p = toCanvas(t);
      if (p.x > 1080 && p.y > 600) { touch.light = true; pressed.add('KeyE'); }
      else if (p.x > 1080 && p.y < 200) { touch.map = true; pressed.add('KeyM'); }
      else if (!touch.active) {
        touch.active = true; touch.id = t.identifier;
        touch.ox = p.x; touch.oy = p.y; touch.dx = 0; touch.dy = 0;
      }
    }
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier !== touch.id) continue;
      const p = toCanvas(t);
      touch.dx = p.x - touch.ox; touch.dy = p.y - touch.oy;
      const m = Math.hypot(touch.dx, touch.dy);
      if (m > 56) { touch.dx *= 56 / m; touch.dy *= 56 / m; }
    }
  }, { passive: false });
  const endTouch = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === touch.id) {
        touch.active = false; touch.id = null; touch.dx = 0; touch.dy = 0;
      }
    }
    touch.light = false; touch.map = false;
  };
  canvas.addEventListener('touchend', endTouch);
  canvas.addEventListener('touchcancel', endTouch);
  canvas.addEventListener('mousedown', () => { onAnyGesture(); pressed.add('MouseClick'); });
}

// Movement vector from keys or joystick, normalised; sprint flag separate.
export function moveVector() {
  let x = 0, y = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
  if (touch.active && (Math.abs(touch.dx) > 8 || Math.abs(touch.dy) > 8)) {
    x = touch.dx / 56; y = touch.dy / 56;
  }
  const m = Math.hypot(x, y);
  if (m > 1) { x /= m; y /= m; }
  return { x, y, sprint: keys.has('ShiftLeft') || keys.has('ShiftRight') };
}

export function wasPressed(...codes) {
  return codes.some((c) => pressed.has(c));
}
export function endFrame() { pressed.clear(); }
