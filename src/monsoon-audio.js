// The campus after rain, synthesized on the spot: every sound is shaped noise or a sine, so there is nothing to
// download and nothing that loops audibly. There is no music.
//
//   const sound = createSoundscape();
//   sound.unlock()                      from a click or key press (browsers start audio only then)
//   sound.setEnabled(on)                the mute switch; may be called before unlock()
//   sound.update(dt, camera, player, indoor, wet, dusk, buggyPosition)      once a frame, after movement
//
// dusk 0..1 trades birds for crickets, so pass 1 at night. While indoors the camera is in the room's own
// coordinates: the campus is then heard, muffled, from the last place you stood outside.
import { plantedTrees } from './plants.js';
import { bbox, outsideBox, pip, polyArea } from './geo.js';
import { floorAt } from './solid.js';
import { acadLocal } from './academic-doors.js';
import { LAWN_CENTRE } from './academic-grounds.js';
import { WALK, RUN } from './buggy.js';

const FOUNTAIN = LAWN_CENTRE, GATE_ROAD = [-55, -407];
const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (x, a, b) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const between = (a, b) => a + Math.random() * (b - a);

// ------------------------------------------------------------------ underfoot
// body: [Hz, level] of the heel's thud. scuff: [Hz, Q, level, seconds] of the sole. splash: the film of water
// thrown up when wet. squelch: soft ground giving way when wet.
const SURFACES = {
  asphalt: { body: [92, 0.20], scuff: [1500, 0.7, 0.13, 0.060], splash: 0.085, squelch: 0 },
  stone:   { body: [128, 0.22], scuff: [2300, 0.9, 0.12, 0.042], splash: 0.075, squelch: 0 },
  soil:    { body: [74, 0.24], scuff: [820, 0.6, 0.15, 0.090], splash: 0.025, squelch: 0.11 },
  grass:   { body: [62, 0.15], scuff: [3100, 0.5, 0.075, 0.130], splash: 0.030, squelch: 0.075 },
  leaves:  { body: [66, 0.16], scuff: [4200, 0.5, 0.13, 0.150], splash: 0.020, squelch: 0.055 },
  tile:    { body: [150, 0.17], scuff: [2700, 1.1, 0.075, 0.034], splash: 0, squelch: 0 },
};

/** What is underfoot anywhere on campus, and how leafy it is there, read from the survey the scene was built from. */
function surveyGround({ data, trees }) {
  const CELL = 8, key = (i, j) => i * 8192 + j, cell = (v) => Math.floor(v / CELL);
  const roads = new Map(), trunks = new Map();
  const file = (map, k, item) => { const l = map.get(k); if (l) l.push(item); else map.set(k, [item]); };
  for (const r of data.roads) {
    if (r.garden) continue;                       // redrawn as the slab paths of the Central Lawns
    const kind = r.kind === 'foot' ? 'stone' : r.kind === 'path' || r.kind === 'track' ? 'soil' : 'asphalt';
    const half = (r.kind === 'service' ? 5.6 : r.w || 3) / 2 + 0.15;
    for (let i = r.closed ? 0 : 1; i < r.pts.length; i++) {
      const [ax, az] = r.pts[(i || r.pts.length) - 1], [bx, bz] = r.pts[i], seg = { ax, az, dx: bx - ax, dz: bz - az, half, kind };
      for (let a = cell(Math.min(ax, bx) - half); a <= cell(Math.max(ax, bx) + half); a++)
        for (let c = cell(Math.min(az, bz) - half); c <= cell(Math.max(az, bz) + half); c++) file(roads, key(a, c), seg);
    }
  }
  const soft = { grass: 'grass', park: 'grass', parking: 'asphalt', track: 'soil' };
  const areas = data.areas.filter((a) => a.pts?.length > 2 && a.kind !== 'water').map((a) => ({
    // small pitches are the hard courts
    pts: a.pts, box: bbox(a.pts), kind: a.kind === 'pitch' ? (Math.abs(polyArea(a.pts)) < 1400 ? 'stone' : 'grass') : soft[a.kind] || 'stone',
  }));
  for (const t of trees) if (t.species !== 'scrub') file(trunks, key(cell(t.x), cell(t.z)), t);

  function around(x, z) {
    let count = 0, near = Infinity;
    for (let a = cell(x) - 1; a <= cell(x) + 1; a++) for (let c = cell(z) - 1; c <= cell(z) + 1; c++) {
      const l = trunks.get(key(a, c)); if (!l) continue;
      count += l.length;
      for (const t of l) near = Math.min(near, Math.hypot(t.x - x, t.z - z));
    }
    return { leafy: clamp(count / 13), near };
  }
  function under(x, z, feet) {
    // the Central Lawns and the slab paths round the fountain (academic-grounds.js)
    const [u, v] = acadLocal(x, z);
    if (u > -283.2 && u < -209.6 && v > -119 && v < -45.6) {
      const a = Math.abs(u + 244.4), b = Math.abs(v + 81.5);
      return (a > 1 && a < 3.2) || (b > 1 && b < 3.2) || (u > -213 && u < -211 && v > -98 && v < -67) ? 'stone' : 'grass';
    }
    let best = null, reach = 1;
    for (const s of roads.get(key(cell(x), cell(z))) || []) {
      const t = clamp(((x - s.ax) * s.dx + (z - s.az) * s.dz) / (s.dx * s.dx + s.dz * s.dz || 1));
      const d = Math.hypot(x - s.ax - s.dx * t, z - s.az - s.dz * t) / s.half;
      if (d < reach) { reach = d; best = s.kind; }
    }
    if (best) return best;
    for (const a of areas) if (!outsideBox(x, z, a.box, 0) && pip(x, z, a.pts)) return a.kind;
    // steps, plinths, porches and decks
    if (feet != null && floorAt(x, z, feet, -Infinity, 0.12) > feet - 0.12) return 'stone';
    return around(x, z).near < 3.4 ? 'leaves' : 'soil';
  }
  return { around, under };
}

