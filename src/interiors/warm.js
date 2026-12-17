// Paints the textures that buildings and halls need in background workers, from the moment the campus is up, so that the
// first door opens quickly. Purely a head start: anything missing here is painted when it is needed.
// To refresh the lists, set globalThis.__mats = [] before opening a room; core-kit.js records every textured mat() in it.
import { supplyTexture } from './core-kit.js';
import { supplySurface } from './labs-textures.js';
import { SURF } from './labs-engine.js';

const BUILDINGS = ['granite', 'red', 'ivory', 'kota',
  ['paint','#e9e6dd'], ['paint','#e2d8c0'], ['plastic','#e9e9e6'], ['granite','#8f897c',{'rough':0.3}], ['brushed','#b9babb'], ['wood','#5a3a26',{'rough':0.45,'figure':0.4}],
  ['granite','#4d2522',{'rough':0.18}], ['tile','#d9d3c4',{'rough':0.14}], ['plastic','#5b4a3c',{'rough':0.4}], ['granite','#8f8b80'], ['fabric','#8f2a2e'], ['plastic','#ebebe6',{'rough':0.3}],
  ['plastic','#eeeeea'], ['plastic','#c9c9c2'], ['plastic','#8fa7b3',{'rough':0.3}], ['plastic','#f0f0ec',{'rough':0.3}], ['wood','#3b2a22',{'rough':0.3,'figure':0.5}], ['brushed','#b9bbbb'],
  ['plastic','#1e1f22',{'rough':0.45}], ['paint','#2a4c7c'], ['paint','#e9e6db'], ['paint','#e0dccc'], ['paint','#8f2d2b'], ['fabric','#222429'],
  ['plastic','#1d1e20'], ['plastic','#b6ae98',{'rough':0.38}], ['wood','#c99a5e',{'rough':0.34,'figure':0.7}], ['plastic','#2c5a44',{'rough':0.55}], ['plastic','#d7d1bf',{'rough':0.55}], ['plastic','#23365e',{'rough':0.55}],
  ['plastic','#7a2522',{'rough':0.55}], ['plastic','#b98b35',{'rough':0.55}], ['plastic','#1f2023',{'rough':0.55}], ['ceiling','#e4e3de'], ['brushed','#b4b7b9'], ['plastic','#2c4a3c',{'rough':0.55}],
  ['paint','#eeeeec'], ['plastic','#e8e8e4'], ['plastic','#e6e6e2'], ['plastic','#e8e4da',{'rough':0.35}], ['plastic','#26282b'], ['plastic','#f2f2ee'],
  ['plastic','#efefec'], ['fabric','#2f6390'], ['plastic','#868c8d',{'rough':0.4}], ['plastic','#ddd9cc',{'rough':0.4}], ['wood','#cfc9bb',{'rough':0.4,'figure':0.3}], ['wood','#c08d43',{'rough':0.36,'figure':0.5}],
  ['granite','#5f2e29',{'rough':0.16}], ['wood','#8a5230',{'rough':0.32}], ['plastic','#d8d5cc',{'rough':0.45}], ['concrete','#7c3b2a'], ['tile','#c9c5ba',{'rough':0.22}], ['paint','#ebe8df'],
  ['paint','#e4ddca'], ['tile','#c3beb0',{'rough':0.3}], ['paint','#e6dfcb'], ['granite','#5a5650',{'rough':0.3}], ['fabric','#7f2f34'], ['fabric','#3f5f86'],
  ['fabric','#b9c3cc'], ['fabric','#e8e6df'], ['wood','#7a4f38',{'figure':0.7,'rough':0.6}], ['wood','#c39a63',{'figure':0.6,'rough':0.4}], ['brushed','#a9acad'], ['plastic','#2a2c30',{'rough':0.35}],
  ['paint','#23365e'], ['paint','#7a2522'], ['paint','#d7d1bf'], ['paint','#2c5a44'], ['wood','#c5752f',{'rough':0.35}], ['plastic','#6f786f',{'rough':0.5}],
  ['wood','#b98d5e'], ['paint','#b98b35'], ['plastic','#f6f6f2'], ['wood','#4b2f20',{'rough':0.45,'figure':0.4}], ['wood','#8a5230',{'rough':0.4}], ['paint','#e8e1d2'],
  ['granite','#6b5d50',{'rough':0.2}], ['fabric','#a89a78'], ['leather','#23252a'], ['plastic','#121315',{'rough':0.2}],
];
const HALLS = [
  ['concrete','#9a978e'], ['tile','#cfcabd',{'tile':0.3,'rough':0.35}], ['wood','#9a4f30',{'rough':0.38,'figure':0.6}], ['tile','#d6d2c6',{'tile':0.3,'rough':0.25}], ['plastic','#b9b6aa',{'rough':0.45}], ['plastic','#a8231f',{'rough':0.28}],
  ['granite','#4f2b28',{'rough':0.25}], ['carpet','#3c5a2a'], ['concrete','#8e4238'], ['plastic','#c9cfe0',{'rough':0.35}], ['plastic','#d6d3cb',{'rough':0.4}], ['fabric','#8f9a5c'],
  ['wood','#b9ab92',{'rough':0.4,'figure':0.4}], ['plastic','#35506f',{'rough':0.45}], ['fabric','#6d2026'], ['plastic','#8b9190',{'rough':0.5}], ['plastic','#8d9493',{'rough':0.38}], ['fabric','#5d6768'],
  ['paint','#b08a5a'], ['paint','#a37c4e'], ['paint','#c3b59a'], ['paint','#5f6f86'], ['granite','#2b2c2e',{'rough':0.2}], ['plastic','#a9a48f',{'rough':0.4}],
  ['concrete','#97482f'], ['tile','#d3cab8',{'tile':0.8,'rough':0.07,'vein':0.03,'grout':'#b5ac9a'}], ['paint','#e6e3dc'], ['granite','#26456f',{'rough':0.1}], ['tile','#a8594a',{'tile':0.8,'rough':0.1,'vein':0.09,'grout':'#8d5547'}], ['ceiling','#dcdcd8'],
  ['paint','#e4e2dc'], ['wood','#4b2c1f',{'rough':0.4,'figure':0.6}], ['wood','#b08a4a',{'rough':0.4,'figure':0.7}], ['plastic','#ecece8'], ['brushed','#b3b5b6'], ['tile','#c9bfab',{'rough':0.15}],
  ['plastic','#2747a0'], ['plastic','#1d1d22',{'rough':0.3}], ['wood','#b5864f',{'rough':0.34,'figure':0.8}], ['plastic','#1b1c1f',{'rough':0.45}], ['plastic','#d8d8d4'], ['wood','#a06c43',{'rough':0.35,'figure':0.9}],
  ['wood','#a86f3c',{'rough':0.3,'figure':0.8}], ['wood','#b07a45',{'rough':0.3,'figure':0.8}], ['plastic','#a01822'], ['paint','#dcd2b8'], ['plastic','#8f8166'], ['plastic','#141517',{'rough':0.35}],
  ['plastic','#4470b8'], ['paint','#d9dbd8'], ['wood','#6b4226',{'rough':0.35}], ['wood','#b8793c',{'rough':0.3}], ['fabric','#23356b'], ['plastic','#3c6a2c',{'rough':0.5}],
  ['plastic','#9b4a2b',{'rough':0.7}], ['concrete','#3b2c20'], ['plastic','#22358c'], ['plastic','#4a453d',{'rough':0.4}], ['paint','#b9b4bd'], ['granite','#3a3836',{'rough':0.3}],
  ['wood','#6e3f22',{'rough':0.28,'figure':0.7}], ['wood','#8a5a34',{'rough':0.15,'figure':0.5}], ['plastic','#dfe6ee',{'rough':0.2}], ['paint','#cfc8b4'], ['granite','#8f8c84',{'rough':0.11}], ['granite','#80352a',{'rough':0.08}],
  ['granite','#b87a24',{'rough':0.1}], ['granite','#262522',{'rough':0.08}], ['carpet','#2c4a1c'], ['granite','#c28a3e',{'rough':0.18}], ['brushed','#b9bab8'], ['paint','#a9c9d6'],
  ['plastic','#e2e2de'], ['plastic','#dfe6e8'], ['wood','#a9692e',{'rough':0.35}], ['plastic','#a3202a'], ['plastic','#1a1a1c',{'rough':0.3}], ['plastic','#a82522',{'rough':0.3}],
  ['leather','#1d5fae'], ['fabric','#1d1f23'], ['paint','#ece9e0'], ['plastic','#1f6d58'], ['plastic','#b3202a'], ['leather','#1e1c1f'],
  ['leather','#5b1f2e'], ['leather','#b1ab9e'], ['leather','#9d978a'], ['leather','#b5793a'], ['leather','#a9702c'], ['leather','#d8d4c8'],
  ['leather','#23407a'], ['paint','#d8c6a0'], ['paint','#dcd6c6'], ['granite','#26282a'], ['paint','#cbb78e'], ['plastic','#57493d'],
  ['plastic','#c9a23a'], ['plastic','#c9a64a'], ['plastic','#eceae4'], ['paint','#a9a79f'], ['paint','#cfc6b2'], ['plastic','#d9dde0'],
  ['plastic','#b7b7c6',{'rough':0.25}], ['brushed','#c4c6c6'], ['plastic','#202124',{'rough':0.45}], ['concrete','#eee6d2'], ['concrete','#d8a23a'], ['concrete','#b5651d'],
  ['concrete','#c9772b'], ['concrete','#7a3b16'], ['concrete','#8f2f14'], ['plastic','#a8281f'], ['plastic','#1d4487',{'rough':0.35}], ['plastic','#20304a',{'rough':0.35}],
  ['wood','#6d3b22'], ['wood','#5b3322'], ['granite','#2b2a2a'], ['plastic','#4a2517'], ['plastic','#2f7a3c'], ['paint','#c9c2b2'],
  ['plastic','#cfc8b6',{'rough':0.35}], ['plastic','#e6e6e0'], ['plastic','#b9b09a',{'rough':0.35}], ['paint','#cfa31c'], ['paint','#c4562c'], ['paint','#d3d2cc'],
  ['tile','#c9ccca',{'tile':0.3}], ['tile','#cdc3b2',{'tile':0.6,'grout':'#8f8676','rough':0.14,'vein':0.05}], ['granite','#1d1d1f'], ['plastic','#6a5a48'], ['plastic','#e8e6df'], ['plastic','#4c423a'],
  ['plastic','#c9bb90',{'rough':0.45}], ['plastic','#221d1a'], ['plastic','#2b2522',{'rough':0.45}], ['plastic','#3b3029'], ['plastic','#cdbd92',{'rough':0.45}], ['plastic','#4a2a6b',{'rough':0.25}],
  ['plastic','#e8e2d2'], ['plastic','#5b2f86',{'rough':0.25}], ['plastic','#2f7a4a',{'rough':0.25}], ['plastic','#d8c22e',{'rough':0.25}], ['plastic','#b8322a',{'rough':0.25}], ['granite','#1c1c1f'],
  ['concrete','#5d7a2c'], ['paint','#cfcbbf'], ['plastic','#dfe3e4'], ['plastic','#d6d2c4',{'rough':0.35}],
];
const LABS = [...new Map(Object.values(SURF).filter((d) => d.tex).map((d) => [d.tex, ['lab', d.tex, !!d.ns, !!d.rm]])).values()];
let first = null;
/** Start painting (once). Resolves when the buildings' textures are in; the labs' and halls' follow. */
export function warmTextures() {
  return (first ||= new Promise((resolve) => {
    const half = BUILDINGS.filter((_, i) => i % 2 === 0), rest = BUILDINGS.filter((_, i) => i % 2); let left = 2; const done = () => { if (!--left) resolve(); };
    [half, rest].forEach((list, n) => {
      let w; try { w = new Worker(new URL('./texture-worker.js', import.meta.url), { type: 'module' }); } catch (e) { done(); return; }
      let batch = 0; w.onerror = () => { if (!batch++) done(); w.terminate(); };
      w.onmessage = (e) => { if (e.data.lab) supplySurface(e.data.lab, e.data.s); else if (!e.data.done) supplyTexture(e.data.key, e.data); else if (!batch++) { done(); w.postMessage([...LABS, ...HALLS].filter((_, i) => i % 2 === n)); } else w.terminate(); };
      w.postMessage(list);
    });
  }));
}
