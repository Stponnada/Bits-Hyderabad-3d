// Interiors: every file in ./rooms is a room. Rooms are built on first entry, kept for a few visits, and
// rendered in their own scene; the campus is not drawn or updated while you are inside.
//
// Room contract: export default { id, name, entrance: [x, z] | null, build({ THREE, env }) -> {
//   group, spawn: { x, y, z, yaw }, bounds: [minX, minZ, maxX, maxZ], colliders: [[minX, minZ, maxX, maxZ], ...],
//   links?: [{ at: [x, z], to: roomId, spawn? }] (doorways to other rooms), mirrorY?: height of the polished floor (0),
//   floorAt?(x, z) -> floor height (steps, tiers), exits?: [[x, z], ...] (default: the spawn point),
//   exposure? (multiplies the automatic one), probe? [x, y, z] (reflection capture point),
//   selfLit? (true: skip the light bake and AO; exposure is then exactly `exposure`, default 1; ACES tone mapping),
//   update?(t), dispose?() } }
// env = { time: 'day' | 'evening' | 'night', renderer }.
// `entrance` may have a third number: the compass-free yaw in degrees you face when leaving the door.
import * as THREE from 'three';
import { createContactShading } from '../contact-shading.js';
import { lightRoom, createMirror } from './bake.js';

const modules = import.meta.glob('./rooms/*.js', { eager: true, import: 'default' });
export const ROOMS = Object.values(modules).filter((r) => r && r.id && r.build).sort((a, b) => a.name.localeCompare(b.name));
export const roomById = (id) => ROOMS.find((r) => r.id === id);

const RADIUS = 0.22, EYE = 1.62, DOOR_RANGE = 6, KEEP = 3;

/** Builds, lights, draws and walks around rooms. Used by both the campus and interior.html. */
export function createStage({ renderer, camera, player, keys, quality = () => ({ ao: true, samples: 4 }), time = () => 'day', freeCamera = false }) {
  const built = new Map();
  let cur = null, post = null, size = '', qSeen = '';
  const mirror = createMirror(renderer), vel = new THREE.Vector3(), want = new THREE.Vector3();

  function load(id) {
    const def = roomById(id); if (!def) throw new Error('No room called ' + id);
    let r = built.get(id);
    if (!r) {
      const room = def.build({ THREE, env: { time: time(), renderer } }), scene = new THREE.Scene();
      scene.background = new THREE.Color('#0b0b0c'); scene.add(room.group);
      r = { def, room, scene, light: null, time: null };
    }
    built.delete(id); built.set(id, r);          // most recently used last
    for (const [k, o] of built) if (built.size > KEEP && o !== r) { drop(o); built.delete(k); }
    return r;
  }
  function drop(r) {
    r.room.dispose?.(); r.light?.dispose?.();
    r.scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); o.geometry?.dispose(); });
  }
  function relight() { cur.light?.dispose?.(); cur.light = cur.room.selfLit ? { exposure: 1 } : lightRoom(renderer, cur.scene, cur.room, time()); cur.time = time(); }

  // one set of screen buffers, belonging to the room you are in
  function fitPost(q) {
    if (!post || post.scene !== cur.scene) { post?.dispose(); post = createContactShading(renderer, cur.scene, camera); post.scene = cur.scene; size = ''; qSeen = ''; }
    const k = `${innerWidth}|${innerHeight}|${renderer.getPixelRatio()}`, qk = `${q.ao}|${q.samples}`;
    if (k !== size) { post.resize(innerWidth, innerHeight); size = k; }
    if (qk !== qSeen) { post.setAO(q.ao && !cur.room.selfLit); post.setSamples(q.samples); qSeen = qk; }
  }

  return {
    get room() { return cur; },
    /** Build the open room's shaders on the driver's own threads, so the first look round does not stall. */
    async prepare() {
      fitPost(quality()); camera.updateMatrixWorld(); post.compile();
      while (renderer.info.programs.some((p) => !p.isReady())) await new Promise((r) => setTimeout(r, 40));
    },
    open(id, spawn) {
      cur = load(id); if (!cur.light || cur.time !== time()) relight(); else cur.light.use?.();
      const s = spawn || cur.room.spawn; vel.set(0, 0, 0);
      camera.position.set(s.x, (s.y || 0) + EYE, s.z); player.yaw = s.yaw || 0; player.pitch = -0.04;
      return cur;
    },
    close() { cur = null; },
    nearExit() {
      const p = camera.position, e = cur.room.exits || [[cur.room.spawn.x, cur.room.spawn.z]];
      return e.some(([x, z]) => Math.hypot(p.x - x, p.z - z) < 2);
    },
    /** A doorway to another room within reach: room.links = [{ at: [x, z], to: id, spawn?: {x, y, z, yaw} }]. */
    nearLink() { const p = camera.position; return (cur.room.links || []).find((l) => roomById(l.to) && Math.hypot(p.x - l.at[0], p.z - l.at[1]) < (l.r || 1.8)); },
    frame(dt, now) {
      if (cur.time !== time()) relight();
      const { room } = cur, p = camera.position;
      want.set(0, 0, 0);
      const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0), s = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
      if (keys.has('ArrowLeft')) player.yaw += dt * 1.6;
      if (keys.has('ArrowRight')) player.yaw -= dt * 1.6;
      want.set(-Math.sin(player.yaw) * f + Math.cos(player.yaw) * s, 0, -Math.cos(player.yaw) * f - Math.sin(player.yaw) * s);
      if (want.lengthSq()) want.normalize().multiplyScalar(keys.has('ShiftLeft') || keys.has('ShiftRight') ? 4.6 : 2.4);
      vel.lerp(want, 1 - Math.exp(-dt * 11));
      const floor = (x, z) => (room.floorAt ? room.floorAt(x, z) : 0), B = room.bounds, y0 = floor(p.x, p.z);
      const hit = (x, z) => x < B[0] + RADIUS || x > B[2] - RADIUS || z < B[1] + RADIUS || z > B[3] - RADIUS || Math.abs(floor(x, z) - y0) > 0.5
        || room.colliders.some((c) => x > c[0] - RADIUS && x < c[2] + RADIUS && z > c[1] - RADIUS && z < c[3] + RADIUS);
      if (!freeCamera || vel.lengthSq() > 0.01) {
        const stuck = hit(p.x, p.z), nx = p.x + vel.x * dt, nz = p.z + vel.z * dt;       // never trap someone who starts inside a collider
        if (stuck || !hit(nx, p.z)) p.x = nx; else vel.x = 0;
        if (stuck || !hit(p.x, nz)) p.z = nz; else vel.z = 0;
        p.y = THREE.MathUtils.lerp(p.y, floor(p.x, p.z) + EYE, 1 - Math.exp(-dt * 10));
      }
      camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
      room.update?.(now / 1000);

      const q = quality(); fitPost(q);
      const e = renderer.toneMappingExposure;
      renderer.toneMappingExposure = (cur.light.exposure || 1) * (room.exposure || 1);
      if (!room.selfLit) { camera.updateMatrixWorld(); mirror.render(cur.scene, camera, room, renderer.toneMappingExposure, q.ao); }
      post.render();
      renderer.toneMappingExposure = e;
    },
  };
}

