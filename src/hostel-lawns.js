import * as THREE from 'three';
import { Geo } from './geo.js';
import { grassTex, plainTex, canvasTex, rng } from './textures.js';
import { axis, bank, drop, hostelGrade, sitePoint, sites, siteUV, steps } from './hostel-grade.js';
import { groundRects, heightMods } from './world.js';
import { extraPlants, noTreeZones } from './plants.js';
import { hedgeLine } from './hedges.js';

export function prepareLowerLawns(data) {
  heightMods.push(hostelGrade);
  for (const s of sites) {
    const at = (u, v) => sitePoint(s.u + u, v);
    groundRects.push({ o: at(-s.half, s.crest), e: axis, len: 2 * s.half, wid: s.crest - s.rear });
    for (const road of data.roads) {
      if (!['foot', 'path'].includes(road.kind)) continue;
      const p = road.pts.map(q => siteUV(...q));
      if (p.every(([u, v]) => Math.abs(u - s.u) < 2 && v >= s.door - 1 && v < s.crest + 1)) road.garden = true;
      if (p.some(([u, v]) => Math.abs(u - s.u) < 52 && v < s.crest && v > s.rear)) road.bank = true;
    }
    for (let v = s.door + 3; v < s.crest + 2; v += 3) noTreeZones.push([...at(0, v), 3.5]);
    for (const sign of [-1, 1]) for (let i = 0; i < 6; i++) {
      const [x, z] = at(sign * (4.3 + 5.7 * i), s.crest - (i % 2 ? 0.35 : 1.05));
      noTreeZones.push([x, z, 2]);
      extraPlants.push({ x, z, kind: 'broad', s: 0.84 + (i % 3) * 0.09 });
    }
  }
}

// A repeat of interlocking 2:1 bricks, aligned with the lower cross path.
function paving() {
  return canvasTex(512, 512, (g, w) => {
    const random = rng(542);
    g.fillStyle = '#756754'; g.fillRect(0, 0, w, w);
    for (let j = -1; j < 16; j++) for (let i = -1; i < 16; i++) {
      const k = (i - j + 16) % 4;
      if (k !== 0 && k !== 3) continue;
      const v = Math.round(154 + random() * 40);
      g.fillStyle = 'rgb(' + v + ',' + (v - 21) + ',' + (v - 50) + ')';
      g.fillRect(i * 32 + 0.7, j * 32 + 0.7, k ? 30.6 : 62.6, k ? 62.6 : 30.6);
    }
  });
}

// Folded variegated leaves in a low rosette, scattered on the banks.
function agave(g, x, z, scale) {
  const y = hostelGrade(x, z) - 0.04;
  for (let i = 0; i < 28; i++) {
    const a = i * 2.4 + x, reach = 0.73 - i * 0.021;
    const point = (t, w) => {
      const u = Math.sin(a), v = Math.cos(a), d = reach * t;
      return [x + (u * d + v * w) * scale, y + (t * (1.1 - reach * t) + Math.abs(w) * 0.5) * scale, z + (v * d - u * w) * scale];
    };
    for (const sign of [-1, 1]) for (const [t, q, w, h] of [[0, 0.52, 0.023, 0.077], [0.52, 1, 0.077, 0.002]]) {
      g.quad(point(t, 0), point(t, sign * w), point(q, sign * h), point(q, 0), [0, 1, 0], [0, t], [1, t], [1, q], [0, q]);
    }
  }
}

