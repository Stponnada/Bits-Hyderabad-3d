import { buildVerge } from './monsoon-verge.js';
import { createWildlife } from './monsoon-wildlife.js';
import { campusLife } from './monsoon-life.js';
import { createSoundscape } from './monsoon-audio.js';
import { acadWorld } from './academic-doors.js';
import { afterRain, lightGarden, wetClock } from './monsoon-light.js';
import { createStudent } from './student.js';
import { askName } from './player-name.js';
import { createGamesManager } from './games/manager.js';
import { WALK, RUN } from './buggy.js';
import { sitePoint } from './hostel-grade.js';
import * as THREE from 'three';
import { prepareMarineDrive } from './marine-drive-layout.js';
import { createAtmosphere, bakeLamps, AIR } from './atmosphere.js';
import { makeHeight, buildGround, tileGround, buildRoads, buildAreas, buildRocks, buildLamps, buildGate, buildBoundaryWall, GATE, gateWorld, prepareGate } from './world.js';
import { buildTrees, updatePlantLOD, foliageGlow, setTreeRanges } from './plants.js';
import { setDetailScale } from './detailed-trees.js';
import { RB } from './roundabout.js';
import { GARDEN } from './garden.js';
import { MARINE_LAWNS } from './marine-drive-layout.js';
import { NAB_RECT } from './nab.js';
import { FIELD, TRACK } from './sports.js';
import { LAWN_CENTRE } from './academic-grounds.js';
import { textSprite } from './textures.js';
import { pip, centroid, distToPoly } from './geo.js';
import { createContactShading } from './contact-shading.js';
import { prepareGroundDetail, buildGroundCover, updateGroundCover, adoptLawns } from './ground-detail.js';
import { loadForestAssets, buildForest, updateForest, forestView, setForestDetail } from './forest.js';
import { configureForestZones, forestAtmosphereDistance } from './forest-zone.js';
import { assetLabels } from './labels.js';
import { askSnapshot, saveSnapshot } from './snapshot.js';
import { createMenu, settingsPane } from './ui.js';
import { buildSurroundings } from './surroundings.js';
import { cullOutside, clampToBarrier, buildBackdrop, updateBackdrop } from './barrier.js';
import { releaseSurfaceScratch } from './surfaces.js';
import { SUN } from './sun.js';
import * as gateArea from './gate.js';
import * as porchArea from './monsoon-porch.js';
import * as marineArea from './marine-drive.js';
import * as buildingsArea from './buildings.js';
import * as roundaboutArea from './roundabout.js';
import * as gardenArea from './garden.js';
import * as hostelsArea from './hostels.js';
import * as nabArea from './nab.js';
import * as sportsArea from './sports.js';
import * as poolArea from './pool.js';
import * as walkArea from './academic-walk.js';
import * as bikeArea from './bikepark.js';
import * as townArea from './town.js';
import { createAreas } from './hot.js';
import { drawsInSoftware, forgetTiny, shrinkTextures, skipTiny } from './light-mode.js';
import { createTouch, handheld, isTouch, stick } from './touch.js';
import { buildSolids, slide, floorAt, roofAt, clearSpot, stuck, STEP, HOP } from './solid.js';
import { buildSprigs, updateSprigs, setSprigRange } from './flora/sprigs.js';

const qs = new URLSearchParams(location.search);
const sound = createSoundscape();
let life, wildlife, dimGarden;
const garden = new THREE.Group();
const tour = ['Main Gate', 'Marine Drive', 'Central Lawns', 'Library steps'];
// Development only: most edits are swapped in live (see "live editing" below); the rest reload the page.
// The view is remembered per tab, so a reload puts you back where you were and skips the title screen; real visitors always start at the
// gate. (Open a new tab, or Locations → Main Gate, to start over.)
const DEV_VIEW = 'bits-dev-view';
const devView = import.meta.env.DEV && !qs.has('shot') && !qs.has('place') && !qs.has('pos')
  ? (() => { try { return JSON.parse(sessionStorage.getItem(DEV_VIEW)); } catch (e) { return null; } })() : null;
function saveDevView() {
  if (!window.__ready || interiors?.inside) return;                // a reload mid-build keeps the last good view
  const p = camera.position;
  try { sessionStorage.setItem(DEV_VIEW, JSON.stringify({ x: p.x, y: p.y, z: p.z, yaw: player.yaw, pitch: player.pitch, mode: player.mode, time: timeKey, menu: menu?.open ? menu.pane : null })); } catch (e) { /* private mode */ }
}
if (import.meta.env.DEV) { addEventListener('beforeunload', saveDevView); import.meta.hot?.on('vite:beforeFullReload', saveDevView); }
const $ = (id) => document.getElementById(id);

let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: qs.has('shot') }); } catch (e) {
  $('log').innerHTML = '<li class="now err">This browser cannot draw 3D graphics. Turn on hardware acceleration in its settings, or try another browser or device.</li>';
  throw e;
}
/** Phones, and computers drawing without a graphics card, get the lightest version of the campus. */
const noCard = drawsInSoftware(renderer.getContext()), light = handheld || qs.has('light') || noCard;
if (noCard) $('slow').hidden = false;
renderer.domElement.addEventListener('webglcontextlost', () => {
  const note = document.createElement('button'); note.id = 'lost'; note.className = 'btn';
  note.textContent = 'The graphics stopped. Tap to reload'; note.onclick = () => location.reload();
  document.body.append(note);
});
renderer.debug.checkShaderErrors = import.meta.env.DEV;      // reading the logs stalls the page until each shader is built
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const outdoorFov = () => (innerWidth < innerHeight ? 78 : 62);      // a phone held upright would otherwise see a narrow slit
const camera = new THREE.PerspectiveCamera(outdoorFov(), innerWidth / innerHeight, 0.3, 12000);
scene.fog = new THREE.FogExp2('#cfdbe4', 0.0003);
const contactShading = createContactShading(renderer, scene, camera);
contactShading.resize(innerWidth, innerHeight);