// ------------------------------------------------------------------- material
/** Pink noise whose end is cross-faded into its start, so the repeat has no seam. */
function pinkNoise(ctx, seconds) {
  const n = Math.floor(seconds * ctx.sampleRate), fade = Math.floor(0.25 * ctx.sampleRate), buffer = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const raw = new Float32Array(n + fade);
    let a = 0, b = 0, d = 0;
    for (let i = -4000; i < raw.length; i++) {      // the negative run settles the filters
      const w = Math.random() * 2 - 1;
      a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; d = 0.57 * d + w * 1.0526913;
      if (i >= 0) raw[i] = (a + b + d + w * 0.1848) * 0.16;
    }
    const out = buffer.getChannelData(c);
    out.set(raw.subarray(0, n));
    for (let i = 0; i < fade; i++) { const t = i / fade * Math.PI / 2; out[i] = raw[i] * Math.sin(t) + raw[n + i] * Math.cos(t); }
  }
  return buffer;
}
/** Water falling into water is mostly small bubbles ringing: hundreds of short sines that rise as they die. */
function bubbles(ctx, seconds, perSecond) {
  const rate = ctx.sampleRate, n = Math.floor(seconds * rate), buffer = ctx.createBuffer(2, n, rate);
  const L = buffer.getChannelData(0), R = buffer.getChannelData(1);
  for (let k = 0; k < seconds * perSecond; k++) {
    const f = 420 * 2 ** (Math.random() ** 1.3 * 3.1), len = between(0.012, 0.05) * (900 / f) ** 0.35, count = Math.floor(len * 4 * rate);
    const start = Math.floor(Math.random() * n), level = 0.16 * Math.random() ** 2 + 0.015, side = between(0.25, 0.75), rise = between(0.4, 2.4);
    let phase = 0;
    for (let i = 0; i < count; i++) {
      const t = i / rate, at = (start + i) % n;     // wraps, so this repeat is seamless too
      phase += TAU * f * (1 + rise * t) / rate;
      const s = Math.sin(phase) * level * Math.exp(-t / len) * Math.min(1, i / 24);
      L[at] += s * (1 - side); R[at] += s * side;
    }
  }
  return buffer;
}
/** A few crickets, each with its own pitch, pulse and pauses. */
function crickets(ctx, seconds) {
  const rate = ctx.sampleRate, n = Math.floor(seconds * rate), buffer = ctx.createBuffer(2, n, rate);
  const L = buffer.getChannelData(0), R = buffer.getChannelData(1);
  for (const [f, period, pulses, gap, level, side] of [[4150, 0.86, 3, 0.041, 0.5, 0.2], [4620, 1.13, 4, 0.034, 0.36, 0.82], [5230, 0.47, 2, 0.028, 0.16, 0.55]]) {
    for (let t0 = Math.random() * 0.4; t0 < seconds - 0.4; t0 += period * between(0.94, 1.1)) {
      if (Math.random() < 0.16) continue;
      for (let p = 0; p < pulses; p++) {
        const start = Math.floor((t0 + p * gap) * rate), count = Math.floor(gap * 0.72 * rate);
        for (let i = 0; i < count && start + i < n; i++) {
          const s = Math.sin(TAU * f * i / rate) * Math.sin(Math.PI * i / count) ** 2 * level * (0.7 + 0.3 * p / pulses);
          L[start + i] += s * (1 - side); R[start + i] += s * side;
        }
      }
    }
  }
  return buffer;
}
function roomEcho(ctx, seconds) {
  const n = Math.floor(seconds * ctx.sampleRate), buffer = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const out = buffer.getChannelData(c); let low = 0;
    for (let i = 0; i < n; i++) {                    // the tail grows duller as it fades
      const t = i / n; low += (Math.random() * 2 - 1 - low) * mix(0.62, 0.12, t);
      out[i] = low * Math.exp(-6.2 * t) * Math.min(1, i / 60);
    }
  }
  return buffer;
}

