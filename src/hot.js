// Development only: edits appear in the running campus instead of rebuilding all of it. Each area is built by a
// prepareX(data) / buildX(scene, ...) pair in its own module. When Vite sends a new version of that module, its prepare
// step is replayed on the data as it was the first time, the area is built again, and only then is the old one removed.
// So a mistake that throws leaves the campus as it was. In a production build every step here just calls straight through.
//
// What a swap does not redo, because the whole campus depends on it: where trees stand, the ground cut-outs, roads and
// the terrain outside the area. Reload the page after changing those.
import { heightMods, groundRects } from './world.js';
import { noTreeZones, extraPlants } from './plants.js';
import { leavesOf, replantLeaves } from './flora/sprigs.js';

const DEV = import.meta.env.DEV;
const LISTS = [heightMods, groundRects, noTreeZones, extraPlants];
const materialsOf = (o) => (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []);
const texturesOf = (m) => Object.values(m).filter((v) => v?.isTexture);

export function createAreas(scene, env) {
  const areas = new Map(); let turns = 0;
  const area = (key, mod) => { if (!areas.has(key)) areas.set(key, { key, mod }); return areas.get(key); };
  const lights = () => Object.keys(env).filter((k) => Array.isArray(env[k]));

  /** Run fn and return what it added to the scene and to the lists of lamps. */
  function record(fn) {
    const had = new Set(scene.children), marks = lights().map((k) => [k, env[k].length]), made = { objects: [], lamps: [] };
    const collect = () => {
      made.objects = scene.children.filter((o) => !had.has(o));
      for (const k of lights()) made.lamps.push([k, env[k].slice(marks.find((m) => m[0] === k)?.[1] ?? 0)]);
    };
    try { made.result = fn(); collect(); return made; } catch (e) { collect(); remove(made); throw e; }
  }
  function remove(made) {
    for (const [k, list] of made.lamps) { const gone = new Set(list); env[k].splice(0, env[k].length, ...env[k].filter((o) => !gone.has(o))); }
    for (const o of made.objects) scene.remove(o);
    // free what nothing else uses: many areas share materials and textures from a common cache
    const geometries = new Set(), materials = new Set(), textures = new Set();
    scene.traverse((o) => { if (o.geometry) geometries.add(o.geometry); for (const m of materialsOf(o)) materials.add(m); });
    for (const m of materials) for (const t of texturesOf(m)) textures.add(t);
    for (const root of made.objects) root.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry && !geometries.has(o.geometry)) o.geometry.dispose();
      for (const m of materialsOf(o)) if (!materials.has(m)) { for (const t of texturesOf(m)) if (!textures.has(t)) t.dispose(); m.dispose(); }
    });
  }

  return {
    /** The version of an area's module that is in use now. */
    mod: (key) => areas.get(key)?.mod,
    prepare(key, mod, data, fn) {
      if (!DEV) { fn(mod, data); return; }
      const a = area(key, mod); a.prepare = fn; a.before = structuredClone(data);
      const n = heightMods.length; fn(mod, data); a.heights = heightMods.slice(n);
    },
    build(key, mod, fn) {
      const a = area(key, mod); if (!DEV) return fn(mod);
      a.build = fn; a.turn = turns++; leavesOf(key);
      a.made = record(() => fn(mod)); leavesOf('');
      return a.made.result;
    },
    /**
     * Rebuild areas, given as key -> new module. All of them prepare before any is built, and both in the order of a page
     * load, because some areas read what others left. Returns { key: what its build step returned } for the ones that worked.
     */
    swap(changes) {
      const done = {}, ready = [];
      const failed = (key, e) => console.error(`[hot] ${key} kept as it was: the new version failed`, e);
      for (const [key, a] of areas) {
        const mod = changes.get(key); if (!mod || !a.build) continue;
        try { ready.push([key, a, mod, a.prepare ? replay(a, mod) : null]); } catch (e) { failed(key, e); }
      }
      ready.sort((p, q) => p[1].turn - q[1].turn);
      for (const [key, a, mod, terrain] of ready) {
        try {
          leavesOf(key); const made = record(() => a.build(mod));
          remove(a.made); replantLeaves(key);
          a.made = made; a.mod = mod; if (terrain) a.heights = terrain;
          done[key] = made.result || true;
        } catch (e) {
          replantLeaves(null); if (terrain) reshape(terrain, a.heights);
          failed(key, e);
        } finally { leavesOf(''); }
      }
      return done;
    },
  };

  /** Prepare a new version. Of what it reserves only its terrain takes effect: trees and cut-outs stay where they are. */
  function replay(a, mod) {
    const marks = LISTS.map((l) => [l, l.length]); let terrain;
    try { a.prepare(mod, structuredClone(a.before)); terrain = heightMods.slice(marks[0][1]); } finally { for (const [l, n] of marks) l.length = n; }
    reshape(a.heights, terrain); return terrain;
  }
  function reshape(from, to) {
    const at = from.length ? heightMods.indexOf(from[0]) : heightMods.length;
    for (const f of from) heightMods.splice(heightMods.indexOf(f), 1);
    heightMods.splice(at, 0, ...to);
  }
}