// ------------------------------------------------------------- sky + lights
const atmosphere = createAtmosphere(renderer, scene);
const sun = new THREE.DirectionalLight('#fff1dc', 3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.autoUpdate = false;
sun.shadow.bias = -0.00002; sun.shadow.normalBias = 0.055;
// High quality adds a second, sharp shadow window round the viewer (see atmosphere.js): this light only
// carries that map, it is never shaded on its own
const sunNear = new THREE.DirectionalLight('#000000', 0);
sunNear.castShadow = true; sunNear.visible = false;
sunNear.shadow.mapSize.set(2048, 2048); sunNear.shadow.autoUpdate = false;
sunNear.shadow.bias = -0.00004; sunNear.shadow.normalBias = 0.02;
scene.add(sun, sun.target, sunNear, sunNear.target);
const starGeo = new THREE.BufferGeometry();
{
  const p = [];
  for (let i = 0; i < 1800; i++) {
    const a = Math.random() * Math.PI * 2, e = Math.asin(Math.random() * 0.98 + 0.02);
    p.push(Math.cos(a) * Math.cos(e) * 9000, Math.sin(e) * 9000, Math.sin(a) * Math.cos(e) * 9000);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
}
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#dfe6ff', size: 1.3, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.4 }));
stars.visible = false; scene.add(stars);

const env = { porchLights: [], nightEmissive: [], nightVisible: [] };
const areas = createAreas(scene, env);
const stairHeight = (x, z) => areas.mod('hostels').stairHeight(x, z);
const sunDir = new THREE.Vector3();
// Colours are what the camera would see (the tone curve is close to neutral below the highlights).
// sky: zenith / mid / horizon (the horizon is `fog`), tint = how much the haze brightens toward the sun,
// glow = halo round the sun, cloud = [colour, brightness, amount]. air = [extinction per metre rgb, scale height].
const TIMES = {
  day: { label: 'Midday', ...SUN.day, col: '#fff1dd', int: 3.3, skyLight: 1.5, envI: 0.9, exp: 1, fog: '#c9d8e2', dens: 0.00013,
    sky: { zenith: '#1a80d8', mid: '#93d0f3', gain: 1, tint: [0.35, 0.28, 0.2], glow: ['#fff3dd', 0.5], disc: ['#fff6e6', 40], cloud: ['#f6f9ff', 1, 1] },
    air: [[0.00022, 0.00030, 0.00042], 600], win: 0, lamps: false, glow: 0.10, grade: [1.03, 0.97, 0.01, 0], bloom: [0.05, 1.1] },
  evening: { label: 'Golden hour', ...SUN.evening, col: '#ffa45c', int: 3.8, skyLight: 1.5, envI: 0.9, exp: 1, fog: '#d9b9a6', dens: 0.00018,
    sky: { zenith: '#4a78b0', mid: '#bcc0c8', gain: 1, tint: [0.7, 0.35, 0.0], glow: ['#ffb066', 0.9], disc: ['#ffd9a0', 30], cloud: ['#ffc7a4', 0.9, 0.85] },
    air: [[0.00016, 0.00021, 0.00029], 450], win: 0.55, lamps: true, lampE: 0.25, glow: 0.10, grade: [1.05, 1.02, 0.02, 0], bloom: [0.09, 1.0] },
  night: { label: 'Night', ...SUN.night, col: '#a9bfee', int: 0.07, skyLight: 1, envI: 1, exp: 1, fog: '#1b1c20', dens: 0.00016,
    sky: { zenith: '#03050d', mid: '#0b1018', gain: 1, tint: [0, 0, 0], glow: ['#6b7690', 0.1], disc: ['#fff3d0', 5], cloud: ['#1d222c', 1, 0.35] },
    air: [[0.0002, 0.00022, 0.00025], 300], win: 1.5, lamps: true, lampE: 4, night: true, glow: 0.01, grade: [1.04, 1.05, 0, 0], bloom: [0.16, 0.5] },
};
let timeKey = TIMES[qs.get('time')] ? qs.get('time') : TIMES[devView?.time] ? devView.time : 'evening';      // visitors arrive at golden hour
let nightMats = [];
let wet = qs.get('weather') !== 'clear', dusk = qs.get('time') === 'blue' ? 1 : 0;
let flowing = !qs.has('time') && !qs.has('shot'), elapsed = 0, sunset = 0, skyTime = -1, lighting;
function chooseTime(key) {
  flowing = key === 'live';
  dusk = key === 'blue' ? 1 : 0;
  sunset = 0; skyTime = -1;
  applyTime(flowing || key === 'blue' ? 'evening' : key);
}
function applyTime(key, refresh = true) {
  timeKey = key;
  wetClock(wet && key === 'evening', elapsed, dusk);
  const t = lighting = wet && key === 'evening' ? afterRain(TIMES.evening, dusk) : TIMES[key];
  const el = THREE.MathUtils.degToRad(t.el), az = THREE.MathUtils.degToRad(t.az);
  sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
  stars.visible = !!t.night;
  scene.background = null;
  atmosphere.apply(t, sunDir, refresh);
  sun.color.set(t.col); sun.intensity = t.int;
  if (refresh) shadowDirty = true;
  scene.fog.color.set(t.fog); scene.fog.density = t.dens;
  renderer.toneMappingExposure = t.exp;
  scene.environmentIntensity = t.envI;
  for (const m of nightMats) m.emissiveIntensity = t.win;
  for (const e of env.nightEmissive) e.mat.emissiveIntensity = t.lamps ? e.on : 0;
  for (const o of env.nightVisible) o.visible = t.lamps && !o.userData.baked;
  for (const o of env.nightOnly || []) o.visible = !!t.night;
  dimGarden(t.lampE || 0);
  if (env.streetGlow) {
    env.streetGlow.visible = !!t.night || (wet && key === 'evening');
    env.streetGlow.material.opacity = t.night ? 1 : .15+.64*dusk;
  }
  foliageGlow.value = t.glow;
  contactShading.setNight(!!t.night); contactShading.setGrade(...t.grade); contactShading.setBloom(...t.bloom);
  if (refresh) syncUI();
}

// --------------------------------------------------------------- build world
const PLACES = [
  ['Main Gate', GATE.x, GATE.z, 20, 46, 7],
  ['Marine Drive', -20, -250, 10, 120, 22],
  ['Library steps', ...acadWorld(-244.3,-116)],
  ['Academic Blocks', -150, -150, 70, 190, 60],
  ['Central Lawns', ...LAWN_CENTRE, -64.22, 5, 1.7, 1.55],
  ['Central Library', -154, -250, 35, 120, 34],
  ['Auditorium', -261, -217, 300, 110, 40],
  ['New Academic Block', -345, -263, 300, 130, 55],
  ['Rock Garden', -11, -102, 110, 95, 16],
  ['Central Workshop', -307, -13, 200, 120, 40],
  ['Old Football Ground', 157, -23, 200, 150, 45],
  ['Shankar & Vyas Bhavan', 220, -110, 170, 170, 60],
  ['Dining Hall 2', 235, -142, 120, 90, 30],
  ['Dining Hall 1', 102, 131, 330, 110, 40],
  ['Connaught Place', 307, 158, 290, 90, 28],
  ['Student Activity Centre', 240, 304, 150, 110, 35],
  ['Sports Complex', 380, 310, 250, 190, 70],
  ['Cricket Ground', 476, 412, 320, 130, 35],
  ['Faculty Housing', 470, -40, 200, 200, 70],
  ['Campus Overview', 40, -40, 180, 900, 620],
  ['Woodland Trail', -510, -148, 0, 47, 1.8],
  ['North Boundary Woods', -470, -603, 245, 0, 1.8],
  ['East Boundary Woods', 520, 333, 0, 0, 1.8],
  ['South Boundary Woods', 150, 296, 66, 0, 1.8],
];

const player = { yaw: 0, pitch: 0, mode: 'fly', vel: new THREE.Vector3() };
const walls = { buildings: [], town: [] };
let height = () => 0, footprints = [], named = [], data = null;
let treePopulation = null;

// Every visit starts on foot at the main gate in third-person, with the buggy parked right beside you.
function startAtGate() {
  const [x,z] = gateWorld(3.8,-14);
  camera.position.set(x, height(x, z) + 1.7, z);
  player.yaw = Math.PI - GATE.ang; player.pitch = .05;
  setMode('person');
  student?.thirdPerson();
  student?.parkAtGate(x, z, player.yaw);
}

function goTo(p) {
  student?.dismiss();
  player.vel.set(0,0,0);
  if (p[0] === 'Main Gate') { startAtGate(); return; }
  if (p[0] === 'Library steps' || (wet && p[0] === 'Marine Drive')) {
    const drive = p[0] === 'Marine Drive';
    camera.position.set(drive ? -17 : p[1],1.7,drive ? -352.1 : p[2]);
    player.yaw = drive ? -2.04 : -.45; player.pitch = -.04;
    setMode('person'); student.firstPerson(); return;
  }
  if (wet && p[0] === 'Central Lawns') {
    const [x,z] = acadWorld(-246.5,-96);
    camera.position.set(x,1.7,z);
    player.yaw = Math.atan2(x-LAWN_CENTRE[0],z-LAWN_CENTRE[1]);
    player.pitch = -.06; setMode('person'); student.firstPerson(); return;
  }
  if (p[0].endsWith('Boundary Woods')) {
    camera.position.set(p[1], p[5], p[2]);
    player.yaw = THREE.MathUtils.degToRad(p[3]); player.pitch = -0.02;
    setMode('person'); return;
  }
  if (p[0] === 'Woodland Trail') {
    camera.position.set(forestView.x, forestView.y, forestView.z);
    player.yaw = THREE.MathUtils.degToRad(forestView.yaw);
    player.pitch = THREE.MathUtils.degToRad(forestView.pitch);
    setMode('person'); return;
  }
  const [, tx, tz, bearing, dist, h, targetY = 6] = p;
  const b = THREE.MathUtils.degToRad(bearing);
  camera.position.set(tx + Math.sin(b) * dist, h, tz - Math.cos(b) * dist);
  [camera.position.x, camera.position.z] = clampToBarrier(camera.position.x, camera.position.z);
  const dx = tx - camera.position.x, dz = tz - camera.position.z;
  player.yaw = Math.atan2(-dx, -dz);
  player.pitch = -Math.atan2(h - targetY, Math.hypot(dx, dz)) * 0.9;
  if (player.mode !== 'fly') setMode(h > 12 ? 'fly' : 'person');
}
function setMode(m) {
  if (interiors?.inside) return;
  student?.reset();
  player.vel.set(0, 0, 0);
  player.feet = null; player.hop = 0;
  player.mode = m === 'walk' ? 'person' : m;
  document.body.classList.toggle('person', player.mode === 'person');
  if (player.mode === 'person') {
    const p = camera.position;
    p.y = height(p.x, p.z) + stairHeight(p.x, p.z) + 1.7;
    player.pitch = THREE.MathUtils.clamp(player.pitch, -0.45, 0.12);
  }
  syncUI();
}

// Night: gather every lamp on campus into one baked map of lamplight (atmosphere.js), so roads, walls and
// trees near a lamp are lit by it, and scatter the lights of the city along the horizon.
function lightTheLamps() {
  const lamps = [], WHITE = [1, 0.95, 0.84], COOL = [0.86, 0.96, 1], WARM = [1, 0.74, 0.26];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const m = new THREE.Matrix4();
  for (const o of env.nightVisible) {
    if (!o.isInstancedMesh || o.geometry.type !== 'CircleGeometry') continue;
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); lamps.push({ x: m.elements[12], z: m.elements[14], r: 24, h: 6.8, col: rnd() < 0.85 ? WHITE : WARM, e: 0.55 }); }
    o.userData.baked = true;                     // the painted discs are replaced by real light
  }
  for (const b of data.buildings) {
    if (b.on != null || !pip(...centroid(b.outer), data.boundary)) continue;
    const home = /hostel|housing|apartment|mess/.test(b.kind), col = home && rnd() < 0.5 ? WARM : rnd() < 0.7 ? WHITE : COOL;
    // wall lights along the outside, and floodlit courtyards
    const ring = (pts, out, gap, e, h) => {
      const sgn = Math.sign(pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) * out;
      let acc = gap * rnd();
      pts.forEach((p, i) => {
        const q = pts[(i + 1) % pts.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]); if (len < 0.1) return;
        for (; acc < len; acc += gap) { const t = acc / len; lamps.push({ x: p[0] + (q[0] - p[0]) * t + (q[1] - p[1]) / len * sgn * 1.6, z: p[1] + (q[1] - p[1]) * t - (q[0] - p[0]) / len * sgn * 1.6, r: 13, h, col, e: e * (0.4 + 0.9 * rnd()) }); }
        acc -= len;
      });
    };
    ring(b.outer, 1, 34, 0.5, 3.4);
    for (const hole of b.holes || []) ring(hole, -1, 15, home ? 1.0 : 0.5, 9);
  }
  for (const a of data.areas) {
    if (a.kind !== 'pitch' && a.kind !== 'pool') continue;
    const c = centroid(a.pts), r = Math.max(...a.pts.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1])));
    if (r < 32) lamps.push({ x: c[0], z: c[1], r: r * 2 + 8, h: 14, col: COOL, e: 0.9 });
  }
  lamps.push({ x: GATE.x, z: GATE.z, r: 46, h: 9, col: WHITE, e: 1.6 });
  // Warm pool of light on the carved stone and flower border.
  lamps.push({ x: LAWN_CENTRE[0], z: LAWN_CENTRE[1], r: 9, h: 3.5, col: WARM, e: 1.05 });
  const [rearX, rearZ] = sitePoint(0, -51);
  lamps.push({ x: rearX, z: rearZ, r: 7, h: 2.4, col: WHITE, e: 2.6 });
  lightGarden(lamps);
  lamps.push(...env.porchLights);
  bakeLamps(lamps, [MAP.x0 - 40, MAP.z0 - 160, MAP.x1 + 40, MAP.z1 + 40]);
  return rnd;
}
function cityLights(rnd) {
  const p = [], col = [], c = new THREE.Color(), near = new THREE.Vector2();
  while (p.length < 3 * 1500) {
    const a = rnd() * Math.PI * 2, d = 1500 + 2700 * Math.sqrt(rnd());
    near.set(Math.cos(a), Math.sin(a));
    // towns, not an even ring: denser to the south and west (the city), thin to the north-east
    const town = 0.5 + 0.5 * Math.sin(a * 5 + Math.sin(a * 13) * 1.4 + d * 0.004);
    if (rnd() > 0.12 + 0.75 * town * town) continue;
    const x = near.x * d, z = near.y * d;
    p.push(x, height(x, z) + 5 + rnd() * 9, z);
    c.set(['#fff1d6', '#ffd08a', '#ffb45e', '#dfeaff'][(rnd() * 4) | 0]).multiplyScalar(0.25 + 0.9 * rnd() ** 3); col.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const city = new THREE.Points(g, new THREE.PointsMaterial({ vertexColors: true, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  city.name = 'City lights'; city.visible = false; scene.add(city); (env.nightOnly ||= []).push(city);
}

// Loading screen: each stage names what is being built and advances the bar by its share of the
// total build time (weights measured on a typical laptop). Yielding a frame between stages lets
// the page repaint, since the builders themselves are synchronous.
const STAGE_TOTAL = 43.7;      // seconds on a 2018 Intel laptop
let stageDone = 0;
const stageLog = [];
function stage(text, weight) {
  stageLog.push({ text, weight });
  const pct = Math.min(99, Math.round((stageDone / STAGE_TOTAL) * 100));
  stageDone += weight;
  // glide toward the end of this stage over its expected time; a transform keeps animating on the
  // compositor even while the builder blocks the main thread
  const bar = $('bar');
  if (bar) { bar.style.transitionDuration = weight * 1000 + 'ms'; bar.style.transform = `scaleX(${Math.min(0.995, stageDone / STAGE_TOTAL)})`; }
  const num = $('pct'); if (num) num.textContent = String(pct).padStart(2, '0') + '%';
  const log = $('log');
  if (log) log.innerHTML = stageLog.slice(-5).map((s, i, a) => `<li class="${i === a.length - 1 ? 'now' : ''}">${s.text}</li>`).join('');
  return new Promise((r) => { const t = setTimeout(r, 60); requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); r(); }, 0)); });
}

