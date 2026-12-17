import * as THREE from 'three';
import { prepareMarineDrive } from './marine-drive-layout.js';
import { buildMarineDrive } from './marine-drive.js';
import { createAtmosphere, bakeLamps, AIR } from './atmosphere.js';
import { buildBuildings } from './buildings.js';
import { makeHeight, buildGround, buildRoads, buildAreas, buildRocks, buildLamps, buildGate, buildBoundaryWall, GATE, prepareGate } from './world.js';
import { buildTrees, updatePlantLOD, foliageGlow, setTreeRanges } from './plants.js';
import { setDetailScale } from './detailed-trees.js';
import { prepareRoundabout, buildRoundabout, RB } from './roundabout.js';
import { prepareGarden, buildGarden, GARDEN, waterTextures } from './garden.js';
import { prepareHostels, buildHostels, stairHeight } from './hostels.js';
import { MARINE_LAWNS } from './marine-drive-layout.js';
import { prepareNab, buildNab, NAB_RECT } from './nab.js';
import { prepareSports, buildSports, FIELD, TRACK } from './sports.js';
import { preparePool, buildPool } from './pool.js';
import { prepareAcademicWalk, buildAcademicWalk } from './academic-walk.js';
import { textSprite } from './textures.js';
import { pip, centroid, distToPoly } from './geo.js';
import { createContactShading } from './contact-shading.js';
import { prepareGroundDetail, buildGroundCover, updateGroundCover } from './ground-detail.js';
import { buildForest, updateForest, forestView, setForestDetail } from './forest.js';
import { configureForestZones, forestAtmosphereDistance } from './forest-zone.js';
import { prepareBikeParks, buildBikeParks } from './bikepark.js';
import { assetLabels } from './labels.js';
import { prepareTown, buildTown } from './town.js';
import { createMenu, settingsPane } from './ui.js';
import { buildSurroundings } from './surroundings.js';
import { cullOutside, clampToBarrier, buildBackdrop, updateBackdrop } from './barrier.js';
import { createInteriors } from './interiors/index.js';
import { SUN } from './sun.js';
import { buildSolids, slide, floorAt, roofAt, clearSpot, stuck, STEP, HOP } from './solid.js';
import { warmTextures } from './interiors/warm.js';
import { buildSprigs, updateSprigs, setSprigRange } from './flora/sprigs.js';

const qs = new URLSearchParams(location.search);
// Development only: Vite reloads the page on every saved file. The view is remembered per tab, so a
// reload puts you back where you were and skips the title screen; real visitors always start at the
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

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: qs.has('shot') });
renderer.debug.checkShaderErrors = import.meta.env.DEV;      // reading the logs stalls the page until each shader is built
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.3, 12000);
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

const env = { nightEmissive: [], nightVisible: [] };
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
function applyTime(key) {
  timeKey = key;
  const t = TIMES[key];
  const el = THREE.MathUtils.degToRad(t.el), az = THREE.MathUtils.degToRad(t.az);
  sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
  stars.visible = !!t.night;
  scene.background = null;
  atmosphere.apply(t, sunDir);
  sun.color.set(t.col); sun.intensity = t.int;
  shadowDirty = true;
  scene.fog.color.set(t.fog); scene.fog.density = t.dens;
  renderer.toneMappingExposure = t.exp;
  scene.environmentIntensity = t.envI;
  for (const m of nightMats) m.emissiveIntensity = t.win;
  for (const e of env.nightEmissive) e.mat.emissiveIntensity = t.lamps ? e.on : 0;
  for (const o of env.nightVisible) o.visible = t.lamps && !o.userData.baked;
  for (const o of env.nightOnly || []) o.visible = !!t.night;
  foliageGlow.value = t.glow;
  contactShading.setNight(!!t.night); contactShading.setGrade(...t.grade); contactShading.setBloom(...t.bloom);
  syncUI();
}

