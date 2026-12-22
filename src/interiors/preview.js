// interior.html?room=<id>[&time=day|evening|night][&q=low]: one room on its own, without building the campus.
import * as THREE from 'three';
import { ROOMS, addBuildings, createStage } from './index.js';
import { warmTextures } from './warm.js';

const qs = new URLSearchParams(location.search), keys = new Set(), player = { yaw: 0, pitch: 0 };
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: qs.has('shot') });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight);
document.body.prepend(renderer.domElement);
const camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.04, 160);
let time = qs.get('time') || 'day', fps = 0, n = 0, t0 = performance.now(), low = qs.get('q') === 'low';
const stage = createStage({ renderer, camera, player, keys, quality: () => (low ? { ao: false, samples: 0 } : { ao: true, samples: 4 }), time: () => time, freeCamera: qs.has('shot') });
if (qs.has('shot')) document.body.classList.add('noui');
document.getElementById('ui').innerHTML = ROOMS.map((r) => `<a href="?room=${r.id}">${r.name}</a>`).join('') + '<br>WASD + drag';
addEventListener('keydown', (e) => keys.add(e.code)); addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
let drag = false; renderer.domElement.onmousedown = () => { drag = true; }; addEventListener('mouseup', () => { drag = false; });
addEventListener('mousemove', (e) => { if (!drag) return; player.yaw -= e.movementX * 0.0032; player.pitch = THREE.MathUtils.clamp(player.pitch - e.movementY * 0.0032, -1.5, 1.5); });
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ?room=b:<id in campus.json> walks a building's corridors
const want = qs.get('room') || 'sample';
if (want.startsWith('b:')) {
  const all = (await (await fetch(import.meta.env.BASE_URL + 'campus.json')).json()).buildings, hit = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [p, q] = P[j]; if ((b > z) !== (q > z) && x < ((p - a) * (z - b)) / (q - b) + a) c = !c; } return c; };
  addBuildings(all, (x, z) => !all.some((b) => b.on == null && hit(b.outer, x, z) && !b.holes.some((h) => hit(h, x, z))));
}
if (qs.has('warm')) { const t = performance.now(); await warmTextures(); console.info('warm', Math.round(performance.now() - t)); }
const t1 = performance.now();
const r = stage.open(want, qs.get('at') ? JSON.parse(qs.get('at')) : undefined); if (r.room.prompt) await stage.prepare();
const hint = document.createElement('button');
hint.style.cssText = 'position:fixed;left:50%;bottom:10%;transform:translateX(-50%);padding:12px 20px;background:#151719;color:white;border:1px solid #fafafa80;border-radius:8px;cursor:pointer';
hint.hidden = true;
if (!qs.has('shot')) document.body.appendChild(hint);
function interact() {
  const action = stage.interaction();
  if (action?.kind === 'door') r.room.toggle(action.door);
  if (action?.kind === 'link') {
    const params = new URLSearchParams({ room: action.to, time });
    if (action.spawn) params.set('at', JSON.stringify(action.spawn));
    location.search = params.toString();
  }
}
hint.onclick = () => { interact(); hint.blur(); };
addEventListener('keydown', (e) => { if (!e.repeat && e.code === 'KeyE') interact(); });
window.__stage = stage;
const buildMs = Math.round(performance.now() - t1), clock = new THREE.Clock();
window.__scene = r.scene; window.__camera = camera; window.__renderer = renderer;
window.__go = (x, y, z, yaw, pitch) => { camera.position.set(x, y, z); player.yaw = THREE.MathUtils.degToRad(yaw); player.pitch = THREE.MathUtils.degToRad(pitch); };
window.__spawn = () => stage.open(r.def.id);
window.__time = (t) => { time = t; };
window.__info = () => ({ room: r.def.id, fps, tris: renderer.info.render.triangles, calls: renderer.info.render.calls, buildMs, exposure: r.light.exposure });
renderer.setAnimationLoop((now) => {
  stage.frame(Math.min(0.05, clock.getDelta()), now);
  n++; if (now - t0 > 700) { fps = Math.round((n * 1000) / (now - t0)); n = 0; t0 = now; }
  if (hint.isConnected) {
    const action = stage.interaction();
    hint.hidden = !action || action.kind === 'exit';
    if (!hint.hidden) {
      hint.disabled = action.kind === 'wait';
      const text = (hint.disabled ? '' : 'E · ') + action.text;
      if (hint.textContent !== text) hint.textContent = text;
    }
  }
  window.__ready = true;
});
