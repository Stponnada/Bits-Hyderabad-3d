// Interiors: every file in ./rooms is a room. Rooms are built on first entry, kept for a few visits, and
// rendered in their own scene; the campus is not drawn or updated while you are inside.
//
// Room contract: export default { id, name, entrance: [x, z] | null, build({ THREE, env }) -> {
//   group, spawn: { x, y, z, yaw }, bounds: [minX, minZ, maxX, maxZ], colliders: [[minX, minZ, maxX, maxZ], ...],
//   links?: [{ at: [x, z], to: roomId, spawn? }] (doorways to other rooms), mirrorY?: height of the polished floor (0),
//   floorAt?(x, z) -> floor height (steps, tiers), exits?: [[x, z], ...] (default: the spawn point),
//   exposure? (multiplies the automatic one), probe? [x, y, z] (reflection capture point),
//   selfLit? (true: skip the light bake and AO; exposure is then exactly `exposure`, default 1; ACES tone mapping),
//   update?(t, dt, camera) (return false when unchanged), dispose?() } }
// env = { time: 'day' | 'evening' | 'night', renderer }.
// `entrance` may have a third number: the compass-free yaw in degrees you face when leaving the door.
//
// Buildings (./buildings) are rooms too: corridors with a door to every room. Their ids are 'b:<id in campus.json>' and they
// add to the contract: hit(x, z) walker collision, place(spec) -> spawn, prompt(camera position, yaw), toggle(door), title,
// light(renderer, time) instead of the bake, update(t, dt, camera) and host, which the stage sets. A room module with
// `door: { side, at, w, box }` can stand behind one of those doors; list it in buildings/layouts.js.
import { snapshotWanted } from '../snapshot.js';
import { portalFocus, focus } from './doorway.js';
import * as THREE from 'three';
import { createContactShading } from '../contact-shading.js';
import { lightRoom, createMirror } from './bake.js';
import { buildBuilding, entrancesOf } from './buildings/building.js';
import { LAYOUTS } from './buildings/layouts.js';
import { buildEntrances } from './buildings/outside.js';
import { hostelWalls } from '../hostel-blocks.js';
import { warmTextures, warmHalls, warmLabs } from './warm.js';

export { warmTextures, buildBuilding };

const modules = import.meta.glob('./rooms/*.js', { eager: true, import: 'default' });
export const ROOMS = Object.values(modules).filter((r) => r && r.id && r.build).sort((a, b) => a.name.localeCompare(b.name));
const buildings = new Map();
let makeBuilding = buildBuilding;
export const roomById = (id) => buildings.get(id) || ROOMS.find((r) => r.id === id);
/** Make the buildings of campus.json available. clear(x, z): could someone stand outside here? Returns [{ def, ...entrances }]. */
export function addBuildings(list, clear) {
  const out = [];
  for (const b of list) {
    const e = entrancesOf(b, clear); if (!e) continue; const id = 'b:' + b.id;
    const def = { id, name: e.name, entrance: null, building: b, build: ({ env }) => makeBuilding(b, { ...env, clear, roomById }) };
    buildings.set(id, def); out.push({ def, ...e });
  }
  return out;
}

const RADIUS = 0.22, EYE = 1.62, DOOR_RANGE = 6, KEEP = 3;