/** Live progress within the current stage (0..1), for stages that can measure it. */
function progress(f, text) {
  const { weight } = stageLog.at(-1), done = stageDone - weight * (1 - f), bar = $('bar');
  if (bar) { bar.style.transitionDuration = '150ms'; bar.style.transform = `scaleX(${Math.min(0.995, done / STAGE_TOTAL)})`; }
  if ($('pct')) $('pct').textContent = String(Math.min(99, Math.floor((done / STAGE_TOTAL) * 100))).padStart(2, '0') + '%';
  const now = document.querySelector('#log .now'); if (now && text) now.textContent = stageLog.at(-1).text = text;
}

// Build every shader and send every texture and mesh to the graphics card behind the loading screen, so
// that nothing has to be prepared (and nothing freezes) while walking around.
async function warmUp() {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // a developer's reload draws the view it left at once and prepares the rest of the campus when it is first seen
  const quick = !!devView;
  await stage('Compiling shaders', 14);
  updateForest(camera, performance.now(), scene, lighting); updateGroundCover(camera, 0); updateSprigs(camera, 0);      // the models near the gate are made on demand: make them now
  camera.updateMatrixWorld();
  if (light) shrinkTextures(scene);
  if (!quick) contactShading.compile();
  // Let the driver link programs while the CPU builds collision data.
  window.__solids = student.withoutRide(() => buildSolids(scene, footprints));
  // Moving actors must never be baked into the collision grid.
  life = campusLife(scene);
  buildVerge(garden);
  garden.name = 'Dusk wildlife'; scene.add(garden); wildlife = createWildlife(garden);
  if (quick) { shadowDirty = true; frame(performance.now()); return; }
  const ready = () => renderer.info.programs.reduce((n, p) => n + (p.isReady() ? 1 : 0), 0);
  for (let n = 0, all, since = performance.now(); ;) {
    all = renderer.info.programs.length; n = ready();
    progress(n / all, `Compiling shaders (${n} of ${all})`);
    if (n >= all || performance.now() - since > 45000) break;      // a stuck driver must not keep anyone out
    await wait(60);
  }
  if (light) { shadowDirty = true; frame(performance.now()); return; }      // no memory to spare: things load as they come into view
  await stage('Sending the campus to the graphics card', 6);
  // Force each LOD and hidden batch through WebGL once. The result is
  // discarded, so a single tiny viewport suffices for the entire campus.
  const undo = [];
  scene.traverse((o) => {
    if (o.isLight || o.isLightProbe) return;
    undo.push([o, o.visible, o.frustumCulled, o.autoUpdate]);
    o.visible = true;
    o.frustumCulled = false;
    if (o.isLOD) o.autoUpdate = false;
  });
  try {
    contactShading.upload();
  } catch (e) {
    console.warn('Could not send the whole campus ahead of time; it will load as it comes into view.', e);
  } finally {
    for (const [o, visible, culled, auto] of undo) {
      o.visible = visible;
      o.frustumCulled = culled;
      if (o.isLOD) o.autoUpdate = auto;
    }
    shadowDirty = true;
  }
  // Warm the real shadow maps and postprocessing once at the starting view.
  frame(performance.now());
}