// -------------------------------------------------------------------- the rig
function createRig(ctx) {
  const chain = (...nodes) => { for (let i = 1; i < nodes.length; i++) nodes[i - 1].connect(nodes[i]); return nodes[0]; };
  const gain = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const filter = (type, f, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const pan = (v = 0) => { const p = ctx.createStereoPanner(); p.pan.value = v; return p; };
  // glide a parameter; unchanged goals are not queued again
  const ease = (param, to, tau = 0.12) => {
    if (param.goal !== undefined && Math.abs(param.goal - to) <= Math.abs(to) * 0.004 + 1e-6) return;
    param.goal = to; param.setTargetAtTime(to, ctx.currentTime, tau);
  };

  const master = gain(0), limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -14; limiter.ratio.value = 5; limiter.attack.value = 0.004; limiter.release.value = 0.22;
  chain(master, limiter, ctx.destination);
  // everything outdoors passes one filter, which closes when you step inside
  const world = gain(1), walls = filter('lowpass', 18000, 0.4); chain(world, walls, master);
  const body = gain(1), send = gain(0), echo = ctx.createConvolver();
  echo.buffer = roomEcho(ctx, 0.75); body.connect(master); chain(body, send, echo, master);

  const pink = pinkNoise(ctx, 7);
  const loop = (buffer, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random() * buffer.duration); return s; };

  // Looping layers. Each `level` is driven by update().
  const layer = (source, ...rest) => { const level = gain(0); chain(source, ...rest, level, world); return level.gain; };
  const leafTone = filter('bandpass', 2600, 0.45), airTone = filter('lowpass', 260, 0.5);
  const leaves = layer(loop(pink), leafTone), air = layer(loop(pink, 0.5), airTone);
  const insects = layer(loop(crickets(ctx, 11)));
  const hush = gain(0); chain(loop(pink, 0.45), filter('lowpass', 190, 0.5), hush, master);      // the still air of a room

  /** A sound with a place on campus: level, dullness and side are set from the listener by put(). */
  const placed = (...inputs) => {
    const level = gain(0), dull = filter('lowpass', 16000, 0.3), side = pan(); chain(level, dull, side, world);
    for (const i of inputs) i.connect(level);
    return (volume, tone, across, tau = 0.12) => { ease(level.gain, volume, tau); ease(dull.frequency, tone, tau); ease(side.pan, across, tau); };
  };
  const spill = gain(0.5), sheet = gain(0.34), plink = gain(0.95);
  chain(loop(pink, 0.9), filter('bandpass', 1050, 0.6), spill); chain(loop(pink, 1.15), filter('highpass', 3300, 0.5), sheet);
  loop(bubbles(ctx, 6, 95)).connect(plink);
  const fountain = placed(spill, sheet, plink);
  const rumble = gain(1.25), tyres = gain(0.42);
  chain(loop(pink, 0.6), filter('lowpass', 240, 0.5), rumble); chain(loop(pink), filter('bandpass', 780, 0.5), tyres);
  const traffic = placed(rumble, tyres);

  /** An electric buggy: motor whine, the tread's singing note, and the hiss of a wet road. */
  function buggy() {
    const motor = ctx.createOscillator(), over = ctx.createOscillator(), whine = gain(0), hum = gain(0.32), tread = filter('bandpass', 500, 7), sing = gain(0), hissTone = filter('bandpass', 2100, 0.6), hiss = gain(0);
    motor.type = 'triangle'; over.type = 'sine'; motor.connect(whine); chain(over, hum, whine); motor.start(); over.start();
    const noise = loop(pink, 1.05); chain(noise, tread, sing); chain(noise, hissTone, hiss);
    const put = placed(whine, sing, hiss);
    return (speed, volume, tone, across, wet, doppler = 1) => {
      const v = clamp(Math.abs(speed) / 19), f = (62 + 520 * v) * doppler;
      ease(motor.frequency, f, 0.06); ease(over.frequency, f * 3.02, 0.06); ease(whine.gain, 0.10 * Math.sqrt(v) * (1 - 0.35 * v), 0.09);
      ease(tread.frequency, (260 + 1150 * v) * doppler, 0.07); ease(sing.gain, 1.5 * v, 0.09);
      ease(hissTone.frequency, (1500 + 1900 * v) * doppler, 0.09); ease(hiss.gain, v * (wet ? 1.15 : 0.32), 0.09);
      put(volume, tone, across, 0.07);
    };
  }

  // One-shots: sources free themselves when they end.
  /** A breath of filtered noise with a fast attack. */
  function burst(out, at, type, f, q, level, seconds, bend = 1) {
    if (level < 0.0005) return;
    const s = ctx.createBufferSource(), tone = filter(type, f, q), env = gain(0);
    s.buffer = pink; tone.frequency.setValueAtTime(f, at); tone.frequency.exponentialRampToValueAtTime(clamp(f * bend, 40, 16000), at + seconds);
    env.gain.setValueAtTime(0, at); env.gain.linearRampToValueAtTime(level * 5, at + Math.min(0.012, seconds * 0.2)); env.gain.setTargetAtTime(0, at + seconds * 0.22, seconds * 0.27);
    chain(s, tone, env, out); s.start(at, Math.random() * 6); s.stop(at + seconds * 2.2);
  }
  /** A sung or struck note: pitch goes through `path`, spread evenly over its length. */
  function note(out, at, path, level, seconds, struck = false, type = 'sine') {
    const o = ctx.createOscillator(), env = gain(0); o.type = type;
    o.frequency.setValueAtTime(path[0], at); path.slice(1).forEach((f, i) => o.frequency.exponentialRampToValueAtTime(f, at + seconds * (i + 1) / (path.length - 1)));
    env.gain.setValueAtTime(0, at);
    if (struck) { env.gain.linearRampToValueAtTime(level, at + 0.003); env.gain.setTargetAtTime(0, at + 0.004, seconds * 0.24); }
    else { env.gain.linearRampToValueAtTime(level, at + seconds * 0.28); env.gain.linearRampToValueAtTime(level * 0.75, at + seconds * 0.65); env.gain.linearRampToValueAtTime(0, at + seconds); }
    chain(o, env, out); o.start(at); o.stop(at + seconds * (struck ? 1.6 : 1) + 0.02);
  }
  /** Somewhere out there, for as long as a call lasts. */
  const spot = (across, tone, bus = world) => { const g = filter('lowpass', tone, 0.3); chain(g, pan(across), bus); return g; };

  return { ctx, master, world, walls, body, send, hush, leaves, leafTone, air, airTone, insects, fountain, traffic, own: buggy(), passing: buggy(), burst, note, spot, ease };
}

