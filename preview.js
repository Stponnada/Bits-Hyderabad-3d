import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import * as W from '/src/world.js';
import { preparePool, buildPool } from '/src/pool.js';
import { prepareBikeParks, buildBikeParks } from '/src/bikepark.js';
import { buildBuildings } from '/src/buildings.js';
import { cullOutside } from '/src/barrier.js';
const qs = new URLSearchParams(location.search), which = qs.get('s') || 'gate';
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.3, 12000);
scene.fog = new THREE.FogExp2('#cfdbe4', 0.0003);
const sky = new Sky(); sky.scale.setScalar(10000); scene.add(sky);
const sun = new THREE.DirectionalLight(); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 2200 }); sun.shadow.bias = -0.00002; sun.shadow.normalBias = 0.055;
scene.add(sun, sun.target); const hemi = new THREE.HemisphereLight(); scene.add(hemi);
const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(), esky = new Sky(); esky.scale.setScalar(10000); es.add(esky);
const TIMES = {
  day: { el: 54, az: 145, col: '#fff4e5', int: 2.9, hemi: ['#cbdfff', '#7d7059', 0.55], envI: 0.45, exp: 0.62, fog: '#c7d6e2', dens: 0.00028, turb: 4.5, ray: 1.1 },
  evening: { el: 11, az: 258, col: '#ffb070', int: 3.4, hemi: ['#f2c9a8', '#6d5c4a', 0.6], envI: 0.55, exp: 0.8, fog: '#e0b693', dens: 0.00034, turb: 8, ray: 2.4, lamps: 1 },
  night: { el: 46, az: 205, col: '#9fb6ea', int: 0.55, hemi: ['#44558a', '#15161c', 0.55], envI: 0.06, exp: 0.85, fog: '#080d19', dens: 0.0004, turb: 4, ray: 1, lamps: 1, night: 1 } };
const env = { nightEmissive: [], nightVisible: [], nightOnly: [], sunDir: new THREE.Vector3() };
window.__time = (k) => { const t = TIMES[k], el = t.el * Math.PI / 180, az = t.az * Math.PI / 180, d = env.sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
  for (const s of [sky, esky]) { const u = s.material.uniforms; u.turbidity.value = t.turb; u.rayleigh.value = t.ray; u.mieCoefficient.value = 0.005; u.mieDirectionalG.value = 0.8; u.sunPosition.value.copy(d); }
  sky.visible = !t.night; scene.background = t.night ? new THREE.Color('#060a15') : null; sun.color.set(t.col); sun.intensity = t.int; hemi.color.set(t.hemi[0]); hemi.groundColor.set(t.hemi[1]); hemi.intensity = t.hemi[2];
  scene.fog.color.set(t.fog); scene.fog.density = t.dens; renderer.toneMappingExposure = t.exp; scene.environment = pm.fromScene(es, 0, 1, 20000).texture; scene.environmentIntensity = t.envI;
  for (const e of env.nightEmissive) e.mat.emissiveIntensity = t.lamps ? e.on : 0; for (const o of env.nightVisible) o.visible = !!t.lamps; for (const o of env.nightOnly) o.visible = !!t.night; };
window.__go = (x, y, z, yaw, p, f = 62) => { camera.fov = f; camera.updateProjectionMatrix(); camera.position.set(x, y, z); camera.rotation.set(p * Math.PI / 180, yaw * Math.PI / 180, 0, 'YXZ'); const c = new THREE.Vector3(); camera.getWorldDirection(c); sun.target.position.copy(camera.position).addScaledVector(c, 28).setY(0); sun.position.copy(sun.target.position).addScaledVector(env.sunDir, 900); };
const data = await (await fetch('campus.json')).json();
data.buildings = data.buildings.filter((b) => b.kind !== 'kiosk');
W.prepareGate(data); prepareBikeParks(data); preparePool(data);
const x = { gate: [-55, -400], pool: [392, 355], shop: [-300, -15] }[which];
cullOutside(data);
const height = W.makeHeight(data.boundary);
const gm = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#8f8050' })); gm.receiveShadow = true;
if (which === 'pool') { const r = W.groundRects[0]; const sh = new THREE.Shape([[-1500, -1500], [1500, -1500], [1500, 1500], [-1500, 1500]].map((p) => new THREE.Vector2(...p))); const U = r.e, V = [-U[1], U[0]]; const P = (u, v) => new THREE.Vector2(r.o[0] + U[0] * u + V[0] * v, -(r.o[1] + U[1] * u + V[1] * v)); sh.holes.push(new THREE.Path([P(0, 0), P(r.len, 0), P(r.len, r.wid), P(0, r.wid)])); gm.geometry = new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2); }
scene.add(gm);
W.buildRoads(data, scene, height);
W.buildBoundaryWall(data, scene, height);
if (which === 'gate') W.buildGate(data, scene);
if (which === 'pool') buildPool(scene, height, env);
if (which !== 'gate') { data.buildings = data.buildings.filter((b) => b.outer.some((p) => Math.hypot(p[0] - x[0], p[1] - x[1]) < 130)); buildBuildings(data, scene); }
if (which === 'shop') { buildBikeParks(data, scene, height); }
const extra = import.meta.glob('/src/{workshop,gravity}.js'); for (const k in extra) { const m = await extra[k](); m.previewBuild?.(which, { data, scene, height, env }); }
const gate = await import('/src/gate.js'); env.nightEmissive.push(...gate.gateNight());
window.__time('day'); window.__go(0, 100, 0, 0, -30);
window.__info = () => ({ tris: renderer.info.render.triangles, calls: renderer.info.render.calls });
window.__scene = scene; window.THREE = THREE; window.__cam = camera;
await renderer.compileAsync(scene, camera);
const loop = () => { renderer.render(scene, camera); requestAnimationFrame(loop); }; loop();
setTimeout(() => (window.__ready = true), 1500);