async function init() {
  // Fetch the room builders alongside the survey. Only the entrances need
  // them before the first frame, so start the outdoor work immediately.
  const rooms = import('./interiors/index.js').then(({ createInteriors, warmTextures }) => {
    warmTextures();
    return createInteriors;
  });
  rooms.catch(() => {}); // reported by the await below
  const forestAssets = loadForestAssets();
  forestAssets.catch(() => {}); // buildForest awaits and reports any failure at its stage
  const survey = fetch('campus.json');
  const groundMap = new THREE.TextureLoader().loadAsync('ground.jpg');
  groundMap.catch(() => {}); // awaited after the survey
  const font = document.fonts.load('600 40px Satoshi').catch(() => {});
  await stage('Downloading the campus survey', 0.5);
  data = await (await survey).json();
  await stage('Surveying ' + data.areas.length + ' grounds, gardens and courts', 1);
  // the mapped guard booths are replaced by the modelled gate
  data.buildings = data.buildings.filter((b) => { const c = centroid(b.outer); return !(b.kind === 'kiosk' && Math.hypot(c[0] - GATE.x, c[1] - GATE.z) < 26); });
  prepareGate(data);
  areas.prepare('bikepark', bikeArea, data, (m, d) => m.prepareBikeParks(d));
  areas.prepare('roundabout', roundaboutArea, data, (m, d) => m.prepareRoundabout(d));
  prepareMarineDrive(data);
  configureForestZones(data, GATE);
  prepareGroundDetail(data, RB, GATE);
  areas.prepare('garden', gardenArea, data, (m, d) => m.prepareGarden(d));
  // the Rock Garden models its own lawn and planting, so it is not one of the formal Marine Drive lawns
  for (let i = MARINE_LAWNS.length - 1; i >= 0; i--) { const c = centroid(MARINE_LAWNS[i]); if (GARDEN.poly && pip(c[0], c[1], GARDEN.poly)) MARINE_LAWNS.splice(i, 1); }
  areas.prepare('hostels', hostelsArea, data, (m, d) => m.prepareHostels(d));
  areas.prepare('town', townArea, data, (m, d) => m.prepareTown(d));
  areas.prepare('sports', sportsArea, data, (m, d) => m.prepareSports(d));
  areas.prepare('pool', poolArea, data, (m, d) => m.preparePool(d));
  areas.prepare('academic-walk', walkArea, data, (m) => m.prepareAcademicWalk());
  areas.prepare('nab', nabArea, data, (m, d) => m.prepareNab(d));
  await stage('Clearing everything beyond the walls', 0.1);
  cullOutside(data);
  await stage('Shaping the terrain', 1.4);
  height = makeHeight(data.boundary);
  const groundTexture = await groundMap;
  const ground = buildGround(data, scene, height, GARDEN.poly, FIELD, TRACK.cut, NAB_RECT, groundTexture);
  await stage('Paving ' + data.roads.length + ' roads and footpaths', 0.6);
  buildRoads(data, scene, height);
  await stage('Raising ' + data.buildings.length + ' buildings', 2.5);
  const B = areas.build('buildings', buildingsArea, (m) => m.buildBuildings(data, scene));
  walls.buildings = B.footprints; nightMats = B.nightMats;
  await stage('Laying lawns, pitches and car parks', 0.2);
  const A = buildAreas(data, scene, env, height);
  await stage('Planting trees', 1);
  const trees = buildTrees(data, scene, height);
  treePopulation = { original: trees.original, added: trees.added, total: trees.count };
  await stage('Growing the woodland', 3.8);
  await buildForest(scene, height, trees.forestTrees, trees.forestOriginals, renderer, forestAssets, groundTexture.image);
  await stage('Placing ' + data.rocks.length + ' boulders and wiring the street lamps', 0.8);
  buildRocks(data, scene, height);
  buildLamps(data, scene, env);
  await stage('Building the main gate and roundabout', 0.3);
  areas.build('gate', gateArea, (m) => { buildGate(data, scene); env.nightEmissive.push(...m.gateNight()); });
  areas.build('roundabout', roundaboutArea, (m) => m.buildRoundabout(scene, env));
  await stage('Lining Marine Drive with palms', 0.3);
  areas.build('marine-drive', marineArea, (m) => m.buildMarineDrive(scene));
  await stage('Landscaping the Rock Garden', 2.1);
  areas.build('garden', gardenArea, (m) => m.buildGarden(scene, height, env));
  await stage('Detailing the hostels', 0.2);
  areas.build('hostels', hostelsArea, (m) => m.buildHostels(scene, data, height, env));
  await stage('Marking out the sports fields', 2.5);
  areas.build('sports', sportsArea, (m) => m.buildSports(scene, height, env));
  areas.build('pool', poolArea, (m) => m.buildPool(scene, height, env));
  await stage('Finishing the academic blocks', 1.8);
  areas.build('academic-walk', walkArea, (m) => m.buildAcademicWalk(scene, height, env));
  dimGarden = areas.build('monsoon-porch', porchArea, (m) => { m.libraryPorch(scene, env); return m.gardenLights(scene, env); });
  areas.build('nab', nabArea, (m) => m.buildNab(scene, height, env));
  await stage('Walling the campus and roofing the bike sheds', 2.4);
  buildBoundaryWall(data, scene, height);
  areas.build('bikepark', bikeArea, (m) => m.buildBikeParks(data, scene, height));
  buildBackdrop(scene, data, height);
  buildSurroundings(scene, data, env, ground);
  tileGround(ground);
  await stage('Scattering grass and ground cover', 0.7);
  buildGroundCover(scene, height, data);
  walls.town = areas.build('town', townArea, (m) => m.buildTown(scene, data, height, env)).footprints;
  footprints = [...walls.buildings, ...walls.town];
  buildSprigs(scene);
  await stage('Naming every place', 1.5);
  await font;

  // labels
  const all = [...B.labels, ...data.labels.map((l) => ({ name: l.name, at: [l.at[0], 26, l.at[1]], major: true })), ...A.places.map((p) => ({ ...p, major: false })),
    { name: 'Main Gate', at: [GATE.x, 14, GATE.z], major: true },
    ...assetLabels(data, { heightOf: B.heightOf, height, gate: GATE })];
  const seen = new Set();
  for (const l of all) {
    if (!l.name || seen.has(l.name)) continue; seen.add(l.name);
    l.tier = l.tier || (l.major ? 'major' : 'minor');
    named.push(l);
  }

  cityLights(lightTheLamps());
  buildUI(await rooms);
  if (import.meta.env.DEV) still = new Set(scene.children.filter((o) => o.name !== 'Student'));
  releaseSurfaceScratch();
  applyQuality(qs.get('q') || (() => { try { return localStorage.getItem('bits-quality'); } catch (e) { return null; } })() || 'auto');
  applyTime(timeKey);
  const start = qs.has('place') && PLACES.find((p) => p[0] === qs.get('place'));
  if (start) goTo(start);
  else if (devView) { camera.position.set(devView.x, devView.y, devView.z); player.yaw = devView.yaw; player.pitch = devView.pitch; setMode(devView.mode); }
  else startAtGate();
  if (qs.has('shot') || qs.get('mode') === 'fly' || qs.has('pos')) setMode('fly');        // screenshot tools place the camera freely (tools/shot.mjs)
  if (qs.has('pos')) {
    const [x, y, z] = qs.get('pos').split(',').map(Number); camera.position.set(x, y, z);
    player.yaw = THREE.MathUtils.degToRad(+(qs.get('yaw') || 0)); player.pitch = THREE.MathUtils.degToRad(+(qs.get('pitch') || 0));
  }
  if (['walk', 'person'].includes(qs.get('mode'))) setMode('person');
  if (qs.has('ui')) document.body.classList.add('noui');
  $('stats').textContent = `${data.buildings.length} buildings · ${trees.count.toLocaleString()} trees · ${data.roads.length} road segments`;
  camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
  await warmUp();
  if (!devView) await settle();
  await stage('Ready', 0);
  $('bar').style.transitionDuration = '200ms'; $('bar').style.transform = 'scaleX(1)'; $('pct').textContent = '100%';
  $('boot').classList.add('ready');
  if (qs.has('shot') || devView) {
    $('boot').remove();
    const unlock = () => {
      sound.unlock();
      removeEventListener('pointerdown',unlock); removeEventListener('keydown',unlock);
    };
    addEventListener('pointerdown',unlock); addEventListener('keydown',unlock);
  }
  if (devView?.menu) menu.setOpen(true, devView.menu);
  renderer.setAnimationLoop(frame);
  window.__labels = () => named.map((l) => ({ name: l.name, tier: l.tier, at: l.at.map((v) => Math.round(v)) }));
  gameTools = {
    scene,
    camera,
    renderer,
    player,
    teleportTo: (x, z, yaw = 0) => {
      student?.dismiss();
      camera.position.set(x, height(x, z) + 1.7, z);
      player.yaw = yaw;
      player.pitch = -0.04;
      setMode('person');
    },
    onEnterGame: () => { keys.clear(); dragging = false; if (document.pointerLockElement) document.exitPointerLock(); },
    onExitGame: () => { keys.clear(); },
  };
  games = createGamesManager(gameTools);
  window.__ready = true;
}

// ------------------------------------------------------------------ live editing (development)
// Saving an area, a room or the chess game swaps just that part into the running campus (hot.js). Everything else,
// including this file and the shared terrain, textures and tree planting, still reloads the page.
let gameTools = null, still = null;
if (import.meta.hot) {
  const AREAS = ['gate', 'monsoon-porch', 'marine-drive', 'buildings', 'roundabout', 'garden', 'hostels', 'nab', 'sports', 'pool', 'academic-walk', 'bikepark', 'town'];
  let fresh = new Map(), timer = 0, settling = 0;
  const swap = () => {
    const changed = fresh; fresh = new Map();
    const parts = AREAS.filter((k) => changed.has(k)), rooms = changed.get('rooms'), chess = changed.get('chess');
    // modules that only read an area came along with it; edited on their own they need a new page
    if (!window.__ready || !(parts.length || rooms || chess)) { location.reload(); return; }
    const t0 = performance.now(), names = [];
    if (chess) games?.exitMatch();                              // before the board under it is replaced
    if (parts.length) {
      const old = new Set(scene.children), done = areas.swap(changed); names.push(...Object.keys(done));
      for (const o of scene.children) if (!old.has(o)) still.add(o);
      if (done.buildings) { walls.buildings = done.buildings.footprints; nightMats = done.buildings.nightMats; }
      if (done.town) walls.town = done.town.footprints;
      if (done['monsoon-porch']) dimGarden = done['monsoon-porch'];
      if (names.length) {
        adoptLawns(scene); forgetTiny();
        footprints = [...walls.buildings, ...walls.town];
        leavesSmooth = false; smoothLeaves(true); applyTime(timeKey);
        // draw it first: baking the lamplight and what you can bump into take a moment longer
        clearTimeout(settling); settling = setTimeout(() => { lightTheLamps(); window.__solids = student.withoutRide(() => buildSolids(scene, footprints, (o) => still.has(o))); }, 150);
      }
    }
    if (chess) { games = chess.createGamesManager(gameTools); names.push('chess game'); }
    if (rooms) try { interiors.adopt(rooms); names.push('interiors'); } catch (e) { console.error('[hot] interiors kept as they were: the new version failed', e); }
    if (names.length) console.info(`[hot] ${names.join(', ')} swapped in ${Math.round(performance.now() - t0)} ms`);
    window.__swaps = (window.__swaps || 0) + 1;
  };
  import.meta.hot.accept(['./gate.js', './monsoon-porch.js', './marine-drive.js', './buildings.js', './roundabout.js', './garden.js', './hostels.js', './nab.js', './sports.js', './pool.js',
    './academic-walk.js', './bikepark.js', './town.js', './games/manager.js', './interiors/index.js', './labels.js', './academic-grounds.js', './monsoon-life.js', './monsoon-audio.js'], (mods) => {
    [...AREAS, 'chess', 'rooms'].forEach((key, i) => { if (mods[i]) fresh.set(key, mods[i]); });
    if (mods.some(Boolean)) { clearTimeout(timer); timer = setTimeout(swap, 0); }
  });
}

