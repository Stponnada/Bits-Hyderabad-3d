// The visitor's name: asked for once on the way in, changed in the Student pane, and floated over the
// character's head in third person. Names are only ever written with textContent.
import { Vector3 } from 'three';
import { stuck, STEP } from './solid.js';

const KEY = 'bits-player-name';      // also read by src/games/manager.js
export const NAME_MAX = 18;          // letters as people count them, not code units: क्षि and 👩‍🚀 are one each
const $ = (id) => document.getElementById(id);

const segmenter = globalThis.Intl?.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const letters = (s) => (segmenter ? Array.from(segmenter.segment(s), (g) => g.segment) : Array.from(s));
const tooLong = (s) => letters(s).length > NAME_MAX;

/** One tidy line of 1-18 letters, or '' when nothing visible is left. */
export function cleanName(raw) {
  const s = String(raw ?? '').normalize('NFC')
    .replace(/[\u202a-\u202e\u2066-\u2069]/g, '')      // direction overrides
    .replace(/[\p{Cc}\s]+/gu, ' ')
    .replace(/(\p{M}{4})\p{M}+/gu, '$1')               // towers of accents
    .trim();
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(s) ? letters(s).slice(0, NAME_MAX).join('').trim() : '';
}

let current = '';
try { current = cleanName(localStorage.getItem(KEY)); } catch { /* storage unavailable: the name lasts for this visit */ }
export const playerName = () => current;
function setName(raw) {
  const name = cleanName(raw);
  if (!name || name === current) return name;
  current = name;
  try { localStorage.setItem(KEY, name); } catch { /* this visit only */ }
  dispatchEvent(new CustomEvent('player:name', { detail: { name } }));
  return name;
}

/** Stop at 18 letters while typing. Text still being composed (Telugu, Hindi, emoji pickers) is left alone. */
function limit(input) {
  const trim = () => {
    if (!tooLong(input.value)) return;
    const at = input.selectionStart;
    input.value = letters(input.value).slice(0, NAME_MAX).join('');
    input.setSelectionRange(at, at);
  };
  input.addEventListener('input', (e) => { if (!e.isComposing) trim(); });
  input.addEventListener('compositionend', trim);
}

// ---- dialogs. While one is up no key reaches the campus or the chess board. Registered as the page loads, and on
// the way down, so it runs before every other key listener; typing, Tab, Enter and Escape are the browser's own.
let modal = null;
addEventListener('keydown', (e) => {
  if (!modal?.open) return;
  e.stopImmediatePropagation();
  if (e.repeat && e.code === 'Enter') e.preventDefault();      // the Enter that opened it, still held down
}, true);
export function openModal(dialog) {
  if (document.pointerLockElement) document.exitPointerLock();
  modal = dialog;
  dialog.showModal();
}

/** Called as a visitor walks in through the title screen. */
export function askName() {
  const qs = new URLSearchParams(location.search), dialog = $('nameDialog');
  if (current || qs.has('shot') || qs.has('ui') || !dialog || dialog.open) return;
  const input = $('nameInput'), error = $('nameError'), opened = performance.now();
  if (!dialog.dataset.wired) { limit(input); dialog.dataset.wired = '1'; }
  const complain = (text) => { error.textContent = text; input.setAttribute('aria-invalid', String(!!text)); };
  complain('');
  input.oninput = () => complain('');
  dialog.querySelector('form').onsubmit = (e) => {
    e.preventDefault();
    if (setName(input.value)) { dialog.close(); return; }
    if (performance.now() - opened > 400) complain('Type at least one letter.');      // not the Enter that opened the campus
    input.focus();
  };
  openModal(dialog);
  input.focus();
}

/** The name row in the Student pane: Enter or leaving the field saves, Escape puts the old name back. */
export function mountNameField(input, note) {
  limit(input);
  const show = () => { input.value = current; };
  show();
  input.addEventListener('focus', () => { note.textContent = ''; });
  input.addEventListener('change', () => {
    const before = current, name = setName(input.value);
    note.textContent = !name ? 'A name needs at least one letter.' : name !== before ? 'Saved' : '';
    show();
  });
  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Enter') input.blur();
    if (e.key === 'Escape') { show(); input.blur(); }
  });
  addEventListener('player:name', show);
}

// ---- the tag. A page element moved with a transform: real text shaping in every script, sharp at any render
// resolution, and outside the fog, bloom and tone curve. It sits below the interface panels in the page.
export function createNameTag(camera) {
  const el = document.createElement('div'), text = document.createElement('span');
  el.id = 'nameTag'; el.hidden = true; el.setAttribute('aria-hidden', 'true');
  text.dir = 'auto'; el.append(text);
  document.querySelector('body > canvas').after(el);
  const at = new Vector3(), eye = new Vector3();
  let w = 0, h = 0, shown = false, clear = true, checked = 0, last = '';
  const write = () => { text.textContent = current; };
  write(); addEventListener('player:name', write);
  new ResizeObserver(() => { w = el.offsetWidth; h = el.offsetHeight; }).observe(el);

  // Is there a wall between the camera and the tag? Both ends are left out: people stand close to walls.
  function open() {
    const d = eye.distanceTo(at);
    for (let t = 0.6; t < d - 0.6; t += 0.4) {
      const k = t / d, y = eye.y + (at.y - eye.y) * k;
      if (stuck(eye.x + (at.x - eye.x) * k, eye.z + (at.z - eye.z) * k, y, y - STEP)) return false;
    }
    return true;
  }
  function hide() { if (shown) { shown = false; el.hidden = true; } }
  /** Put the bottom of the tag just above a point in the world. Call after the camera has moved for this frame. */
  function show(x, y, z) {
    if (!current) { hide(); return; }
    camera.updateMatrixWorld();
    at.set(x, y, z); eye.copy(camera.position);
    const now = performance.now();
    if (!shown || now - checked > 120) {
      checked = now;
      const free = open();
      if (free !== clear || !shown) { clear = free; el.style.opacity = free ? '1' : '0'; }
    }
    at.project(camera);
    if (at.z > 1) { hide(); return; }
    if (!shown) { shown = true; el.hidden = false; w = el.offsetWidth; h = el.offsetHeight; last = ''; }
    const dpr = devicePixelRatio || 1, snap = (v) => Math.round(v * dpr) / dpr;
    // looking up from close behind, the head leaves the top of the screen: the tag waits at the edge
    const px = snap((at.x + 1) * innerWidth / 2 - w / 2), py = snap(Math.max(12, (1 - at.y) * innerHeight / 2 - h));
    const move = `translate3d(${px}px,${py}px,0)`;
    if (move !== last) { last = move; el.style.transform = move; }
  }
  return { show, hide };
}