/** Builds, lights, draws and walks around rooms. Used by both the campus and interior.html. */
export function createStage({ renderer, camera, player, keys, stick = { x: 0, y: 0, run: false }, quality = () => ({ ao: true, samples: 4 }), time = () => 'day', freeCamera = false }) {
  const built = new Map();
  let cur = null, post = null, size = '', qSeen = '', lastView = '';
  const projection = new THREE.Matrix4();
  const invalidate = () => { lastView = ''; };
  renderer.domElement.addEventListener('webglcontextrestored', invalidate);
  window.addEventListener('resize', invalidate);
  const mirror = createMirror(renderer), vel = new THREE.Vector3(), want = new THREE.Vector3();

  function load(id) {
    const def = roomById(id); if (!def) throw new Error('No room called ' + id);
    let r = built.get(id);
    if (!r) {
      const room = def.build({ THREE, env: { time: time(), renderer, roomById } }), scene = new THREE.Scene();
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
  function relight() { cur.light?.dispose?.(); cur.light = cur.room.light ? cur.room.light(renderer, time()) : cur.room.selfLit ? { exposure: 1 } : lightRoom(renderer, cur.scene, cur.room, time()); cur.time = time(); }

  // one set of screen buffers, belonging to the room you are in
  function fitPost(q) {
    if (!post || post.scene !== cur.scene) { post?.dispose(); post = createContactShading(renderer, cur.scene, camera); post.scene = cur.scene; size = ''; qSeen = ''; }
    const k = `${innerWidth}|${innerHeight}|${renderer.getPixelRatio()}`, qk = `${q.ao}|${q.samples}`;
    if (k !== size) { post.resize(innerWidth, innerHeight); size = k; }
    if (qk !== qSeen) { post.setAO(q.ao && !cur.room.selfLit); post.setSamples(q.samples); qSeen = qk; }
  }

  // compile part of the open room's shaders in the background (a room that arrives while you are walking)
  const compile = async (from) => { fitPost(quality()); camera.updateMatrixWorld(); post.compile(from); while (renderer.info.programs.some((p) => !p.isReady())) await new Promise((r) => setTimeout(r, 30)); };

  return {
    get room() { return cur; },
    /** Build the open room's shaders on the driver's own threads, so the first look round does not stall. */
    prepare: () => compile(),
    open(id, spawn) {
      invalidate(); cur = load(id); if (!cur.light || cur.time !== time()) relight(); else cur.light.use?.();
      if (cur.room.hit) cur.room.host = { compile };
      const s = cur.room.place ? cur.room.place(spawn) : spawn || cur.room.spawn; vel.set(0, 0, 0);
      camera.position.set(s.x, (s.y || 0) + EYE, s.z); player.yaw = s.yaw || 0; player.pitch = -0.04;
      return cur;
    },
    close() { cur = null; },
    /** Development: build the rooms again from their new versions. You stay where you stand; a room that fails is kept. */
    rebuild() {
      const old = [...built], was = cur, at = camera.position.clone(), { yaw, pitch } = player; built.clear();
      if (was) {
        try { this.open(was.def.id); } catch (e) { built.clear(); for (const [k, r] of old) built.set(k, r); cur = was; cur.light?.use?.(); throw e; }
        finally { camera.position.copy(at); Object.assign(player, { yaw, pitch }); }
      }
      for (const [, r] of old) drop(r);
    },
    // Pick once by the same rule for both the displayed prompt and the action.
    interaction() {
      const { room, def } = cur;
      if (room.prompt) return room.prompt(camera.position, player.yaw);
      let best = null, score = -Infinity;
      for (const l of room.links || []) {
        const target = roomById(l.to);
        if (!target && !l.outside) continue;
        const next = focus(camera.position, player.yaw, l.at, l.r || 1.8);
        if (next <= score) continue;
        score = next;
        best = l.outside ? { ...l, kind: 'exit', text: 'Step out to ' + l.outside }
          : { ...l, kind: 'link', text: 'Go to ' + target.name };
      }
      for (const at of room.exits || [[room.spawn.x, room.spawn.z]]) {
        const next = focus(camera.position, player.yaw, at, 2);
        if (next > score) { best = { kind: 'exit', text: 'Leave ' + def.name }; score = next; }
      }
      return best;
    },
    frame(dt, now) {
      if (cur.time !== time()) relight();
      const { room } = cur, p = camera.position;
      want.set(0, 0, 0);
      const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0), s = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
      if (keys.has('ArrowLeft')) player.yaw += dt * 1.6;
      if (keys.has('ArrowRight')) player.yaw -= dt * 1.6;
      want.set(-Math.sin(player.yaw) * f + Math.cos(player.yaw) * s, 0, -Math.cos(player.yaw) * f - Math.sin(player.yaw) * s);
      if (want.lengthSq()) want.normalize();
      want.x += -Math.sin(player.yaw) * stick.y + Math.cos(player.yaw) * stick.x; want.z += -Math.cos(player.yaw) * stick.y - Math.sin(player.yaw) * stick.x;
      want.clampLength(0, 1).multiplyScalar(keys.has('ShiftLeft') || keys.has('ShiftRight') || stick.run ? 4.6 : 2.4);
      vel.lerp(want, 1 - Math.exp(-dt * 11));
      const colliders = room.collidersAt ? room.collidersAt(p.y - EYE) : room.colliders;
      const floor = (x, z) => (room.floorAt ? room.floorAt(x, z, p.y - EYE) : 0), B = room.bounds, y0 = floor(p.x, p.z);
      const hit = room.hit ? (x, z) => room.hit(x, z) || Math.abs(floor(x, z) - y0) > 0.5 : (x, z) => x < B[0] + RADIUS || x > B[2] - RADIUS || z < B[1] + RADIUS || z > B[3] - RADIUS || Math.abs(floor(x, z) - y0) > 0.5
        || colliders.some((c) => x > c[0] - RADIUS && x < c[2] + RADIUS && z > c[1] - RADIUS && z < c[3] + RADIUS);
      if (!freeCamera || vel.lengthSq() > 0.01) {
        // someone who ends up inside a piece of furniture is set down beside it; nobody ever walks through a wall
        if (hit(p.x, p.z)) out: for (let r = 0.1; r < 3; r += 0.1) for (let k = 0; k < 20; k++) { const a = k * 0.31416, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; if (!hit(x, z)) { p.x = x; p.z = z; break out; } }
        const nx = p.x + vel.x * dt, nz = p.z + vel.z * dt;
        if (!hit(nx, p.z)) p.x = nx; else vel.x = 0;
        if (!hit(p.x, nz)) p.z = nz; else vel.z = 0;
        p.y = THREE.MathUtils.lerp(p.y, floor(p.x, p.z) + EYE, 1 - Math.exp(-dt * 10));
      }
      const dynamic = room.update && room.update(now / 1000, dt, camera) !== false;
      camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');

      const q = quality(); fitPost(q);
      // Keep input, collision and prompts live. Only reuse the composited
      // image if the room has no animation or explicitly reports no change.
      const view = [size, qSeen, cur.time, p.x, p.y, p.z, player.pitch, player.yaw, room.exposure].join('|');
      if (!dynamic && !snapshotWanted() && view === lastView && projection.equals(camera.projectionMatrix)) return false;
      lastView = view;
      projection.copy(camera.projectionMatrix);
      const e = renderer.toneMappingExposure;
      renderer.toneMappingExposure = (cur.light.exposure || 1) * (room.exposure || 1);
      if (!room.selfLit) { camera.updateMatrixWorld(); mirror.render(cur.scene, camera, room, renderer.toneMappingExposure, q.ao); }
      post.render();
      renderer.toneMappingExposure = e;
      return true;
    },
  };
}

/** Front doors the campus model already shows, as campus points. */
function porches(b) {
  const L = LAYOUTS[b.id], C = Math.cos(L?.angle || 0), S = Math.sin(L?.angle || 0), own = (L?.porch || []).map(([p, q]) => [p * C - q * S, p * S + q * C]);
  if (b.kind !== 'hostel') return own; const open = hostelWalls(b).opening, P = b.outer;
  return own.concat(P.flatMap((p, i) => { const q = P[(i + 1) % P.length], o = open?.(p, q); if (!o) return []; const t = (o[0] + o[1]) / 2 / Math.hypot(q[0] - p[0], q[1] - p[1]); return [[p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]]; }));
}

/** Campus side: door prompts, the menu tab, entering and leaving. `g` is main.js's handful of helpers. */
export function createInteriors(g) {
  const { camera, player, keys, qs } = g;
  const stage = createStage({ ...g, freeCamera: qs.has('shot') });
  const clear = (x, z) => !g.blocked(x, z, g.ground(x, z) + 1.7), blocks = addBuildings(g.buildings || [], clear);
  // rooms that stand behind a corridor door are reached through their building
  const housed = new Map(blocks.flatMap(({ def }) => (LAYOUTS[def.building.id]?.rooms || []).filter((r) => !r.end && !r.link).map((r) => [r.id, def.id])));
  const doors = ROOMS.filter((r) => r.entrance && !r.portals && !housed.has(r.id));
  const portals = ROOMS.flatMap(room => (room.portals || []).map(portal => ({ room, portal })));
  const fronts = blocks.flatMap(({ def, exits }) => { const out = LAYOUTS[def.building.id]?.outset, own = porches(def.building); return exits.map((e) => ({ def, e, outset: out, plain: !own.some((q) => Math.hypot(q[0] - e.wall[0], q[1] - e.wall[1]) < 6) })); });
  if (g.scene && fronts.length) g.scene.add(buildEntrances(fronts.filter((f) => f.plain), g.ground));
  let inside = false, back = null, near = null, busy = false, lastCheck = 0, from = null, title = '';

  const css = document.createElement('style');
  css.textContent = `#door{left:50%;bottom:12vh;transform:translateX(-50%);padding:12px 18px;border-radius:10px;background:rgba(6,10,18,.78);border-color:rgba(255,255,255,.3);font-weight:700;font-size:15px;display:flex;gap:12px;align-items:center;cursor:pointer;color:var(--ink);z-index:2}
#door[hidden]{display:none}body.inside #mapWrap,body.inside #labelHint{display:none}#veil{position:fixed;inset:0;background:#000;color:#fff;display:grid;place-items:center;font:600 18px Satoshi,system-ui,sans-serif;opacity:0;pointer-events:none;transition:opacity .25s;z-index:2}#veil.on{opacity:1}
#rooms{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px}#rooms button{text-align:left;cursor:pointer;border:1px solid var(--line);background:none;color:var(--ink);padding:18px;font:700 15px/1.2 var(--font)}#rooms button:hover{background:var(--ink);color:#000}`;
  document.head.appendChild(css);
  const prompt = document.createElement('button'); prompt.id = 'door'; prompt.className = 'panel'; prompt.hidden = true; document.body.appendChild(prompt);
  const veil = document.createElement('div'); veil.id = 'veil'; document.body.appendChild(veil);
  function say(text, waiting = false) {
    prompt.hidden = !text;
    if (!text || (prompt.dataset.label === text && prompt.disabled === waiting)) return;
    prompt.dataset.label = text;
    prompt.disabled = waiting;
    prompt.replaceChildren();
    if (!waiting) {
      const key = document.createElement('kbd');
      key.textContent = 'E';
      prompt.append(key);
    }
    prompt.append(text);
  }

  // menu tab, inserted before createMenu() reads the panes
  const pane = document.createElement('section'); pane.className = 'pane'; pane.dataset.pane = 'rooms'; pane.dataset.title = 'Interiors';
  pane.innerHTML = '<h2 class="caps">Step inside</h2><div id="rooms"></div>';
  document.querySelector('#menuBody [data-pane="places"]').after(pane);
  const entry = (name, go) => { const b = document.createElement('button'); b.textContent = name; b.onclick = () => { b.blur(); g.closeMenu(); from = null; go(); }; pane.lastChild.appendChild(b); };
  for (const id of Object.keys(LAYOUTS)) { const def = roomById('b:' + id); if (def) entry(def.name, () => enter(def.id)); }
  for (const r of ROOMS) if (r.entrance) entry(r.name, () => (housed.has(r.id) ? enter(housed.get(r.id), { room: r.id }) : enter(r.id)));
  // Standalone halls are still reached from their numbered building floor.
  // A menu visit uses the same return route as a visitor arriving on foot.
  for (const { def } of blocks) for (const route of LAYOUTS[def.building.id]?.rooms || []) {
    const room = route.link && roomById(route.id);
    if (!room || room.entrance) continue;
    entry(room.name, () => {
      from = { id: def.id, at: { room: route.id } };
      enter(room.id);
    });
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
  async function enter(id, spawn, portal) {
    if (busy) return; busy = true;
    try {
      g.dismissBuggy?.();
      const was = inside ? back : { mode: player.mode, near: camera.near, far: camera.far, fov: camera.fov };
      say(''); await fade();
      camera.near = 0.04; camera.far = 160; camera.fov = camera.aspect < 1 ? 80 : 68; camera.updateProjectionMatrix();
      veil.textContent = 'Opening ' + (roomById(id)?.name || 'room') + '\u2026'; await new Promise((r) => setTimeout(r, 30));
      await Promise.all([warmTextures(), roomById(id)?.building ? 0 : warmHalls()]); stage.open(id, spawn); if (housed.size && roomById(id)?.building?.id === 5372151) warmLabs(); await stage.prepare(); back = { ...was, portal }; inside = true;
      document.body.classList.add('inside'); keys.clear();
      title = '';
    } catch (e) { console.error(e); } finally { busy = false; setTimeout(() => { veil.classList.remove('on'); veil.textContent = ''; }, 60); }
  }
  /** Step out of the same door, facing away from it. */
  function leave(out) {
    if (!inside) return;
    const def = stage.room.def;
    out ||= back.portal || def.portals?.[0];
    stage.close(); inside = false; from = null; near = null; lastCheck = 0;
    Object.assign(camera, { near: back.near, far: back.far, fov: back.fov }); camera.updateProjectionMatrix();
    if (out?.out) { const [x, z] = out.outside ? doorstep({ entrance: out.out }) : out.out, [dx, dz] = out.dir; camera.position.set(x, g.ground(x, z) + 1.7, z); player.yaw = Math.atan2(-dx, -dz); player.pitch = -0.03; }
    else if (def.building) { const e = fronts.find((f) => f.def === def); if (e) { const [x, z] = e.e.out; camera.position.set(x, g.ground(x, z) + 1.7, z); player.yaw = Math.atan2(-e.e.dir[0], -e.e.dir[1]); } }
    else if (def.entrance) {
      const [x, z] = doorstep(def), dx = x - def.entrance[0], dz = z - def.entrance[1];
      camera.position.set(x, g.ground(x, z) + 1.7, z);
      player.yaw = def.entrance[2] != null ? THREE.MathUtils.degToRad(def.entrance[2]) : Math.hypot(dx, dz) > 0.3 ? Math.atan2(-dx, -dz) : player.yaw; player.pitch = -0.03;
    }
    player.feet = null; player.vel.set(0, 0, 0); g.setMode(back.mode); document.body.classList.remove('inside'); keys.clear(); say(''); g.refresh?.();
  }
  async function exit(out) { if (busy) return; if (!out && from) { const f = from; from = null; enter(f.id, f.at); return; } busy = true; await fade(); leave(out); busy = false; setTimeout(() => veil.classList.remove('on'), 60); }

  /** Use what the prompt offers inside a building. */
  function use() {
    const o = stage.interaction(); if (!o || busy) return;
    if (o.kind === 'door') stage.room.room.toggle(o.door); else if (o.kind === 'exit') exit(o.portal || (o.out ? o : undefined));
    else if (o.kind === 'link') { from = o.back && !roomById(o.to)?.building ? { id: stage.room.def.id, at: o.back } : null; enter(o.to, o.spawn); }
  }
  function act() {
    if (busy) return;
    if (inside) { use(); return; }
    if (!near || player.cart) return;
    from = null;
    if (near.portal) enter(near.room.id, near.portal.spawn, near.portal);
    else if (near.def) enter(near.def.id, { campus: near.e.wall }, near.e);
    else enter(near.id);
  }
  g.renderer.domElement.addEventListener('click', () => {
    if (document.pointerLockElement === g.renderer.domElement && !menuOpen()) act();
  });
  prompt.onclick = () => { act(); prompt.blur(); };
  addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || menuOpen() || e.repeat) return;
    if (e.code === 'KeyE' && (inside || near)) { e.stopImmediatePropagation(); act(); }
    else if (inside && e.code === 'KeyX') { e.stopImmediatePropagation(); exit(); }
    else if (inside && e.code === 'KeyF') e.stopImmediatePropagation();      // no flying indoors
  }, true);
  window.__fronts = fronts; window.__room = (id, spawn) => (id ? enter(id, spawn) : leave()); window.__stage = stage;

  return {
    get inside() { return inside; }, enter, leave,
    /** Development: use the rooms and corridors of a newer version of this module. */
    adopt(next) {
      const rooms = ROOMS.slice(), make = makeBuilding;
      ROOMS.splice(0, ROOMS.length, ...next.ROOMS); makeBuilding = next.buildBuilding;
      try { stage.rebuild(); } catch (e) { ROOMS.splice(0, ROOMS.length, ...rooms); makeBuilding = make; throw e; }
    },
    /** Called at the top of the frame loop. Skip the campus while inside, including idle frames. */
    frame(dt, now) {
      if (inside) {
        player.mode = 'person'; const drawn = stage.frame(dt, now);
        const r = stage.room, name = r.room.title || r.def.name; if (name !== title) { title = name; document.getElementById('where').textContent = name; }
        const action = busy ? null : stage.interaction();
        say(action?.text, action?.kind === 'wait');
        return drawn ? 'drawn' : 'idle';
      }
      if (player.cart) {
        if (near) { near = null; say(''); }
        return false;
      }
      if (now - lastCheck > 150) {
        lastCheck = now; near = null;
        const p = camera.position;
        if (p.y - g.ground(p.x, p.z) < 3) {
          let best = -Infinity;
          for (const r of doors) {
            if (Math.hypot(p.x - r.entrance[0], p.z - r.entrance[1]) < 45) warmHalls();
            const step = steps.get(r) || steps.set(r, doorstep(r)).get(r);
            const score = Math.max(focus(p, player.yaw, r.entrance, DOOR_RANGE), focus(p, player.yaw, step, 2));
            if (score > best) { best = score; near = r; }
          }
          for (const entry of portals) {
            const { wall } = entry.portal;
            if (Math.hypot(p.x - wall[0], p.z - wall[1]) < 45) warmHalls();
            const score = portalFocus(p, player.yaw, entry.portal);
            if (score > best) { best = score; near = entry; }
          }
          for (const f of fronts) {
            const score = focus(p, player.yaw, f.e.wall, 3.4);
            if (score > best) { best = score; near = f; }
          }
        }
        if (near?.portal && !busy) say(`Enter ${near.room.name} · ${near.portal.name}`);
        else say(near && !busy ? (near.def ? `Open the door · ${near.def.name}` : `Enter ${near.name}`) : '');
      }
      return false;
    },
  };
}