// ------------------------------------------------------------------ controls
let games = null;
const keys = new Set();
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || !menu) return;
  if (games?.inGame) {
    if (e.code === 'Escape') games.exitMatch();
    if (e.code === 'KeyO' && !e.repeat) askSnapshot();
    return;
  }
  const boot = $('boot');
  if (boot) { if (e.code === 'Enter' && boot.classList.contains('ready') && e.target.tagName !== 'BUTTON') $('enter').click(); return; }   // title screen
  if (e.code === 'KeyI' || (e.code === 'Escape' && menu.open)) { menu.setOpen(!menu.open); return; }
  if (menu.open) {
    // the menu takes the keyboard: Q/E, arrows or Tab flip tabs, 1-9 jump to one
    if (e.code === 'Tab') { e.preventDefault(); menu.cycle(e.shiftKey ? -1 : 1); }
    if (e.code === 'KeyE' || e.code === 'ArrowRight') menu.cycle(1);
    if (e.code === 'KeyQ' || e.code === 'ArrowLeft') menu.cycle(-1);
    if (/^Digit[1-9]$/.test(e.code)) menu.show(+e.code.slice(5) - 1);
    if (e.code === 'KeyM') menu.setOpen(false);
    return;
  }
  keys.add(e.code);
  if (e.key === 'Shift') lastHud = 0;              // show / hide labels straight away
  if (!e.repeat && !interiors?.inside) {
    if (e.code === 'KeyF') setMode(player.mode === 'fly' ? 'person' : 'fly');
    if (e.code === 'KeyB' && player.mode === 'person') student.toggleBuggy();
    if (e.code === 'KeyV' && player.mode === 'person') student.toggleView();
  }
  if (e.code === 'KeyP' && !e.repeat) menu.setOpen(true, 'student');
  if (!e.repeat && e.code === 'KeyT') chooseTime(timeKey === 'evening' && wet && dusk < 1 ? 'blue' : { day: 'evening', evening: 'night', night: 'day' }[timeKey]);
  if (e.code === 'KeyL') setPref('labels', { shift: 'always', always: 'off', off: 'shift' }[prefs.labels]);
  if (e.code === 'KeyM') menu.setOpen(true, 'map');
  if (e.code === 'KeyO' && !e.repeat && !e.metaKey && !e.ctrlKey) askSnapshot();
  if (e.code === 'KeyH') document.body.classList.toggle('noui');
  if (!e.repeat && e.code === 'KeyG') applyQuality({ auto: 'high', high: 'medium', medium: 'low', low: 'auto' }[qKey]);
  if (e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.key === 'Shift') lastHud = 0; });
addEventListener('blur', () => keys.clear());
let dragging = false;

// UI preferences, remembered per browser
const PREFS_KEY = 'bits-ui';
const prefs = { motion: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'on', sound: 'on', labels: 'off', labelDetail: 'all', minimap: 'open', fps: 'off' };
try {
  const saved = JSON.parse(localStorage.getItem(PREFS_KEY)) || {};
  // 'shift' used to be the default and was saved along with any other setting: it only counts as a choice since version 2
  if (!saved.v && saved.labels === 'shift') delete saved.labels;
  Object.assign(prefs, saved);
} catch (e) { /* private mode */ }
prefs.v = 2;
if (qs.has('labels')) prefs.labels = qs.get('labels');      // e.g. ?labels=always for screenshots
function setPref(k, v) {
  prefs[k] = v;
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) { /* private mode */ }
  applyPrefs();
}
function applyPrefs() {
  $('mapWrap').classList.toggle('min', prefs.minimap === 'min');
  $('mapMin').textContent = prefs.minimap === 'min' ? 'Map' : 'Hide';
  $('mapMin').title = prefs.minimap === 'min' ? 'Show the map' : 'Hide the map';
  sound.setEnabled(prefs.sound === 'on');
  const said = prefs.sound === 'on' ? 'Sound on' : 'Sound off';
  $('soundSwitch').title = said; $('soundSwitch').setAttribute('aria-pressed', prefs.sound === 'on');
  if ($('startSound')) { $('startSound').textContent = said; $('startSound').setAttribute('aria-pressed', prefs.sound === 'on'); }
  $('fps').hidden = prefs.fps !== 'on';
  $('labelHint').hidden = prefs.labels !== 'shift';
  lastHud = 0; syncUI();
}
let student = null, menu = null, settings = null, interiors = null;
function syncQuickHud() {
  const curTime = timeKey === 'evening' && dusk === 1 ? 'blue' : timeKey;
  document.querySelectorAll('#hudTime button').forEach((b) => {
    b.classList.toggle('on', b.dataset.time === curTime);
  });
  sunDial();
}
// The sun over the overlay's horizon: high at midday, half set at golden hour, sinking with `dusk`, a moon at night.
let dialAt = '';
function sunDial() {
  const t = timeKey === 'day' ? 0 : timeKey === 'night' ? 3 : 1 + dusk, at = timeKey + t.toFixed(2);
  if (at === dialAt) return; dialAt = at;
  const y = t < 1 ? 9 : t > 2 ? 10 : 20 + 9 * dusk, el = $('hudTime');
  el.dataset.hour = timeKey;
  el.style.setProperty('--x', 33 + 66 * t + 'px'); el.style.setProperty('--y', y + 'px');
  el.style.setProperty('--sun', t < 1 ? '#fff6d6' : `hsl(${34 - 20 * dusk} 100% ${70 - 6 * dusk}%)`);
}
// The controls step back while you explore: they fade once the pointer has rested for a while, or is only turning your
// head, and return as soon as it moves.
let restAt = 0;
const wake = (e) => {
  if (dragging || document.pointerLockElement) return;
  restAt = performance.now() + (e ? 6000 : 15000); document.body.classList.remove('quiet');
};
addEventListener('mousemove', wake); addEventListener('focusin', wake);
const syncUI = () => { settings?.sync(); syncQuickHud(); };
const cv = renderer.domElement;
cv.addEventListener('mousedown', () => { dragging = true; });
addEventListener('mouseup', () => { dragging = false; });
// In a game the pointer belongs to the game: two quick clicks (a piece, then its square) count as a double click, and
// locking the pointer there froze the cursor, so that every later click landed on one spot.
cv.addEventListener('dblclick', () => { if (!games?.inGame && !isTouch()) cv.requestPointerLock?.(); });
addEventListener('mousemove', (e) => {
  if (games?.inGame || !(dragging || document.pointerLockElement === cv)) return;
  const k = document.pointerLockElement === cv ? 0.0021 : 0.0032;
  player.yaw -= e.movementX * k;
  player.pitch = THREE.MathUtils.clamp(player.pitch - e.movementY * k, -1.5, 1.5);
});
cv.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (player.mode !== 'fly') return;
  const f = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(player.pitch, player.yaw, 0, 'YXZ'));
  camera.position.addScaledVector(f, -e.deltaY * 0.12);
}, { passive: false });
const touch = createTouch({ canvas: cv, keys,
  look: (dx, dy) => { player.yaw -= dx; player.pitch = THREE.MathUtils.clamp(player.pitch - dy, -1.5, 1.5); },
  busy: () => !!games?.inGame || !!menu?.open || !!$('boot'),
  mode: () => (games?.inGame || menu?.open || $('boot') ? '' : interiors?.inside ? 'inside' : player.cart ? 'drive' : player.mode === 'fly' ? 'fly' : 'walk') });

function blocked(x, z, y) {
  for (const f of footprints) {
    const b = f.bb;
    if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue;
    if (y > f.h + 1.5) continue;
    if (pip(x, z, f.outer) && !f.holes.some((h) => pip(x, z, h))) return true;
  }
  return false;
}