export function buildLowerLawns(scene, hedges, env) {
  const leaves = new Geo();
  const tread = new Geo(), nose = new Geo(), brick = new Geo(), posts = new Geo(), lenses = new Geo();
  for (const s of sites) {
    const at = (u, v) => sitePoint(s.u + u, v);
    const len = s.crest - s.rear;
    const lawn = new THREE.PlaneGeometry(s.half * 2, len, s.half * 2, len);
    const p = lawn.attributes.position, uv = lawn.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), v = p.getY(i) + (s.crest + s.rear) / 2;
      const [x, z] = at(u, v);
      p.setXYZ(i, x, bank(s, u, v) - 0.012, z);
      uv.setXY(i, u / 7, v / 7);
    }
    lawn.computeVertexNormals();
    const patch = new THREE.Mesh(lawn, new THREE.MeshStandardMaterial({ map: grassTex(), color: '#c5ffba' }));
    patch.name = 'Hostel lawn'; patch.receiveShadow = true; scene.add(patch);
    const box = (g, u, v, w, d, y, h) => g.box(...at(u, v), w, d, y, y + h, Math.atan2(1, 2), 0.625);
    const bottom = s.crest + steps[0].start;
    box(brick, 0, (bottom + s.door) / 2, 4, bottom - s.door, -drop - 0.04, 0.085);
    box(brick, 0, 9.4, 76, 3.7, -drop - 0.04, 0.095);
    box(brick, 0, s.crest + 1.5, 4, 3, -0.05, 0.095);
    // Light spilling from the inset rear bay onto the Valmiki courtyard.
    if (s.id === 19222558) {
      box(brick, 0, -50.6, 6, 5, -drop - 0.045, 0.1);
      box(nose, 0, -52.54, 6.4, 1.35, 2.83 - drop, 0.24);
      for (const side of [-1, 1]) box(nose, side * 3, -52.5, 0.36, 1.35, -drop, 2.84);
      box(lenses, 0, -52.52, 5.68, 0.07, -drop + 0.07, 2.76);
    }
    for (const { start, depth, y } of steps) {
      const v = s.crest + start;
      box(tread, 0, v + depth / 2, 4, depth, y - 0.28, 0.3);
      box(nose, 0, v + depth / 2 - 0.012, 4.05, depth + 0.024, y + 0.02, 0.025);
    }
    for (const side of [-1, 1]) {
      for (const [u, v, size] of [[7, 4.8, 0.9], [16, 3.6, 1.05], [26, 5.7, 0.84]]) {
        agave(leaves, ...at(side * u, s.crest - v), size);
      }
      if (s.u) {
        for (const v of [6.7, 12.1]) hedgeLine(hedges, [at(side * 3, v), at(side * 34, v)], 1, 0.7,
          v < 9 ? '#7c9a34' : '#96544b', '#394825', hostelGrade);
      }
      for (let i = 0; i < 5; i++) {
        const v = bottom + i * 1.85, y = bank(s, side * 2.25, v);
        box(posts, side * 2.25, v, 0.17, 0.17, y - 0.08, 0.4);
        box(lenses, side * 2.25, v, 0.175, 0.175, y + 0.32, 0.065);
        box(posts, side * 2.25, v, 0.18, 0.18, y + 0.385, 0.03);
      }
      for (let i = 0; i < 6; i++) {
        const a = 3 + i * 5.3, v = s.crest - 1.4;
        hedgeLine(hedges, [at(side * a, v), at(side * (a + 5.3), v)], 1.2, 1.05,
          i % 2 ? '#955d50' : '#88a342', i % 2 ? '#512d2b' : '#374522', hostelGrade);
      }
    }
  }
  const material = (g, map, roughness, name) => {
    const mesh = new THREE.Mesh(g.build(), new THREE.MeshStandardMaterial({ map, roughness }));
    mesh.name = name; mesh.receiveShadow = true; scene.add(mesh);
    return mesh.material;
  };
  const striped = canvasTex(64, 64, g => {
    const grad = g.createLinearGradient(0, 0, 64, 0);
    for (const [x, c] of [[0, '#627545'], [0.67, '#b3c489'], [0.8, '#819958'], [0.86, '#e6e5b5']]) grad.addColorStop(x, c);
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  });
  const blades = leaves.build();
  blades.computeVertexNormals();
  const plant = new THREE.Mesh(blades, new THREE.MeshStandardMaterial({ map: striped, side: THREE.DoubleSide }));
  plant.name = 'Bank leaves'; plant.receiveShadow = plant.castShadow = true; scene.add(plant);
  material(brick, paving(), 0.54, 'Hostel paths');
  material(tread, plainTex('#a3a49c', 80, 0.17), 0.76, 'Hostel risers');
  material(nose, plainTex('#d4c7ac', 81, 0.12), 0.58, 'Hostel treads');
  material(posts, plainTex('#96978b', 82, 0.12), 0.68, 'Step lights');
  const mat = material(lenses, null, 0.45, 'Step glow');
  mat.emissive.set('#ffeac1'); env.nightEmissive.push({ mat, on: 2.5 });
}
