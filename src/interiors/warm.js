// Paints the textures that buildings need in background workers while the campus itself is loading, so that the
// first door opens quickly. Purely a head start: anything missing here is painted when it is needed.
// Colours are applied by the materials (core-kit.js, mat), so a surface is listed once, whatever colours it comes in; tiles
// are the exception. To refresh the lists, set globalThis.__mats = [] before opening a room: every textured mat() lands in it.
import { supplyTexture } from './core-kit.js';
import { supplySurface } from './labs-textures.js';
import { SURF } from './labs-engine.js';

const BUILDINGS = [
  'granite', 'red', 'ivory', 'kota', ['paint','#ffffff'], ['plastic','#ffffff'],
  ['granite','#ffffff',{'rough':0.3}], ['brushed','#ffffff'], ['wood','#ffffff',{'rough':0.45,'figure':0.4}], ['granite','#ffffff',{'rough':0.18}], ['plastic','#ffffff',{'rough':0.4}], ['granite','#ffffff'],
  ['fabric','#ffffff'], ['plastic','#ffffff',{'rough':0.3}], ['wood','#ffffff',{'rough':0.3,'figure':0.5}], ['plastic','#ffffff',{'rough':0.45}], ['plastic','#ffffff',{'rough':0.38}], ['wood','#ffffff',{'rough':0.34,'figure':0.7}],
  ['plastic','#ffffff',{'rough':0.55}], ['ceiling','#ffffff'], ['plastic','#ffffff',{'rough':0.35}], ['wood','#ffffff',{'rough':0.4,'figure':0.3}], ['wood','#ffffff',{'rough':0.36,'figure':0.5}], ['granite','#ffffff',{'rough':0.16}],
  ['wood','#ffffff',{'rough':0.32}], ['concrete','#ffffff'], ['wood','#ffffff',{'figure':0.7,'rough':0.6}], ['wood','#ffffff',{'figure':0.6,'rough':0.4}], ['wood','#ffffff',{'rough':0.35}], ['plastic','#ffffff',{'rough':0.5}],
  ['wood','#ffffff'], ['wood','#ffffff',{'rough':0.4}], ['granite','#ffffff',{'rough':0.2}], ['leather','#ffffff'], ['plastic','#ffffff',{'rough':0.2}], ['tile','#d9d3c4',{'rough':0.14}],
  ['tile','#c9c5ba',{'rough':0.22}], ['tile','#c3beb0',{'rough':0.3}],
];
const HALLS = [
  ['wood','#ffffff',{'rough':0.38,'figure':0.6}], ['plastic','#ffffff',{'rough':0.28}], ['granite','#ffffff',{'rough':0.25}], ['carpet','#ffffff'], ['wood','#ffffff',{'rough':0.4,'figure':0.4}], ['granite','#ffffff',{'rough':0.1}],
  ['wood','#ffffff',{'rough':0.4,'figure':0.6}], ['wood','#ffffff',{'rough':0.4,'figure':0.7}], ['wood','#ffffff',{'rough':0.34,'figure':0.8}], ['wood','#ffffff',{'rough':0.35,'figure':0.9}], ['wood','#ffffff',{'rough':0.3,'figure':0.8}], ['wood','#ffffff',{'rough':0.3}],
  ['plastic','#ffffff',{'rough':0.7}], ['wood','#ffffff',{'rough':0.28,'figure':0.7}], ['wood','#ffffff',{'rough':0.15,'figure':0.5}], ['granite','#ffffff',{'rough':0.11}], ['granite','#ffffff',{'rough':0.08}], ['plastic','#ffffff',{'rough':0.25}],
  ['tile','#cfcabd',{'tile':0.3,'rough':0.35}], ['tile','#d6d2c6',{'tile':0.3,'rough':0.25}], ['tile','#d3cab8',{'tile':0.8,'rough':0.07,'vein':0.03,'grout':'#b5ac9a'}], ['tile','#a8594a',{'tile':0.8,'rough':0.1,'vein':0.09,'grout':'#8d5547'}], ['tile','#c9bfab',{'rough':0.15}], ['tile','#c9ccca',{'tile':0.3}],
  ['tile','#cdc3b2',{'tile':0.6,'grout':'#8f8676','rough':0.14,'vein':0.05}],
];
const LABS = [...new Map(Object.values(SURF).filter((d) => d.tex).map((d) => [d.tex, ['lab', d.tex, !!d.ns, !!d.rm]])).values()];

/** Share a list between two workers; resolves when all of it has been handed over. */
function paint(list) {
  return Promise.all([0, 1].map((n) => new Promise((resolve) => {
    let w; try { w = new Worker(new URL('./texture-worker.js', import.meta.url), { type: 'module' }); } catch (e) { resolve(); return; }
    const end = () => { w.terminate(); resolve(); }; w.onerror = end;
    w.onmessage = ({ data: d }) => { if (d.done) end(); else if (d.lab) supplySurface(d.lab, d.s); else supplyTexture(d.key, d.pixels); };
    w.postMessage(list.filter((_, i) => i % 2 === n));
  })));
}
let rooms = null, halls = null, labs = null;
/** Everything the ordinary buildings use; started with the page. */
export const warmTextures = () => (rooms ||= paint(BUILDINGS));
/** The library, messes and Admin Block; started when one comes near. */
export const warmHalls = () => (halls ||= paint(HALLS));
/** The laboratories' own surfaces; started when their building is opened. */
export const warmLabs = () => (labs ||= paint(LABS));