const tmp = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3();
function move(dt) {
  if (player.cart) { student.driveFrame(dt, menu.open); return; }
  const walk = player.mode !== 'fly';
  const fast = keys.has('ShiftLeft') || keys.has('ShiftRight') || stick.run;
  const alt = Math.max(0, camera.position.y - height(camera.position.x, camera.position.z));
  const cruise = THREE.MathUtils.smoothstep(alt, 2, 34);
  const speed = walk ? (fast ? RUN : wet ? 1.85 : WALK)
    : THREE.MathUtils.lerp(fast ? 24 : 6, fast ? 150 : 38, cruise) * (1 + alt / 220);
  fwd.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  right.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  tmp.set(0, 0, 0);
  if (keys.has('KeyW') || keys.has('ArrowUp')) tmp.add(fwd);
  if (keys.has('KeyS') || keys.has('ArrowDown')) tmp.sub(fwd);
  if (keys.has('KeyD')) tmp.add(right);
  if (keys.has('KeyA')) tmp.sub(right);
  if (keys.has('ArrowLeft')) player.yaw += dt * 1.6;
  if (keys.has('ArrowRight')) player.yaw -= dt * 1.6;
  if (tmp.lengthSq() > 0) tmp.normalize();
  tmp.addScaledVector(fwd, stick.y).addScaledVector(right, stick.x);
  if (!walk) {
    // fly along the view direction for forward/back
    const f3 = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(player.pitch, player.yaw, 0, 'YXZ'));
    const fAmt = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) + stick.y;
    const rAmt = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0) + stick.x;
    tmp.copy(f3).multiplyScalar(fAmt).addScaledVector(right, rAmt);
    if (keys.has('Space') || keys.has('KeyE')) tmp.y += 0.8;
    if (keys.has('KeyQ') || keys.has('KeyC')) tmp.y -= 0.8;
  }
  tmp.clampLength(0, 1);
  player.vel.lerp(tmp.multiplyScalar(speed), 1 - Math.exp(-dt * (walk ? 12 : 6)));
  const p = camera.position;
  let ny = p.y + player.vel.y * dt;
  const ground = height(p.x, p.z) + stairHeight(p.x, p.z);
  if (walk && (player.feet == null || Math.abs(p.y - 1.7 - player.feet) > 1.2)) player.feet = floorAt(p.x, p.z, p.y - 1.7, ground);      // just arrived here
  // put down inside something (a click on the map, a new building since the last visit): step out to the nearest open spot
  if (stuck(p.x, p.z, ny, walk ? player.feet : null)) [p.x, p.z] = clearSpot(p.x, p.z, ny, walk ? player.feet : ny - 1.1);
  // Space hops: for a moment ledges up to a metre high can be stepped onto
  if (walk && keys.has('Space') && !player.hop) player.hop = 0.6; else if (player.hop > 0) player.hop = Math.max(keys.has('Space') ? 1e-6 : 0, player.hop - dt);
  const hopping = walk && player.hop > 0.01, step = hopping ? HOP : STEP;
  const ox = p.x, oz = p.z; [p.x, p.z] = slide(p.x, p.z, player.vel.x * dt, player.vel.z * dt, ny, walk ? player.feet : null, step);
  if (dt > 0) { const k = 1 - Math.exp(-dt * 25); player.vel.x += ((p.x - ox) / dt - player.vel.x) * k; player.vel.z += ((p.z - oz) / dt - player.vel.z) * k; }      // lose the speed the wall took
  [p.x, p.z] = clampToBarrier(p.x, p.z);      // the virtual wall: REACH metres outside the campus walls, short of the painted treeline
  const g = height(p.x, p.z) + stairHeight(p.x, p.z);
  if (walk) { player.feet = floorAt(p.x, p.z, player.feet, g, step); ny = THREE.MathUtils.lerp(p.y, player.feet + 1.7 + (hopping ? 0.55 * Math.sin((player.hop / 0.6) * Math.PI) : 0), 1 - Math.exp(-dt * 14)); }
  else ny = Math.max(g + 1.2, roofAt(p.x, p.z, p.y), Math.min(1500, ny));
  p.y = ny;
  camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
}

// ------------------------------------------------------------------------ UI
const MAP = { x0: -570, z0: -500, x1: 650, z1: 520 };
let mapBase = null;
function drawMapBase() {
  const W = 1220, H = 1020;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const X = (x) => x - MAP.x0, Z = (z) => z - MAP.z0;
  const poly = (pts) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1])))); g.closePath(); };
  g.fillStyle = '#26301f'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#3b4a2c'; poly(data.boundary); g.fill();
  for (const a of data.areas) {
    // same unpaved lot as in buildAreas: don't paint it grey on the minimap
    if (a.kind === 'parking') { const ac = centroid(a.pts); if (Math.hypot(ac[0] + 150.0, ac[1] - 41.7) < 20) continue; }
    const col = { pitch: '#6c8a45', grass: '#5b7c3c', park: '#4d6e38', water: '#3f7d95', pool: '#39a6c8', track: '#a2604a', parking: '#5e5e60' }[a.kind];
    if (!col) continue;
    g.fillStyle = /Old/.test(a.name) ? '#a98c62' : col; poly(a.pts); g.fill();
  }
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const r of data.roads) {
    g.strokeStyle = r.kind === 'foot' || r.kind === 'path' || r.kind === 'track' ? '#8f7a62' : '#c9c6bd';
    g.lineWidth = r.kind === 'foot' || r.kind === 'path' ? 1.6 : r.w;
    g.beginPath(); r.pts.forEach((p, i) => (i ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1])))); g.stroke();
  }
  const col = { academic: '#e3c9a0', auditorium: '#d6a79c', hostel: '#f3f1ea', housing: '#ead9bd', apartment: '#ecd6b4', mess: '#d6a79c', sac: '#d6a79c', workshop: '#8fb0d8' };
  for (const b of data.buildings) {
    if (b.kind === 'library' || b.on != null) continue;
    g.fillStyle = col[b.kind] || '#d8cdb8'; poly(b.outer); g.fill();
    g.fillStyle = '#4d6e38'; for (const h of b.holes) { poly(h); g.fill(); }
  }
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2; g.setLineDash([8, 6]); poly(data.boundary); g.stroke();
  return c;
}
let mapX, mapZ, mapYaw;
function drawMap() {
  const p = camera.position;
  if (p.x === mapX && p.z === mapZ && player.yaw === mapYaw) return;
  const c = $('map'); if (!c.offsetParent) return;
  mapX = p.x; mapZ = p.z; mapYaw = player.yaw;
  const g = c.getContext('2d');
  const W = c.width, H = c.height;
  g.clearRect(0, 0, W, H);
  g.drawImage(mapBase, 0, 0, W, H);
  const sx = W / (MAP.x1 - MAP.x0), sz = H / (MAP.z1 - MAP.z0);
  const px = (camera.position.x - MAP.x0) * sx, pz = (camera.position.z - MAP.z0) * sz;
  const k = W / 610;     // marker sized for the 610 px minimap; the canvas itself is twice that for the menu map
  g.save(); g.translate(THREE.MathUtils.clamp(px, 6 * k, W - 6 * k), THREE.MathUtils.clamp(pz, 6 * k, H - 6 * k)); g.rotate(-player.yaw); g.scale(k, k);
  g.fillStyle = 'rgba(255,255,255,0.22)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 46, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55); g.fill();
  g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(0, -11); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath(); g.fill(); g.stroke();
  g.restore();
}
function buildUI(createInteriors) {
  mapBase = drawMapBase();
  const c = $('map'); c.width = 1220; c.height = 1020;
  c.addEventListener('click', (e) => {
    const r = c.getBoundingClientRect();
    const x = MAP.x0 + ((e.clientX - r.left) / r.width) * (MAP.x1 - MAP.x0), z = MAP.z0 + ((e.clientY - r.top) / r.height) * (MAP.z1 - MAP.z0);
    student.dismiss();
    [camera.position.x, camera.position.z] = clampToBarrier(x, z);
    if (player.mode === 'person') setMode('person');
    if (player.mode === 'fly') camera.position.y = Math.max(camera.position.y, 30);
    if (blocked(camera.position.x, camera.position.z, camera.position.y)) { setMode('fly'); camera.position.y = Math.max(camera.position.y, 40); }
  });
  const ul = $('places');
  PLACES.forEach((p, i) => {
    const b = document.createElement('button');
    b.textContent = p[0];
    b.onclick = () => { goTo(p); b.blur(); };
    ul.appendChild(b);
  });
  $('enter').onclick = () => { $('boot').remove(); sound.unlock(); wake(); askName(); };
  const toggleSound = () => {
    setPref('sound', prefs.sound === 'on' ? 'off' : 'on');
    if (!$('boot')) sound.unlock();
  };
  $('startSound').onclick = $('soundSwitch').onclick = toggleSound;
  $('nextStop').onclick = () => {
    const dest = $('nextStop').dataset.stop;
    keys.clear();
    goTo(PLACES.find(p => p[0] === dest));
    lastHud = 0; $('nextStop').blur();
  };

  const ground = (x, z) => height(x, z) + stairHeight(x, z);
  student = createStudent({ scene, camera, player, keys, ground });
  interiors = createInteriors({ renderer, camera, player, keys, stick, qs, blocked, setMode, scene, buildings: data.buildings, quality: () => Q, time: () => timeKey,
    ground, dismissBuggy: student.dismiss, closeMenu: () => menu.setOpen(false), refresh: () => { lastHud = 0; } });
  menu = createMenu();
  $('modeBtn').onclick = () => setMode(player.mode === 'fly' ? 'person' : 'fly');
  $('summon').onclick = student.toggleBuggy;
  $('mobility').addEventListener('click', () => document.activeElement?.blur());
  $('playStudent').onclick = () => { setMode('person'); menu.setOpen(false); };
  // one map canvas: it moves into the Map pane while that pane is open, and back to the corner after
  menu.onChange((open, pane) => {
    if (open && pane === 'student') {
      student.showPreview();
      $('playStudent').hidden = interiors.inside;
    }
    (open && pane === 'map' ? $('bigSlot') : $('miniSlot')).appendChild(c);
    $('mapWrap').classList.toggle('away', open && pane === 'map');
    if (open) { keys.clear(); touch.release(); dragging = false; document.exitPointerLock?.(); }
  });
  for (const b of ul.children) b.addEventListener('click', () => menu.setOpen(false));
  $('menuBtn').onclick = () => menu.setOpen(true);
  $('mapMin').onclick = () => setPref('minimap', prefs.minimap === 'min' ? 'open' : 'min');
  document.querySelectorAll('#hudTime button').forEach((btn) => {
    btn.onclick = () => {
      const v = btn.dataset.time;
      if (v === 'blue') wet = true;
      chooseTime(v);
      syncQuickHud();
      btn.blur();
    };
  });
  const vBtn = $('viewBtn');
  if (vBtn) vBtn.onclick = () => { student?.toggleView(); vBtn.blur(); };
  settings = settingsPane($('settings'), [
    { label: 'Labels', hint: 'Names of places. Hold Shift shows them in Fly mode', options: [['off', 'Off'], ['shift', 'Hold Shift'], ['always', 'Always']], get: () => prefs.labels, set: (v) => setPref('labels', v) },
    { label: 'Label detail', hint: 'Small features (courts, lawns, stairs) appear up close', options: [['all', 'Everything'], ['main', 'Main places only']], get: () => prefs.labelDetail, set: (v) => setPref('labelDetail', v) },
    { label: 'Minimap', options: [['open', 'Shown'], ['min', 'Minimised']], get: () => prefs.minimap, set: (v) => setPref('minimap', v) },
    { label: 'Movement', options: [['fly', 'Fly'], ['person', 'Person']], get: () => player.mode, set: (v) => setMode(v) },
    { label: 'Walking camera', options: [['on','Natural'],['off','Steady']], get: () => prefs.motion, set: v => setPref('motion',v) },
    { label: 'Campus sounds', options: [['on','On'],['off','Off']], get: () => prefs.sound,
      set: v => { setPref('sound',v); sound.unlock(); } },
    { label: 'Weather', options: [['wet','After the Monsoon'],['dry','Clear']], get: () => wet ? 'wet' : 'dry',
      set: v => { wet = v === 'wet'; chooseTime(wet ? 'live' : timeKey); } },
    { label: 'Time of day', hint: 'Sunset gradually fades into blue hour on wet evenings',
      options: [['live','Sunset'],['day','Midday'],['evening','Golden'],['blue','Blue hour'],['night','Night']],
      get: () => flowing && wet ? 'live' : timeKey === 'evening' && dusk === 1 ? 'blue' : timeKey,
      set: v => { if (v === 'live' || v === 'blue') wet = true; chooseTime(v); } },
    { label: 'Graphics quality', hint: 'Auto adjusts resolution. Switching to High may pause while shaders compile.', options: [['auto', 'Auto'], ...Object.entries(QUALITY).map(([k, q]) => [k, q.label])], get: () => qKey, set: (v) => applyQuality(v) },
    { label: 'Frame rate counter', options: [['on', 'On'], ['off', 'Off']], get: () => prefs.fps, set: (v) => setPref('fps', v) },
  ]);
  applyPrefs();
}

