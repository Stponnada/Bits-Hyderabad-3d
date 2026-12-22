import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { prepareMarineDrive, marineLayout } from '../src/marine-drive-layout.js';
import { prepareGate, GATE, lampSites, rockSites } from '../src/world.js';
import { prepareRoundabout, RB } from '../src/roundabout.js';
import { prepareGarden } from '../src/garden.js';
import { prepareHostels } from '../src/hostels.js';
import { prepareNab } from '../src/nab.js';
import { prepareSports } from '../src/sports.js';
import { preparePool } from '../src/pool.js';
import { prepareAcademicWalk } from '../src/academic-walk.js';
import { prepareGroundDetail } from '../src/ground-detail.js';
import { configureForestZones } from '../src/forest-zone.js';
import { prepareBikeParks } from '../src/bikepark.js';
import { prepareTown, SHAKE_BAR } from '../src/town.js';
import { cullOutside, inBarrier } from '../src/barrier.js';
import { createOriginalTrees, createCompanionTrees } from '../src/tree-population.js';
import { extraPlants, noTreeZones } from '../src/plants.js';
import { createPavingMask, clearOfPaving } from '../src/landscape-paving.js';

// ground-detail.js paints maps on a canvas; nothing here reads them back, so any call may do nothing
const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), set: () => true, apply: () => nothing });
globalThis.document ||= { createElement: () => ({ width: 0, height: 0, getContext: () => nothing }) };

test('prepared campus road ribbons clear trunks, lamp bases, boulders and the shake bar steps', t => {
  const data = JSON.parse(readFileSync(new URL('../public/campus.json', import.meta.url)));
  prepareGate(data);
  prepareBikeParks(data);
  prepareRoundabout(data);
  prepareMarineDrive(data);
  configureForestZones(data, GATE);
  prepareGroundDetail(data, RB, GATE);
  prepareGarden(data);
  prepareHostels(data);
  prepareTown(data);
  prepareSports(data);
  preparePool(data);
  prepareAcademicWalk();
  prepareNab(data);
  cullOutside(data);

  const lanes = createPavingMask(data, { campus: true, sidewalks: false });
  const { trees, moved } = createOriginalTrees(data, noTreeZones, extraPlants);
  const sources = trees.filter(p => inBarrier(p.x, p.z));
  const all = sources.concat(createCompanionTrees(data, sources, noTreeZones));
  const poles = lampSites(data), rocks = rockSites(data);
  t.diagnostic(`${moved} originals relocated, checking ${all.length} trees, ${poles.length} lamps and ${rocks.length} rocks`);
  // Sweep the ribbon triangles along X to only test nearby trunks.
  all.sort((a, b) => a.x - b.x);
  lanes.sort((a, b) => a.bounds[0] - b.bounds[0]);
  let first = 0, nearby = [];
  for (const { x, z } of all) {
    while (first < lanes.length && lanes[first].bounds[0] < x + 0.5) nearby.push(lanes[first++]);
    nearby = nearby.filter(p => p.bounds[2] > x - 0.5);
    assert.ok(clearOfPaving(nearby, x, z, 0.5), `trunk at ${x}, ${z}`);
  }
  for (const [x, z] of marineLayout().palms) assert.ok(sources.some(p => p.x === x && p.z === z));
  for (const { x, z } of poles) assert.ok(clearOfPaving(lanes, x, z, 0.27));
  for (const { x, z, s } of rocks) assert.ok(clearOfPaving(lanes, x, z, s * 1.5));
  const [u, v] = SHAKE_BAR, a = 230 * Math.PI / 180;
  assert.ok(clearOfPaving(createPavingMask(data, { campus: true }),
    134 + u * Math.cos(a) - v * Math.sin(a), 65 + u * Math.sin(a) + v * Math.cos(a), 5.2));
});