// --------------------------------------------------------------- build world
const PLACES = [
  ['Main Gate', GATE.x, GATE.z, 20, 46, 7],
  ['Marine Drive', -20, -250, 10, 120, 22],
  ['Academic Blocks', -150, -150, 70, 190, 60],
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
let height = () => 0, footprints = [], labelSprites = [], named = [], data = null;
let treePopulation = null;

// Every visit starts on foot in the inbound carriageway just outside the main gate, facing the campus.
function startAtGate() {
  const ex = Math.cos(GATE.ang), ez = Math.sin(GATE.ang);      // along the gate beam
  const ox = Math.sin(GATE.ang), oz = -Math.cos(GATE.ang);     // outward, away from the campus
  const x = GATE.x + ex * 6.3 + ox * 10, z = GATE.z + ez * 6.3 + oz * 10;      // in line with the open half of the gate, so that walking straight on leads in
  camera.position.set(x, height(x, z) + 1.7, z);
  player.yaw = Math.atan2(ox, oz); player.pitch = -0.02;
  setMode('fly');
}

function goTo(p) {
  if (p[0] === 'Main Gate') { startAtGate(); return; }
  if (p[0].endsWith('Boundary Woods')) {
    camera.position.set(p[1], p[5], p[2]);
    player.yaw = THREE.MathUtils.degToRad(p[3]); player.pitch = -0.02;
    setMode('walk'); return;
  }
  if (p[0] === 'Woodland Trail') {
    camera.position.set(forestView.x, forestView.y, forestView.z);
    player.yaw = THREE.MathUtils.degToRad(forestView.yaw);
    player.pitch = THREE.MathUtils.degToRad(forestView.pitch);
    setMode('walk'); return;
  }
  const [, tx, tz, bearing, dist, h] = p;
  const b = THREE.MathUtils.degToRad(bearing);
  camera.position.set(tx + Math.sin(b) * dist, h, tz - Math.cos(b) * dist);
  [camera.position.x, camera.position.z] = clampToBarrier(camera.position.x, camera.position.z);
  const dx = tx - camera.position.x, dz = tz - camera.position.z;
  player.yaw = Math.atan2(-dx, -dz);
  player.pitch = -Math.atan2(h - 6, Math.hypot(dx, dz)) * 0.9;
  if (player.mode === 'walk' && h > 12) setMode('fly');
}
function setMode(m) {
  player.mode = m;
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
  bakeLamps(lamps, [MAP.x0 - 40, MAP.z0 - 160, MAP.x1 + 40, MAP.z1 + 40]);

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
  await stage('Compiling shaders', 14);
  updateForest(camera, performance.now(), scene, TIMES[timeKey]); updateGroundCover(camera.position, 0); updateSprigs(camera, 0);      // the models near the gate are made on demand: make them now
  camera.updateMatrixWorld();
  contactShading.compile();
  const ready = () => renderer.info.programs.reduce((n, p) => n + (p.isReady() ? 1 : 0), 0);
  for (let n = 0, all; ;) {
    all = renderer.info.programs.length; n = ready();
    progress(n / all, `Compiling shaders (${n} of ${all})`);
    if (n >= all) break;
    await wait(60);
  }
  await stage('Sending the campus to the graphics card', 6);
  const groups = scene.children.filter((o) => !o.isLight && !o.isLightProbe && o !== sun.target && o !== sunNear.target), was = groups.map((o) => o.visible);
  groups.forEach((o) => { o.visible = false; });
  for (let i = 0, t = performance.now(); i < groups.length; i++) {
    const g = groups[i], undo = [];
    g.traverse((o) => { undo.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; if (o.isLOD) o.autoUpdate = false; });      // a LOD would hide its far-away detail again
    shadowDirty = true; sun.shadow.needsUpdate = true; sunNear.shadow.needsUpdate = true;
    contactShading.render();
    for (const [o, v, c] of undo) { o.visible = v; o.frustumCulled = c; if (o.isLOD) o.autoUpdate = true; }
    g.visible = false;
    if (performance.now() - t > 120) { progress((i + 1) / groups.length); await wait(0); t = performance.now(); }
  }
  groups.forEach((o, i) => { o.visible = was[i]; });
  shadowDirty = true;
}

async function init() {
  warmTextures();                // on other processor cores, while this one builds the campus
  await stage('Downloading the campus survey', 0.5);
  data = await (await fetch('campus.json')).json();
  await stage('Surveying ' + data.areas.length + ' grounds, gardens and courts', 1);
  // the mapped guard booths are replaced by the modelled gate
  data.buildings = data.buildings.filter((b) => { const c = centroid(b.outer); return !(b.kind === 'kiosk' && Math.hypot(c[0] - GATE.x, c[1] - GATE.z) < 26); });
  prepareGate(data);
  prepareBikeParks(data);
  prepareRoundabout(data);
  prepareMarineDrive(data);
  configureForestZones(data, GATE);
  prepareGroundDetail(data, RB, GATE);
  prepareGarden(data);
  // the Rock Garden models its own lawn and planting, so it is not one of the formal Marine Drive lawns
  for (let i = MARINE_LAWNS.length - 1; i >= 0; i--) { const c = centroid(MARINE_LAWNS[i]); if (GARDEN.poly && pip(c[0], c[1], GARDEN.poly)) MARINE_LAWNS.splice(i, 1); }
  prepareHostels(data);
  prepareTown(data);
  prepareSports(data);
  preparePool(data);
  prepareAcademicWalk();
  prepareNab(data);
  await stage('Clearing everything beyond the walls', 0.1);
  cullOutside(data);
  await stage('Shaping the terrain', 1.4);
  height = makeHeight(data.boundary);
  buildGround(data, scene, height, GARDEN.poly, FIELD, TRACK.cut, NAB_RECT);
  await stage('Paving ' + data.roads.length + ' roads and footpaths', 0.6);
  buildRoads(data, scene, height);
  await stage('Raising ' + data.buildings.length + ' buildings', 2.5);
  const B = buildBuildings(data, scene);
  footprints = B.footprints; nightMats = B.nightMats;
  await stage('Laying lawns, pitches and car parks', 0.2);
  const A = buildAreas(data, scene, env, height);
  await stage('Planting trees', 1);
  const trees = buildTrees(data, scene, height);
  treePopulation = { original: trees.original, added: trees.added, total: trees.count };
  await stage('Growing the woodland', 3.8);
  await buildForest(scene, height, trees.forestTrees, trees.forestOriginals, renderer);
  await stage('Placing ' + data.rocks.length + ' boulders and wiring the street lamps', 0.8);
  buildRocks(data, scene, height);
  buildLamps(data, scene, env);
  await stage('Building the main gate and roundabout', 0.3);
  buildGate(data, scene);
  buildRoundabout(scene, env);
  await stage('Lining Marine Drive with palms', 0.3);
  buildMarineDrive(scene);
  await stage('Landscaping the Rock Garden', 2.1);
  buildGarden(scene, height, env);
  await stage('Detailing the hostels', 0.2);
  buildHostels(scene, data, height, env);
  await stage('Marking out the sports fields', 2.5);
  buildSports(scene, height, env);
  buildPool(scene, height, env);
  await stage('Finishing the academic blocks', 1.8);
  buildAcademicWalk(scene, height, env);
  buildNab(scene, height, env);
  await stage('Walling the campus and roofing the bike sheds', 2.4);
  buildBoundaryWall(data, scene, height);
  buildBikeParks(data, scene, height);
  buildBackdrop(scene, data, height);
  buildSurroundings(scene, data, env);
  await stage('Scattering grass and ground cover', 0.7);
  buildGroundCover(scene, height, data);
  footprints.push(...buildTown(scene, data, height, env).footprints);
  buildSprigs(scene);
  await stage('Naming every place', 1.5);
  await document.fonts.load('600 40px Satoshi').catch(() => {});

  // labels
  const all = [...B.labels, ...data.labels.map((l) => ({ name: l.name, at: [l.at[0], 26, l.at[1]], major: true })), ...A.places.map((p) => ({ ...p, major: false })),
    { name: 'Main Gate', at: [GATE.x, 14, GATE.z], major: true },
    ...assetLabels(data, { heightOf: B.heightOf, height, gate: GATE })];
  const seen = new Set();
  for (const l of all) {
    if (!l.name || seen.has(l.name)) continue; seen.add(l.name);
    l.tier = l.tier || (l.major ? 'major' : 'minor');
    const s = textSprite(l.name, { size: l.tier === 'detail' ? 30 : l.major ? 44 : 36 });
    s.position.set(...l.at); s.userData = l;
    contactShading.overlay.add(s); labelSprites.push(s); named.push(l);
  }

  lightTheLamps();
  buildUI();
  window.__solids = buildSolids(scene, footprints);
  applyQuality(qs.get('q') || (() => { try { return localStorage.getItem('bits-quality'); } catch (e) { return null; } })() || 'auto');
  applyTime(timeKey);
  const start = qs.has('place') && PLACES.find((p) => p[0] === qs.get('place'));
  if (start) goTo(start);
  else if (devView) { camera.position.set(devView.x, devView.y, devView.z); player.yaw = devView.yaw; player.pitch = devView.pitch; setMode(devView.mode); }
  else startAtGate();
  if (qs.has('shot')) setMode('fly');        // screenshot tools place the camera freely (tools/shot.mjs)
  if (qs.has('pos')) {
    const [x, y, z] = qs.get('pos').split(',').map(Number); camera.position.set(x, y, z);
    player.yaw = THREE.MathUtils.degToRad(+(qs.get('yaw') || 0)); player.pitch = THREE.MathUtils.degToRad(+(qs.get('pitch') || 0));
  }
  if (qs.get('mode') === 'walk') setMode('walk');
  if (qs.has('ui')) document.body.classList.add('noui');
  $('stats').textContent = `${data.buildings.length} buildings · ${trees.count.toLocaleString()} trees · ${data.roads.length} road segments`;
  await warmUp();
  await settle();
  await stage('Ready', 0);
  $('bar').style.transitionDuration = '200ms'; $('bar').style.transform = 'scaleX(1)'; $('pct').textContent = '100%';
  $('boot').classList.add('ready');
  if (qs.has('shot') || devView) $('boot').remove();
  if (devView?.menu) menu.setOpen(true, devView.menu);
  renderer.setAnimationLoop(frame);
  window.__labels = () => named.map((l) => ({ name: l.name, tier: l.tier, at: l.at.map((v) => Math.round(v)) }));
  window.__ready = true;
}

// ------------------------------------------------------------------ controls
const keys = new Set();
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || !menu) return;
  const boot = $('boot');
  if (boot) { if (e.code === 'Enter' && boot.classList.contains('ready')) boot.remove(); return; }   // title screen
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
  if (e.code === 'KeyF') setMode(player.mode === 'fly' ? 'walk' : 'fly');
  if (e.code === 'KeyT') applyTime({ day: 'evening', evening: 'night', night: 'day' }[timeKey]);
  if (e.code === 'KeyL') setPref('labels', { shift: 'always', always: 'off', off: 'shift' }[prefs.labels]);
  if (e.code === 'KeyM') menu.setOpen(true, 'map');
  if (e.code === 'KeyH') document.body.classList.toggle('noui');
  if (e.code === 'KeyG') applyQuality({ auto: 'high', high: 'medium', medium: 'low', low: 'auto' }[qKey]);
  if (e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.key === 'Shift') lastHud = 0; });