let lastHud = 0;
const LABEL_RANGE = { major: 480, minor: 150, detail: 110 };
function hud(now) {
  if (now - lastHud < 200) return; lastHud = now;
  sunDial();
  let best = null, bd = 1e9;
  for (const l of named) {
    // small features only count when you're right next to them
    const d = Math.hypot(l.at[0] - camera.position.x, l.at[2] - camera.position.z) + (l.tier === 'detail' ? 40 : 0);
    if (d < bd) { bd = d; best = l; }
  }
  $('where').textContent = best && bd < 170 ? `Near ${best.name}` : pip(camera.position.x, camera.position.z, data.boundary) ? 'On campus' : 'Outside the campus';
  const {x,z} = camera.position;
  const nearPoint = ([u,v], r) => Math.hypot(x-u,z-v) < r;
  const dest = nearPoint(acadWorld(-244.3,-124),11) ? 0 : nearPoint(LAWN_CENTRE,42) ? 3
    : x > -37 && x < 104 && z > -390 && z < -94 ? 2 : 1;
  if (wet && nearPoint([-17,-352],15)) $('where').textContent = 'Marine Drive';
  if (wet && nearPoint(LAWN_CENTRE,33)) $('where').textContent = 'Central Lawns';
  if (wet && nearPoint(acadWorld(-244.3,-124),11)) $('where').textContent = 'Central Library';
  $('mapWhere').textContent = $('where').textContent;
  const stop = $('nextStop');
  stop.hidden = !wet;
  stop.dataset.stop = tour[dest];
  stop.textContent = 'Jump to ' + tour[dest];
  const on = prefs.labels === 'always' || (player.mode === 'fly' && prefs.labels === 'shift' && (keys.has('ShiftLeft') || keys.has('ShiftRight')));
  const overlay = contactShading.overlay;
  overlay.visible = on;
  if (!on) return;
  for (const l of named) {
    const t = l.tier, [x, y, z] = l.at, p = camera.position;
    const visible = (t !== 'detail' || (prefs.labelDetail === 'all' && p.y - y < 140)) &&
      Math.hypot(x - p.x, t === 'detail' ? 0 : y - p.y, z - p.z) < LABEL_RANGE[t];
    if (visible && !l.sprite) {
      const sprite = textSprite(l.name, { size: t === 'detail' ? 30 : l.major ? 44 : 36 });
      sprite.position.set(x, y, z);
      overlay.add(sprite);
      l.sprite = sprite;
    }
    if (l.sprite) l.sprite.visible = visible;
  }
}

