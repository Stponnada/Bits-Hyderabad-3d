// Controls for phones and tablets. The left thumb gets a stick that appears where it lands, a finger anywhere else on
// the picture looks around, and buttons under the right thumb do what the current way of moving needs.

/** How far the stick is pushed: x to the right, y forward, each -1..1. `run` once it is pushed past the edge of its ring. */
export const stick = { x: 0, y: 0, run: false };

const RING = 52, RUN_AT = 1.3;                       // ring radius in pixels; where running starts, in ring radii
const LOOK = 0.0052, DEAD = 0.12;
export const isTouch = () => document.body.classList.contains('touch');
/** A phone or tablet rather than a computer that happens to have a touch screen. */
export const handheld = matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;

export function createTouch({ canvas, keys, look, busy, mode }) {
  if (handheld) document.body.classList.add('touch');
  const ui = document.createElement('div'); ui.id = 'touch';
  ui.innerHTML = `<div id="stick" aria-hidden="true"><i></i></div><div id="thumbs">
    <button data-key="Space" data-for="fly" aria-label="Fly up">Up</button><button data-key="KeyQ" data-for="fly" aria-label="Fly down">Down</button>
    <button data-key="Space" data-for="walk">Hop</button><button data-key="Space" data-for="drive">Brake</button><button data-key="KeyX" data-for="inside" aria-label="Leave the building">Leave</button></div>`;
  document.body.append(ui);
  const ring = ui.querySelector('#stick'), knob = ring.firstChild;
  let move = null, turn = null, shown = '';

  function push(dx, dy) {
    const d = Math.hypot(dx, dy) / RING, k = d > 1 ? 1 / d : 1, live = d < DEAD ? 0 : (Math.min(1, d) - DEAD) / (1 - DEAD) / Math.max(d, 1e-6);
    stick.x = (dx / RING) * live; stick.y = (-dy / RING) * live; stick.run = d > RUN_AT;
    knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`; ring.classList.toggle('run', stick.run);
  }
  function letGo() {
    move = null; push(0, 0); ring.classList.remove('held'); ring.style.left = ring.style.top = '';
  }
  function release() {
    if (move) letGo(); turn = null;
    for (const b of ui.querySelectorAll('.down')) { b.classList.remove('down'); keys.delete(b.dataset.key); }
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    document.body.classList.add('touch');
    if (busy()) return;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ }
    if (!move && e.clientX < innerWidth * 0.42 && e.clientY > innerHeight * 0.35) {
      // keep the whole ring on the screen, and the first touch in the middle of it
      move = { id: e.pointerId, x: Math.max(RING + 12, e.clientX), y: Math.min(innerHeight - RING - 12, e.clientY) };
      ring.style.left = move.x + 'px'; ring.style.top = move.y + 'px'; ring.classList.add('held'); push(0, 0);
    } else if (!turn) turn = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (busy()) { release(); return; }
    if (move?.id === e.pointerId) push(e.clientX - move.x, e.clientY - move.y);
    else if (turn?.id === e.pointerId) { look((e.clientX - turn.x) * LOOK, (e.clientY - turn.y) * LOOK); turn.x = e.clientX; turn.y = e.clientY; }
  });
  const lift = (e) => { if (move?.id === e.pointerId) letGo(); else if (turn?.id === e.pointerId) turn = null; };
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(n, lift);

  for (const b of ui.querySelectorAll('button')) {
    const up = () => { if (b.classList.contains('down')) { b.classList.remove('down'); keys.delete(b.dataset.key); } };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('down');
      if (b.dataset.key === 'KeyX') dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyX' })); else keys.add(b.dataset.key); try { b.setPointerCapture(e.pointerId); } catch { /* gone */ } });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, up);
  }
  // a long press would open a menu, and a pinch or double tap would zoom the page instead of playing
  ui.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('contextmenu', (e) => { if (isTouch()) e.preventDefault(); });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  addEventListener('blur', release); addEventListener('orientationchange', release);

  return {
    release,
    /** Show the buttons that suit what the visitor is doing: 'fly', 'walk', 'drive', 'inside' or '' for none. */
    update() { const m = mode(); if (m !== shown) { release(); shown = ui.dataset.mode = m; } },
  };
}
