// What keeps the campus running on phones and on computers without a real graphics card: smaller textures, and no
// time spent drawing things too small to see.
import * as THREE from 'three';

/** True when the browser is drawing on the processor because there is no usable graphics card. */
export function drawsInSoftware(gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  return /swiftshader|llvmpipe|softpipe|software|microsoft basic render/i.test(name);
}

const MAX = 1024;
/** Halve large pictures before they reach the graphics card: at full size the campus needs over half a gigabyte. */
export function shrinkTextures(root) {
  const seen = new Set();
  const shrink = (t) => {
    if (!t?.isTexture || t.isDataTexture || t.isCompressedTexture || t.isRenderTargetTexture || seen.has(t.source)) return;
    seen.add(t.source);
    const image = t.image, w = image?.width, h = image?.height;
    if (!w || Math.max(w, h) <= MAX || !(image instanceof HTMLImageElement || image instanceof HTMLCanvasElement || image instanceof ImageBitmap)) return;
    const k = MAX / Math.max(w, h), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    const g = c.getContext('2d');
    if (!g) return;                                              // out of canvas memory: keep the original
    g.drawImage(image, 0, 0, c.width, c.height);
    t.source.data = c; t.source.needsUpdate = true; t.needsUpdate = true;
  };
  root.traverse((o) => {
    for (const m of [].concat(o.material || [])) {
      for (const v of Object.values(m)) shrink(v);
      for (const u of Object.values(m.uniforms || {})) shrink(u?.value);
    }
  });
}

const TINY = 0.016;                                              // radius over distance: about ten pixels on a phone
const at = new THREE.Vector3(Infinity, 0, 0), centre = new THREE.Vector3();
let still = null, last = 0;
/** Skip things that would cover only a few pixels. Uses layers, so it never disturbs what others show or hide. */
export function skipTiny(scene, p) {
  const now = performance.now();
  if (at.distanceToSquared(p) < 36 && now - last < 1000) return;      // now and then even when standing still: buggies pass by
  at.copy(p); last = now;
  if (!still) {
    still = [];
    for (const top of scene.children) {
      if (top.name === 'Student') continue;                      // moves with the visitor
      top.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh && o.frustumCulled && !o.matrixWorldNeedsUpdate) still.push(o); });
    }
  }
  for (const o of still) {
    if (o.isInstancedMesh && !o.boundingSphere) o.computeBoundingSphere();
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    const s = o.boundingSphere || o.geometry.boundingSphere;
    centre.copy(s.center).applyMatrix4(o.matrixWorld);
    o.layers.mask = s.radius * o.matrixWorld.getMaxScaleOnAxis() < TINY * centre.distanceTo(p) ? 0 : 1;
  }
}
/** Bring everything back, and look at the scene afresh next time. */
export function forgetTiny() { for (const o of still || []) o.layers.mask = 1; still = null; at.x = Infinity; }