// --------------------------------------------------------------------- voices
// Calls heard around Hyderabad: bulbul, koel, tailorbird, and an owlet once the light goes.
const BIRDS = {
  bulbul(rig, out, at, g) {
    const f = between(1750, 2150);
    for (const [t, a, b, c, s] of [[0, 1, 1.32, 1.12, 0.11], [0.15, 1.42, 1.18, 1.3, 0.09], [0.28, 1.05, 1.5, 1.22, 0.15], [0.47, 1.25, 0.96, 0.92, 0.13]]) if (Math.random() < 0.9) rig.note(out, at + t, [f * a, f * b, f * c], g, s);
  },
  koel(rig, out, at, g) {
    const n = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) { const k = 1 + i * 0.055, t = at + i * 0.92; rig.note(out, t, [690 * k, 780 * k], g * (0.35 + 0.5 * i / n), 0.13); rig.note(out, t + 0.16, [860 * k, 1290 * k, 1240 * k], g * (0.55 + 0.6 * i / n), 0.36); }
  },
  tailorbird(rig, out, at, g) {
    const f = between(3300, 3900), n = 6 + Math.floor(Math.random() * 7);
    for (let i = 0; i < n; i++) rig.note(out, at + i * 0.165, [f, f * 1.24, f * 0.82], g * 0.55 * Math.sin(Math.PI * (i + 1) / (n + 1)) ** 0.4, 0.07);
  },
  owlet(rig, out, at, g) {
    for (let i = 0; i < 5; i++) rig.note(out, at + i * 0.21, [1180, 1480, 960], g * 0.4 * (0.5 + i * 0.12), 0.13, false, 'triangle');
  },
};