/** Campus side: door prompts, the menu tab, entering and leaving. `g` is main.js's handful of helpers. */
export function createInteriors(g) {
  const { camera, player, keys, qs } = g;
  const stage = createStage({ ...g, freeCamera: qs.has('shot') });
  const doors = ROOMS.filter((r) => r.entrance);
  let inside = false, back = null, near = null, busy = false, lastCheck = 0;

  const css = document.createElement('style');
  css.textContent = `#door{left:50%;bottom:12vh;transform:translateX(-50%);padding:12px 18px;font-weight:700;font-size:15px;display:flex;gap:12px;align-items:center;cursor:pointer;color:var(--ink);z-index:2}
#door[hidden]{display:none}body.inside #mapWrap,body.inside #labelHint{display:none}#veil{position:fixed;inset:0;background:#000;color:#fff;display:grid;place-items:center;font:600 18px Satoshi,system-ui,sans-serif;opacity:0;pointer-events:none;transition:opacity .25s;z-index:2}#veil.on{opacity:1}
#rooms{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px}#rooms button{text-align:left;cursor:pointer;border:1px solid var(--line);background:none;color:var(--ink);padding:18px;font:700 15px/1.2 var(--font)}#rooms button:hover{background:var(--ink);color:#000}`;
  document.head.appendChild(css);
  const prompt = document.createElement('button'); prompt.id = 'door'; prompt.className = 'panel'; prompt.hidden = true; document.body.appendChild(prompt);
  const veil = document.createElement('div'); veil.id = 'veil'; document.body.appendChild(veil);
  const say = (t) => { const h = t ? `<kbd>E</kbd> ${t}` : ''; if (prompt.dataset.h !== h) { prompt.dataset.h = h; prompt.innerHTML = h; } prompt.hidden = !t; };

  // menu tab, inserted before createMenu() reads the panes
  const pane = document.createElement('section'); pane.className = 'pane'; pane.dataset.pane = 'rooms'; pane.dataset.title = 'Interiors';
  pane.innerHTML = '<h2 class="caps">Step inside</h2><div id="rooms"></div>';
  document.querySelector('#menuBody [data-pane="places"]').after(pane);
  for (const r of doors) {
    const b = document.createElement('button'); b.textContent = r.name;
    b.onclick = () => { b.blur(); g.closeMenu(); enter(r.id); }; pane.lastChild.appendChild(b);
  }
  // Map clicks and the Locations list move the outdoor camera: step outside first.
  document.addEventListener('click', (e) => { if (inside && e.target.closest?.('#places, #map')) leave(); }, true);

  const fade = () => new Promise((r) => { veil.classList.add('on'); setTimeout(r, qs.has('shot') ? 0 : 270); });
  const menuOpen = () => !document.getElementById('menu').hidden || !!document.getElementById('boot');

  /** Where you stand outside a door: the entrance, or the nearest clear spot to it. */
  function doorstep(def) {
    const [x, z] = def.entrance, free = (a, c) => !g.blocked(a, c, g.ground(a, c) + 1.7);
    for (let r = 0; r < 40; r += 0.5) for (let k = 0; k < (r ? 24 : 1); k++) { const a = (k * Math.PI) / 12, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r; if (free(X, Z)) return [X, Z]; }
    return [x, z];
  }
  const steps = new Map();      // a door also opens from its doorstep, which can be metres from the door itself
  async function enter(id, spawn) {
    if (busy) return; busy = true;
    try {
      const was = inside ? back : { mode: player.mode, near: camera.near, far: camera.far, fov: camera.fov };
      say(''); await fade();
      camera.near = 0.04; camera.far = 160; camera.fov = 68; camera.updateProjectionMatrix();
      veil.textContent = 'Opening ' + (roomById(id)?.name || 'room') + '\u2026'; await new Promise((r) => setTimeout(r, 30));
      stage.open(id, spawn); await stage.prepare(); back = was; inside = true;
      document.body.classList.add('inside'); keys.clear();
      document.getElementById('where').textContent = stage.room.def.name;
    } catch (e) { console.error(e); } finally { busy = false; setTimeout(() => { veil.classList.remove('on'); veil.textContent = ''; }, 60); }
  }
  /** Step out of the same door, facing away from it. */
  function leave() {
    if (!inside) return;
    const def = stage.room.def; stage.close(); inside = false;
    Object.assign(camera, { near: back.near, far: back.far, fov: back.fov }); camera.updateProjectionMatrix();
    if (def.entrance) {
      const [x, z] = doorstep(def), dx = x - def.entrance[0], dz = z - def.entrance[1];
      camera.position.set(x, g.ground(x, z) + 1.7, z);
      player.yaw = def.entrance[2] != null ? THREE.MathUtils.degToRad(def.entrance[2]) : Math.hypot(dx, dz) > 0.3 ? Math.atan2(-dx, -dz) : player.yaw; player.pitch = -0.03;
    }
    player.vel.set(0, 0, 0); g.setMode(back.mode); document.body.classList.remove('inside'); keys.clear(); say(''); g.refresh?.();
  }
  async function exit() { if (busy) return; busy = true; await fade(); leave(); busy = false; setTimeout(() => veil.classList.remove('on'), 60); }

  const act = () => { if (inside) { const l = stage.nearLink(); if (l) enter(l.to, l.spawn); else if (stage.nearExit()) exit(); } else if (near) enter(near.id); };
  prompt.onclick = () => { act(); prompt.blur(); };
  addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || menuOpen() || e.repeat) return;
    if (e.code === 'KeyE' && (inside || near)) { e.stopImmediatePropagation(); act(); }
    else if (inside && e.code === 'KeyX') { e.stopImmediatePropagation(); exit(); }
    else if (inside && e.code === 'KeyF') e.stopImmediatePropagation();      // no flying indoors
  }, true);
  window.__room = (id) => (id ? enter(id) : leave());

  return {
    get inside() { return inside; }, enter, leave,
    /** Called at the top of the frame loop. True = the room was drawn, skip the campus. */
    frame(dt, now) {
      if (inside) {
        player.mode = 'walk'; stage.frame(dt, now);
        const l = stage.nearLink();
        say(busy ? '' : l ? `Go to ${roomById(l.to).name}` : stage.nearExit() ? `Leave ${stage.room.def.name}` : '');
        return true;
      }
      if (now - lastCheck > 150) {
        lastCheck = now; near = null;
        const p = camera.position;
        if (p.y - g.ground(p.x, p.z) < 7) { let d = DOOR_RANGE; for (const r of doors) { const st = steps.get(r) || steps.set(r, doorstep(r)).get(r), q = Math.min(Math.hypot(p.x - r.entrance[0], p.z - r.entrance[1]), Math.hypot(p.x - st[0], p.z - st[1])); if (q < d) { d = q; near = r; } } }
        say(near && !busy ? `Enter ${near.name}` : '');
      }
      return false;
    },
  };
}
