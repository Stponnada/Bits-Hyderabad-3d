// Paints textures off the main thread; warm.js lists them and hands the pixels to the kits.
// A job is ['lab', name, normals, roughness] (labs-textures.js), a floor name (plans/furniture.js) or the arguments of mat().
import { mat, watchTextures } from './core-kit.js';
import { FLOORS } from './plans/furniture.js';
import { paintSurface } from './labs-textures.js';

watchTextures((key, d) => postMessage({ key, ...d }, [d.al.buffer, d.no.buffer, d.ro.buffer]));
onmessage = (e) => {
  for (const a of e.data) {
    try {
      if (a[0] === 'lab') { const s = paintSurface(a[1], a[2], a[3]); postMessage({ lab: a[1], s }, [s.d, s.nd, s.ro].filter(Boolean).map((b) => b.buffer)); } else if (typeof a === 'string') FLOORS[a](); else mat(...a);
    } catch (err) { /* painted on the main thread when it is needed */ }
  }
  postMessage({ done: true });
};