/** One shoe: the heel lands, then the ball of the foot, a little later the slower you walk. */
function footstep(rig, name, run, wet, side, weight = 1) {
  const m = SURFACES[name], at = rig.ctx.currentTime + 0.004, vary = between(0.88, 1.13), force = weight * mix(0.72, 1.15, run) * between(0.82, 1.08);
  const out = rig.spot(side * 0.1, 15000, rig.body), [hz, q, level, len] = m.scuff, toe = mix(0.095, 0.045, run), damp = wet ? 0.72 : 1;
  rig.note(out, at, [m.body[0] * vary * 1.5, m.body[0] * vary * 0.72], m.body[1] * force, 0.085, true);
  rig.burst(out, at, 'bandpass', hz * vary * damp, q, level * force * 0.8, len, 0.72);
  rig.burst(out, at + toe, 'bandpass', hz * vary * 1.22 * damp, q, level * force * 0.55, len * 1.15, 0.8);
  if (name === 'leaves' || name === 'soil') for (let i = 0; i < 3; i++) rig.burst(out, at + Math.random() * 0.12, 'highpass', between(2600, 5200), 0.8, level * force * (wet ? 0.10 : 0.26), 0.018);
  if (!wet) return;
  rig.burst(out, at + 0.008, 'highpass', 2900 * vary, 0.6, m.splash * force, 0.11, 1.35);
  if (m.squelch) rig.burst(out, at + toe * 1.5, 'bandpass', 420 * vary, 2.4, m.squelch * force, 0.1, 2.3);      // the lift of the shoe
  if (m.splash > 0.05 && Math.random() < 0.55) { const f = between(900, 1900); rig.note(out, at + between(0.02, 0.09), [f, f * 1.3], 0.022 * force, 0.05, true); }
}