addEventListener('blur', () => keys.clear());
let dragging = false;

// UI preferences, remembered per browser
const PREFS_KEY = 'bits-ui';
const prefs = { labels: 'shift', labelDetail: 'all', minimap: 'open', fps: 'off' };
try { Object.assign(prefs, JSON.parse(localStorage.getItem(PREFS_KEY)) || {}); } catch (e) { /* private mode */ }
if (qs.has('labels')) prefs.labels = qs.get('labels');      // e.g. ?labels=always for screenshots
function setPref(k, v) {
  prefs[k] = v;
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) { /* private mode */ }
  applyPrefs();
}
function applyPrefs() {
  $('mapWrap').classList.toggle('min', prefs.minimap === 'min');
  $('mapMin').textContent = prefs.minimap === 'min' ? '+' : '–';
  $('mapMin').title = prefs.minimap === 'min' ? 'Show map' : 'Minimise map';
  $('fps').hidden = prefs.fps !== 'on';
  $('labelHint').hidden = prefs.labels !== 'shift';
  lastHud = 0; syncUI();
}
let menu = null, settings = null, interiors = null;
const syncUI = () => settings?.sync();
const cv = renderer.domElement;
cv.addEventListener('mousedown', () => { dragging = true; });
addEventListener('mouseup', () => { dragging = false; });
cv.addEventListener('dblclick', () => cv.requestPointerLock?.());
addEventListener('mousemove', (e) => {
  if (!(dragging || document.pointerLockElement === cv)) return;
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
// touch: one finger looks, two fingers move forward
let lastTouch = null;
cv.addEventListener('touchstart', (e) => { lastTouch = e.touches[0]; }, { passive: true });
cv.addEventListener('touchmove', (e) => {
  const t = e.touches[0];
  if (lastTouch) { player.yaw -= (t.clientX - lastTouch.clientX) * 0.004; player.pitch = THREE.MathUtils.clamp(player.pitch - (t.clientY - lastTouch.clientY) * 0.004, -1.5, 1.5); }
  lastTouch = t;
  if (e.touches.length > 1) keys.add('KeyW');
}, { passive: true });
cv.addEventListener('touchend', () => { lastTouch = null; keys.delete('KeyW'); });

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
  const walk = player.mode === 'walk';
  const fast = keys.has('ShiftLeft') || keys.has('ShiftRight');
  const alt = Math.max(0, camera.position.y - height(camera.position.x, camera.position.z));
  const speed = walk ? (fast ? 16 : 5.5) : (fast ? 150 : 38) * (1 + alt / 220);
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
  if (!walk) {
    // fly along the view direction for forward/back
    const f3 = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(player.pitch, player.yaw, 0, 'YXZ'));
    const fAmt = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const rAmt = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    tmp.copy(f3).multiplyScalar(fAmt).addScaledVector(right, rAmt);
    if (keys.has('Space') || keys.has('KeyE')) tmp.y += 0.8;
    if (keys.has('KeyQ') || keys.has('KeyC')) tmp.y -= 0.8;
  }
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
function drawMap() {
  const c = $('map'); if (!c.offsetParent) return;   // minimised and not in the menu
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
function buildUI() {
  mapBase = drawMapBase();
  const c = $('map'); c.width = 1220; c.height = 1020;
  c.addEventListener('click', (e) => {
    const r = c.getBoundingClientRect();
    const x = MAP.x0 + ((e.clientX - r.left) / r.width) * (MAP.x1 - MAP.x0), z = MAP.z0 + ((e.clientY - r.top) / r.height) * (MAP.z1 - MAP.z0);
    [camera.position.x, camera.position.z] = clampToBarrier(x, z);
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
  $('enter').onclick = () => { $('boot').remove(); };

  interiors = createInteriors({ renderer, camera, player, keys, qs, blocked, setMode, scene, buildings: data.buildings, quality: () => Q, time: () => timeKey,
    ground: (x, z) => height(x, z) + stairHeight(x, z), closeMenu: () => menu.setOpen(false), refresh: () => { lastHud = 0; } });
  menu = createMenu();
  // one map canvas: it moves into the Map pane while that pane is open, and back to the corner after
  menu.onChange((open, pane) => {
    (open && pane === 'map' ? $('bigSlot') : $('miniSlot')).appendChild(c);
    $('mapWrap').classList.toggle('away', open && pane === 'map');
    if (open) { keys.clear(); dragging = false; document.exitPointerLock?.(); }
  });
  for (const b of ul.children) b.addEventListener('click', () => menu.setOpen(false));
  $('menuBtn').onclick = () => menu.setOpen(true);
  $('mapMin').onclick = () => setPref('minimap', prefs.minimap === 'min' ? 'open' : 'min');
  settings = settingsPane($('settings'), [
    { label: 'Labels', hint: 'Hold Shift to show them, or keep them on', options: [['shift', 'Hold Shift'], ['always', 'Always'], ['off', 'Off']], get: () => prefs.labels, set: (v) => setPref('labels', v) },
    { label: 'Label detail', hint: 'Small features (courts, lawns, stairs) appear up close', options: [['all', 'Everything'], ['main', 'Main places only']], get: () => prefs.labelDetail, set: (v) => setPref('labelDetail', v) },
    { label: 'Minimap', options: [['open', 'Shown'], ['min', 'Minimised']], get: () => prefs.minimap, set: (v) => setPref('minimap', v) },
    { label: 'Movement', options: [['fly', 'Fly'], ['walk', 'Walk']], get: () => player.mode, set: (v) => setMode(v) },
    { label: 'Time of day', options: Object.entries(TIMES).map(([k, t]) => [k, t.label]), get: () => timeKey, set: (v) => applyTime(v) },
    { label: 'Graphics quality', hint: 'Auto adjusts resolution to keep frames smooth', options: [['auto', 'Auto'], ...Object.entries(QUALITY).map(([k, q]) => [k, q.label])], get: () => qKey, set: (v) => applyQuality(v) },
    { label: 'Frame rate counter', options: [['on', 'On'], ['off', 'Off']], get: () => prefs.fps, set: (v) => setPref('fps', v) },
  ]);
  applyPrefs();
}

let lastHud = 0;
const LABEL_RANGE = { major: 480, minor: 150, detail: 110 };
function hud(now) {
  if (now - lastHud < 200) return; lastHud = now;
  let best = null, bd = 1e9;
  for (const l of named) {
    // small features only count when you're right next to them
    const d = Math.hypot(l.at[0] - camera.position.x, l.at[2] - camera.position.z) + (l.tier === 'detail' ? 40 : 0);
    if (d < bd) { bd = d; best = l; }
  }
  $('where').textContent = best && bd < 170 ? `Near ${best.name}` : pip(camera.position.x, camera.position.z, data.boundary) ? 'On campus' : 'Outside the campus';
  $('mapWhere').textContent = $('where').textContent;
  const on = prefs.labels === 'always' || (prefs.labels === 'shift' && (keys.has('ShiftLeft') || keys.has('ShiftRight')));
  for (const s of labelSprites) {
    const t = s.userData.tier;
    // small features: judged by ground distance so they still show when flying low over them
    const d = t === 'detail' ? (camera.position.y - s.position.y < 140 ? Math.hypot(s.position.x - camera.position.x, s.position.z - camera.position.z) : 1e9) : s.position.distanceTo(camera.position);
    s.visible = on && d < LABEL_RANGE[t] && (prefs.labelDetail === 'all' || t !== 'detail');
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
};
let Q = QUALITY.medium, qKey = 'auto', ratio = 1, shadowDirty = true;
function setRatio(r) {
  ratio = r; renderer.setPixelRatio(r); renderer.setSize(innerWidth, innerHeight); contactShading.resize(innerWidth, innerHeight);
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
  Q = QUALITY[qKey === 'auto' ? 'medium' : qKey];
  try { localStorage.setItem('bits-quality', qKey); } catch (e) { /* private mode */ }
  contactShading.setAO(Q.ao); contactShading.setSamples(Q.samples); contactShading.setFinish(!!Q.sharp);
  sunNear.visible = !!Q.sharp; smoothLeaves(true);
  if (sun.shadow.mapSize.x !== Q.shadow) { sun.shadow.mapSize.set(Q.shadow, Q.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  shadowDirty = true;
  setSprigRange({ high: 62, medium: 46, low: 26 }[Object.keys(QUALITY).find((k) => QUALITY[k] === Q)] || 46); setTreeRanges(Q.treeNear, Q.shell); setDetailScale(Q.detail, Q.treeShadows); setForestDetail(Q.forest, Q.treeShadows);
  setRatio(Math.min(window.devicePixelRatio, Q.maxRatio));
  syncUI();
}
// dynamic resolution: nudge the pixel ratio so frames stay near 50 fps; in auto mode fall
// back to the low preset if even the minimum resolution cannot keep up
let frames = 0, tick = 0, slow = 0, quick = 0, fps = 60;
const floorRatio = () => Math.min(window.devicePixelRatio, Q.maxRatio, Q === QUALITY.low ? 1 : window.devicePixelRatio >= 2 ? 1.25 : 1);
// Everything that changes here can change without a new shader or a pause: samples, contact shading, reach, resolution.
function dropToLow() {
  Q = QUALITY.low; contactShading.setAO(false); contactShading.setSamples(0); setSprigRange(26); setTreeRanges(Q.treeNear, Q.shell); setDetailScale(Q.detail, false); setForestDetail(Q.forest, false); shadowDirty = true; syncUI();
}
/** Behind the loading screen: draw the first view at each level and start with the best one this computer runs smoothly. */
async function settle() {
  if (qKey !== 'auto' || qs.has('shot')) return;
  const gl = renderer.getContext(), px = new Uint8Array(4), cost = () => { const t = []; for (let i = 0; i < 7; i++) { const a = performance.now(); frame(a); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i > 1) t.push(performance.now() - a); } return t.sort((a, b) => a - b)[2]; };
  for (const [low, r, limit] of [[false, 1.5, 24], [false, 1.25, 26], [true, 1.25, 36], [true, 1]]) {
    if (low && Q !== QUALITY.low) dropToLow(); setRatio(Math.min(window.devicePixelRatio, r)); const ms = cost(); await new Promise((q) => setTimeout(q, 0)); window.__settle = [...(window.__settle || []), [low, r, Math.round(ms)]]; if (ms < limit) break;
  }
  frames = 0; tick = 0; slow = quick = 0;
}
// While walking the resolution follows the frame rate, slowly: each change costs a moment, so it takes a few seconds of evidence.
function tuneResolution(now) {
  frames++;
  if (!tick) { tick = now; return; }
  if (now - tick < 1000) return;
  fps = (frames * 1000) / (now - tick); frames = 0; tick = now;
  const el = $('fps'); if (el) el.textContent = Math.round(fps) + ' fps';
  if (qs.has('shot') || document.hidden) return;
  const max = Math.min(window.devicePixelRatio, Q.maxRatio), min = floorRatio();
  slow = fps < 38 ? slow + 1 : 0; quick = fps > 57 ? quick + 1 : 0;
  if (slow >= 3 && ratio > min) { setRatio(Math.max(min, ratio - 0.15)); slow = 0; } else if (slow >= 6 && fps < 28 && qKey === 'auto' && Q !== QUALITY.low) { dropToLow(); slow = 0; }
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
  if (interiors?.frame(dt, now)) { tuneResolution(now); return; }      // inside a room: the campus is not drawn
  move(dt);
  updateBackdrop(camera, height(camera.position.x, camera.position.z));
  tuneResolution(now);
  // Shadows: everything that casts one is static, so a sun map is redrawn only when the viewer has
  // moved far enough for its snapped window to shift, or the sun changed.
  const extent = Math.ceil(THREE.MathUtils.lerp(180, 360, THREE.MathUtils.smoothstep(camera.position.y, 2, 220)) / 16) * 16;
  aimShadow(sun, extent, Q.shadow, Q.shadowStep);
  if (sunNear.visible) aimShadow(sunNear, Math.min(170, 48 + Math.ceil(Math.max(0, camera.position.y - 8) / 12) * 16), 2048, 5);
  shadowDirty = false;
  stars.position.copy(camera.position); atmosphere.update(now); atmosphere.setIndoors(!atmosphere.sky.visible);
  updatePlantLOD(camera.position, now, 2.8 / Math.max(scene.fog.density, 0.0001));
  updateGroundCover(camera.position, now); updateSprigs(camera, now);
  updateForest(camera, now, scene, TIMES[timeKey]);
  for (const t of waterTextures) t.offset.y += dt * 0.55;
  contactShading.render();
  drawMap(); hud(now);
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  setRatio(ratio);
});
window.__where = () => { const p = camera.position; return { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10, mode: player.mode, outsideWall: pip(p.x, p.z, data.boundary) ? 0 : Math.round(distToPoly(p.x, p.z, data.boundary) * 10) / 10 }; };
window.__go = (x, y, z, yaw, pitch) => { camera.position.set(x, y, z); player.yaw = THREE.MathUtils.degToRad(yaw); player.pitch = THREE.MathUtils.degToRad(pitch); };
window.__time = applyTime;
window.__TIMES = TIMES; window.__AIR = AIR; window.THREE = THREE;
window.__scene = scene; window.__renderer = renderer; window.__sun = sun;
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
