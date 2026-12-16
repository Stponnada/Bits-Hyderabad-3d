// interior.html?room=<id>[&time=day|evening|night][&q=low]: one room on its own, without building the campus.
import * as THREE from 'three';
import { ROOMS, createStage } from './index.js';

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

const t1 = performance.now();
const r = stage.open(qs.get('room') || 'sample');
const buildMs = Math.round(performance.now() - t1), clock = new THREE.Clock();
window.__scene = r.scene; window.__camera = camera; window.__renderer = renderer;
window.__go = (x, y, z, yaw, pitch) => { camera.position.set(x, y, z); player.yaw = THREE.MathUtils.degToRad(yaw); player.pitch = THREE.MathUtils.degToRad(pitch); };
window.__spawn = () => stage.open(r.def.id);
window.__time = (t) => { time = t; };
window.__info = () => ({ room: r.def.id, fps, tris: renderer.info.render.triangles, calls: renderer.info.render.calls, buildMs, exposure: r.light.exposure });
renderer.setAnimationLoop((now) => {
  stage.frame(Math.min(0.05, clock.getDelta()), now);
  n++; if (now - t0 > 700) { fps = Math.round((n * 1000) / (now - t0)); n = 0; t0 = now; }
  window.__ready = true;
});