// ----------------------------------------------------------------------- loop
// ----------------------------------------------------------------- quality
// What costs frame time here is mostly invisible: full-resolution multisampling on a retina
// panel, redrawing a static shadow map, and full tree models hundreds of metres away.
// Each level trims those first; "auto" also scales the render resolution to hold frame rate.
const QUALITY = {
  high: { label: 'High', maxRatio: 2, samples: 4, ao: true, shadow: 4096, shadowStep: 2, treeNear: 330, shell: 330, detail: 1, forest: 0, treeShadows: true, sharp: true },
  medium: { label: 'Medium', maxRatio: 1.5, samples: 2, ao: true, shadow: 2048, shadowStep: 4, treeNear: 220, shell: 220, detail: 0.75, forest: 2, treeShadows: true },
  low: { label: 'Low', maxRatio: 1.25, samples: 0, ao: false, shadow: 2048, shadowStep: 8, treeNear: 130, shell: 110, detail: 0.5, forest: 3, treeShadows: false },
  lite: { label: 'Lightest', maxRatio: 1.25, samples: 0, ao: false, shadow: 1024, shadowStep: 8, treeNear: 38, shell: 30, detail: 0.25, forest: 3, treeShadows: false },
};
let Q = QUALITY.medium, qKey = 'auto', ratio = 1, shadowDirty = true;
function setRatio(r) {
  ratio = r;
  if (renderer.getPixelRatio() !== r) renderer.setPixelRatio(r);
  const canvas = renderer.domElement;
  if (canvas.width !== Math.floor(innerWidth * r) || canvas.height !== Math.floor(innerHeight * r)) renderer.setSize(innerWidth, innerHeight);
  contactShading.resize(innerWidth, innerHeight);
}
// Cut-out leaves and grass use the multisamples for soft edges. Switched on once, before the shaders are built, and left
// on at every quality level (it does nothing without multisampling): changing it later rebuilds every leaf shader.
let leavesSmooth = false;
function smoothLeaves(on) {
  if (on === leavesSmooth) return; leavesSmooth = on;
  scene.traverse((o) => {
    for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
      if (m.alphaTest > 0 && !m.transparent && m.alphaToCoverage !== on) { m.alphaToCoverage = on; m.needsUpdate = true; }
    }
  });
}
function applyQuality(key) {
  qKey = QUALITY[key] || key === 'auto' ? key : 'auto';
  Q = QUALITY[qKey === 'auto' ? (light ? 'lite' : 'medium') : qKey];      // phones start low: they have the least memory to spare
  try { localStorage.setItem('bits-quality', qKey); } catch (e) { /* private mode */ }
  contactShading.setAO(Q.ao); contactShading.setSamples(Q.samples); contactShading.setFinish(!!Q.sharp);
  sunNear.visible = !!Q.sharp; smoothLeaves(true); forgetTiny();
  if (sun.shadow.mapSize.x !== Q.shadow) { sun.shadow.mapSize.set(Q.shadow, Q.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  shadowDirty = true;
  setSprigRange({ high: 62, medium: 46, low: 26, lite: 13 }[Object.keys(QUALITY).find((k) => QUALITY[k] === Q)] || 46); setTreeRanges(Q.treeNear, Q.shell); setDetailScale(Q.detail, Q.treeShadows); setForestDetail(Q.forest, Q.treeShadows);
  setRatio(Math.min(window.devicePixelRatio, Q.maxRatio));
  syncUI();
}
// dynamic resolution: nudge the pixel ratio so frames stay near 50 fps; in auto mode fall
// back to the low preset if even the minimum resolution cannot keep up
let frames = 0, tick = 0, slow = 0, quick = 0, fps = 60;
const floorRatio = () => Math.min(window.devicePixelRatio, Q.maxRatio, Q === QUALITY.lite ? 0.8 : Q === QUALITY.low ? 1 : window.devicePixelRatio >= 2 ? 1.25 : 1);
// Everything that changes here can change without a new shader or a pause: samples, contact shading, reach, resolution.
function dropToLow() {
  Q = QUALITY.low; contactShading.setAO(false); contactShading.setSamples(0); setSprigRange(26); setTreeRanges(Q.treeNear, Q.shell); setDetailScale(Q.detail, false); setForestDetail(Q.forest, false); shadowDirty = true; syncUI();
}
/** Behind the loading screen: draw the first view at each level and start with the best one this computer runs smoothly. */
async function settle() {
  if (qKey !== 'auto' || qs.has('shot') || light) return;      // phones already start at the lightest level
  const gl = renderer.getContext(), px = new Uint8Array(4), cost = () => { const t = []; for (let i = 0; i < 7; i++) { const a = performance.now(); frame(a); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i > 1) t.push(performance.now() - a); } return t.sort((a, b) => a - b)[2]; };
  // A 1x display collapses both medium trials to the same resolution.
  // Reuse that measurement and avoid timing the unconditional fallback.
  let previous, ms;
  for (const [low, r, limit] of [[false, 1.5, 24], [false, 1.25, 26], [true, 1.25, 36], [true, 1]]) {
    if (low && Q !== QUALITY.low) dropToLow();
    const actual = Math.min(window.devicePixelRatio, r);
    if (ratio !== actual) setRatio(actual);
    if (!limit) break;
    const key = low + ':' + actual;
    if (key !== previous) {
      ms = cost(); previous = key;
      await new Promise(resolve => setTimeout(resolve, 0));
      window.__settle = [...(window.__settle || []), [low, actual, Math.round(ms)]];
    }
    if (ms < limit) break;
  }
  frames = 0; tick = 0; slow = quick = 0;
}
// While walking the resolution follows the frame rate, slowly: each change costs a moment, so it takes a few seconds of evidence.
function tuneResolution(now) {
  if (!window.__ready) return;
  frames++;
  if (!tick) { tick = now; return; }
  if (now - tick < 1000) return;
  fps = (frames * 1000) / (now - tick); frames = 0; tick = now;
  const el = $('fps'); if (el) el.textContent = Math.round(fps) + ' fps';
  if (qs.has('shot') || document.hidden) return;
  const max = Math.min(window.devicePixelRatio, Q.maxRatio), min = floorRatio();
  slow = fps < 38 ? slow + 1 : 0; quick = fps > 57 ? quick + 1 : 0;
  if (slow >= 3 && ratio > min) { setRatio(Math.max(min, ratio - 0.15)); slow = 0; } else if (slow >= 6 && fps < 28 && qKey === 'auto' && Q !== QUALITY.low && Q !== QUALITY.lite) { dropToLow(); slow = 0; }
  if (quick >= 8 && ratio < max) { setRatio(Math.min(max, ratio + 0.15)); quick = 0; }
}

// Centre a sun shadow window on the viewer. The centre is snapped to whole texels of the map measured
// across the sun's rays (not on the ground), so shadow edges stay put when the window moves.
const shadowX = new THREE.Vector3(), shadowY = new THREE.Vector3(), shadowUp = new THREE.Vector3(0, 1, 0);
function aimShadow(light, half, size, step) {
  const cam = light.shadow.camera;
  if (cam.right !== half) {
    Object.assign(cam, { left: -half, right: half, top: half, bottom: -half, near: 10, far: 2200 });
    cam.updateProjectionMatrix(); light.userData.at = null;
  }
  shadowX.crossVectors(shadowUp, sunDir).normalize(); shadowY.crossVectors(sunDir, shadowX);
  const texel = (half * 2) / size, snap = Math.ceil(step / texel) * texel;
  const px = Math.round((camera.position.x * shadowX.x + camera.position.z * shadowX.z) / snap) * snap;
  const py = Math.round((camera.position.x * shadowY.x + camera.position.z * shadowY.z) / snap) * snap;
  const at = px + ',' + py;
  if (!shadowDirty && light.userData.at === at) return;
  light.userData.at = at;
  light.target.position.copy(shadowX).multiplyScalar(px).addScaledVector(shadowY, py);
  light.position.copy(light.target.position).addScaledVector(sunDir, 1100);
  light.shadow.needsUpdate = true;
}

const clock = new THREE.Clock();
const st = new THREE.Vector3();
function frame(now) {
  const dt = Math.min(0.05, clock.getDelta());
  touch.update();
  if (now > restAt && !$('boot')) document.body.classList.add('quiet');
  const indoor = interiors?.frame(dt, now);
  const darkness = timeKey === 'night' ? 1 : timeKey === 'evening' ? .23+.77*dusk : 0;
  if (indoor) {
    sound.update(dt,camera,player,true,wet,darkness,null);
    if (indoor === 'idle') frames = tick = 0;
    else { saveSnapshot(renderer.domElement); tuneResolution(now); }
    return;
  }
  if (!games?.inGame) move(dt);
  games?.update(now, dt);
  const playing = window.__ready && !$('boot') && !menu.open && !document.hidden;
  if (playing) {
    elapsed += dt;
    if (wet && flowing && timeKey === 'evening' && dusk < 1) {
      sunset += dt;
      if (sunset > skyTime + .35) {
        skyTime = sunset;
        dusk = THREE.MathUtils.smoothstep(sunset, 20, 260);
        if (dusk > 0) applyTime('evening', dusk === 1);
      }
    }
  }
  const rainy = wet && timeKey === 'evening' && dusk > 0.35;
  wetClock(wet && timeKey === 'evening', elapsed, dusk);
  contactShading.reflectWet(rainy && Q !== QUALITY.lite, Q === QUALITY.low);
  garden.visible = wet;
  if (wet) wildlife(elapsed,camera,darkness);
  const passing = life.update(playing ? dt : 0,camera.position,wet);
  sound.update(dt,camera,player,false,wet,darkness,passing);
  if (games?.inGame) student.hideTag(); else student.follow(dt, wet && prefs.motion === 'on');
  updateBackdrop(camera, height(camera.position.x, camera.position.z));
  tuneResolution(now);
  // Shadows: everything that casts one is static, so a sun map is redrawn only when the viewer has
  // moved far enough for its snapped window to shift, or the sun changed.
  const extent = Math.ceil(THREE.MathUtils.lerp(180, 360, THREE.MathUtils.smoothstep(camera.position.y, 2, 220)) / 16) * 16;
  aimShadow(sun, extent, Q.shadow, Q.shadowStep);
  if (sunNear.visible) aimShadow(sunNear, Math.min(170, 48 + Math.ceil(Math.max(0, camera.position.y - 8) / 12) * 16), 2048, 5);
  shadowDirty = false;
  stars.position.copy(camera.position); atmosphere.update(now); atmosphere.setIndoors(!atmosphere.sky.visible);
  if (Q === QUALITY.lite) skipTiny(scene, camera.position);
  updatePlantLOD(camera.position, now, 2.8 / Math.max(scene.fog.density, 0.0001));
  updateGroundCover(camera, now); updateSprigs(camera, now);
  updateForest(camera, now, scene, lighting);
  for (const t of areas.mod('garden').waterTextures) t.offset.y += dt * 0.55;
  contactShading.render();
  saveSnapshot(renderer.domElement);
  if (!games?.inGame) student.restore();
  drawMap(); hud(now);
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; if (!interiors?.inside) camera.fov = outdoorFov(); camera.updateProjectionMatrix();
  setRatio(ratio);
});
window.__where = () => { const p = camera.position; return { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10, mode: player.mode, outsideWall: pip(p.x, p.z, data.boundary) ? 0 : Math.round(distToPoly(p.x, p.z, data.boundary) * 10) / 10 }; };
window.__go = (x, y, z, yaw, pitch) => { camera.position.set(x, y, z); player.yaw = THREE.MathUtils.degToRad(yaw); player.pitch = THREE.MathUtils.degToRad(pitch); };
window.__time = chooseTime;
window.__TIMES = TIMES; window.__AIR = AIR; window.THREE = THREE;
window.__scene = scene; window.__camera = camera; window.__renderer = renderer; window.__sun = sun;
// for tools/walls.mjs: walk without drawing. step() returns the eye position
window.__walk = { slide, floorAt, stuck, ground: (x, z) => height(x, z) + stairHeight(x, z), blocked: (x, z) => blocked(x, z, height(x, z) + 1.7), start(x, z, yaw, mode) { keys.clear(); camera.position.set(x, height(x, z) + stairHeight(x, z) + 1.7, z); player.yaw = yaw; player.pitch = 0; player.vel.set(0, 0, 0); player.mode = mode; player.feet = null; }, step(dt) { keys.add('KeyW'); move(dt); keys.clear(); return camera.position.toArray(); } };
window.__quality = applyQuality; window.__contact = contactShading; window.__ratio = setRatio; window.__frame = (t) => frame(t);
// GPU-synchronised frame cost in ms (median and best of n), for tools/bench.mjs
window.__bench = (n = 20) => {
  const gl = renderer.getContext(), px = new Uint8Array(4), t = [];
  for (let i = 0; i < n + 3; i++) {
    const a = performance.now(); frame(a); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    if (i > 2) t.push(performance.now() - a);
  }
  t.sort((a, b) => a - b);
  return { median: +t[n >> 1].toFixed(1), best: +t[0].toFixed(1) };
};
window.__info = () => ({ fps: Math.round(fps), ratio, tris: renderer.info.render.triangles, calls: renderer.info.render.calls, trees: treePopulation });
init().catch((e) => { console.error(e); const l = $('log'); if (l) l.innerHTML = `<li class="now err">Failed to load: ${e.message}</li>`; });