export function createSoundscape() {
  let rig = null, gesture = false, enabled = true, timer = 0, land = null;
  let t = Math.random() * 500, tick = 0, leafy = 0.3, indoors = null;
  let nextBird = 4, nextDrip = 1, nextHorn = 35;
  let stride = 0.5, foot = 1, hopping = false, cartSpeed = 0;
  const ear = { x: 0, y: 1.7, z: 0, yaw: 0 }, last = { x: NaN, z: NaN };
  const pass = { x: 0, z: 0, d: 0, speed: 0, closing: 0, seen: false };

  // ---- on, off, hidden: the context is suspended whenever nothing should be heard
  const audible = () => gesture && enabled && !document.hidden;
  function sync() {
    clearTimeout(timer);
    if (audible()) {
      if (!rig) {
        const Context = window.AudioContext || window.webkitAudioContext; if (!Context) return;
        try { rig = createRig(new Context({ latencyHint: 'interactive' })); } catch (e) { console.warn('Sound is unavailable', e); gesture = false; return; }
        window.__sound = rig.ctx;
      }
      last.x = NaN; pass.seen = false;            // time away is not distance walked
      rig.ctx.resume().catch(() => {});
      rig.ease(rig.master.gain, 0.85, 0.35);
    } else if (rig) {
      rig.ease(rig.master.gain, 0, 0.04);
      timer = setTimeout(() => { if (!audible()) rig.ctx.suspend().catch(() => {}); }, 220);
    }
  }
  document.addEventListener('visibilitychange', sync);

  /** Where a point on campus is heard: distance, side (-1..1) and how dull the air makes it. */
  function hear(x, z, y = 1) {
    const dx = x - ear.x, dz = z - ear.z, flat = Math.hypot(dx, dz) || 1e-3, d = Math.hypot(flat, y - ear.y);
    const right = (dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / flat, ahead = (-dx * Math.sin(ear.yaw) - dz * Math.cos(ear.yaw)) / flat;
    return { d, across: right * 0.85 * clamp(d / 4), tone: 16000 / (1 + d / 34) * (ahead < 0 ? 1 + ahead * 0.35 : 1) };
  }

  function steps(dt, camera, player, indoor, wet) {
    const { x, z } = camera.position, gone = Number.isNaN(last.x) ? 0 : Math.hypot(x - last.x, z - last.z);
    last.x = x; last.z = z;
    const onFoot = (player.mode === 'person' || indoor) && !player.cart;
    if (!onFoot || dt <= 0) { stride = 0.5; hopping = false; return; }
    // Ground really covered, so a wall stops the footsteps. Outdoors the swing of the third-person
    // camera is not walking: the walker's own velocity caps it. Anything faster is an arrival.
    const pace = Math.min(gone / dt, indoor ? Infinity : Math.hypot(player.vel?.x || 0, player.vel?.z || 0) * 1.3);
    const surface = () => indoor ? 'tile' : land?.under(x, z, player.feet) || 'asphalt', run = smooth(pace, WALK, RUN), damp = wet && !indoor;
    const air = !indoor && player.hop > 0.01;
    if (air !== hopping) {
      hopping = air;
      if (air) footstep(rig, surface(), 0.3, damp, foot, 0.55);
      else { footstep(rig, surface(), 1, damp, -1, 0.95); footstep(rig, surface(), 0.8, damp, 1, 0.7); stride = 0; }
    }
    if (air || pace > 11) return;
    if (pace < 0.22) { stride = 0.55; return; }      // the first step comes soon after setting off
    stride += pace * dt * (4.4 - run * 1.6) / Math.PI;      // in time with the student's legs (student.js)
    if (stride < 1) return;
    stride %= 1; foot = -foot;
    footstep(rig, surface(), run, damp, foot);
  }

  function traffic(dt, player, indoor, wet, buggyPosition) {
    const own = player.cart && !indoor ? player.cart.speed || 0 : 0;
    cartSpeed += (own - cartSpeed) * (1 - Math.exp(-dt * 12));
    rig.own(cartSpeed, player.cart && !indoor ? 0.34 : 0, 9000, 0, wet);
    if (!buggyPosition) { pass.seen = false; pass.speed *= Math.exp(-dt * 5); rig.passing(pass.speed, 0, 4000, 0, wet); return; }
    const { x, y, z } = buggyPosition, at = hear(x, z, y + 0.5);
    if (pass.seen && dt > 0) {
      const v = Math.hypot(x - pass.x, z - pass.z) / dt, k = 1 - Math.exp(-dt * 9);
      if (v < 40) { pass.speed += (v - pass.speed) * k; pass.closing += (clamp((at.d - pass.d) / dt, -28, 28) - pass.closing) * k; }
    } else { pass.speed = pass.closing = 0; }
    Object.assign(pass, { x, z, d: at.d, seen: true });
    // exaggerated a little: at buggy speeds the true Doppler shift is barely a semitone
    rig.passing(pass.speed, 0.62 / (1 + (at.d / 7) ** 1.7), at.tone, at.across, wet, clamp(1 - pass.closing * 1.7 / 343, 0.8, 1.2));
  }

  function ambience(player, indoor, wet, dusk) {
    const { ease } = rig, high = smooth(ear.y, 6, 130), low = 1 - high;
    if (indoor !== indoors) {
      const tau = indoors === null ? 0.02 : 0.28; indoors = indoor;
      ease(rig.world.gain, indoor ? 0.24 : 1, tau); ease(rig.walls.frequency, indoor ? 430 : 18000, tau);
      ease(rig.send.gain, indoor ? 0.34 : 0, tau); ease(rig.hush.gain, indoor ? 0.10 : 0, tau * 2);
    }
    // gusts: slow swells that never line up, with a finer flutter in the leaves
    const swell = 0.5 + 0.27 * Math.sin(t * 0.23) + 0.16 * Math.sin(t * 0.61 + 1.3) + 0.07 * Math.sin(t * 1.7 + 4), gust = clamp(swell) ** 1.6;
    const near = land?.around(ear.x, ear.z).leafy ?? 0.3; leafy += (near - leafy) * 0.08;
    const rush = player.mode === 'fly' && !indoor ? smooth(player.vel?.length?.() || 0, 8, 110) : 0;
    ease(rig.leaves, (0.012 + 0.125 * leafy) * (0.22 + gust) * (1 - 0.85 * high), 0.4); ease(rig.leafTone.frequency, 1900 + 1900 * gust, 0.5);
    ease(rig.air, 0.07 + 0.13 * gust + 0.26 * high + 0.5 * rush, 0.35); ease(rig.airTone.frequency, 190 + 170 * gust + 260 * high + 700 * rush, 0.35);
    ease(rig.insects, (0.0035 + 0.030 * smooth(dusk, 0.1, 0.95)) * (0.35 + 0.65 * leafy) * low * (wet ? 1 : 0.85), 0.8);

    const f = hear(...FOUNTAIN, 1.2); rig.fountain(f.d > 130 ? 0 : 0.62 / (1 + (f.d / 5.5) ** 1.75), f.tone, f.across);
    const g = hear(...GATE_ROAD), lull = 0.62 + 0.24 * Math.sin(t * 0.17 + 2) + 0.14 * Math.sin(t * 0.39);
    rig.traffic(0.30 * lull / (1 + (g.d / 85) ** 1.5), Math.min(g.tone, 2600), g.across * 0.8, 0.5);
    return { gate: g, low };
  }

  function events(dt, indoor, wet, dusk) {
    nextBird -= dt; nextDrip -= dt; nextHorn -= dt;
    const at = rig.ctx.currentTime + 0.03, low = 1 - smooth(ear.y, 12, 110), across = () => between(-0.85, 0.85);
    if (nextBird < 0) {
      const day = 1 - smooth(dusk, 0.45, 0.95);
      nextBird = between(5, 15) / (0.35 + 0.65 * Math.max(day, 0.25)) / (0.6 + 0.6 * leafy);
      const call = day < 0.12 ? (Math.random() < 0.3 ? 'owlet' : null) : Math.random() < day + 0.25 ? ['bulbul', 'bulbul', 'tailorbird', 'koel'][Math.floor(Math.random() * 4)] : null;
      if (call && low > 0.05) { const d = between(0.25, 1); BIRDS[call](rig, rig.spot(across(), 7500 - 4300 * d), at, 0.055 * low * mix(1, 0.32, d)); }
    }
    if (nextDrip < 0) {      // the last of the rain, off leaves and ledges
      nextDrip = wet ? between(0.12, 1.5) / (0.4 + leafy) : 2;
      if (wet && low > 0.3) {
        const out = rig.spot(across(), between(3500, 9000)), f = between(700, 2300), g = 0.028 * Math.random() ** 1.5 * low + 0.003;
        if (Math.random() < 0.45) rig.note(out, at, [f, f * between(1.15, 1.6)], g, between(0.05, 0.1), true);
        else rig.burst(out, at, 'bandpass', f * 1.5, 1.6, g * 1.2, 0.022);
      }
    }
    if (nextHorn < 0) {      // someone on the highway, a long way off
      nextHorn = between(45, 130);
      const g = hear(...GATE_ROAD), level = 0.020 / (1 + (g.d / 130) ** 2);
      if (level > 0.0015 && !indoor) { const out = rig.spot(g.across * 0.8, 1100), n = Math.random() < 0.5 ? 1 : 2; for (let i = 0; i < n; i++) for (const f of [415, 522]) rig.note(out, at + i * 0.34, [f, f], level, n > 1 ? 0.2 : 0.42, false, 'triangle'); }
    }
  }

  return {
    unlock() { gesture = true; sync(); },
    setEnabled(on) { if (enabled === !!on) return; enabled = !!on; sync(); },
    update(dt, camera, player, indoor = false, wet = false, dusk = 0, buggyPosition = null) {
      if (!rig || !audible() || rig.ctx.state !== 'running') return;
      indoor = !!indoor; wet = !!wet; dusk = clamp(+dusk || 0); t += dt;
      if (!land) { const planted = plantedTrees(); if (planted) land = surveyGround(planted); }
      if (indoor !== indoors) last.x = NaN;      // room and campus coordinates do not compare
      if (!indoor) { const p = camera.position; ear.x = p.x; ear.y = p.y; ear.z = p.z; ear.yaw = player.yaw; }
      steps(dt, camera, player, indoor, wet);
      traffic(dt, player, indoor, wet, buggyPosition);
      events(dt, indoor, wet, dusk);
      tick -= dt;
      if (tick <= 0 || indoor !== indoors) { tick = 0.06; ambience(player, indoor, wet, dusk); }
    },
  };
}
