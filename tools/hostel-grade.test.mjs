import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { drop, hostelGrade, hostelSteps, rise, sites, sitePoint, steps } from '../src/hostel-grade.js';

const { buildings } = JSON.parse(readFileSync(new URL('../public/campus.json', import.meta.url)));
for (const site of sites) {
  const b = buildings.find(b => b.id === site.id);
  test(b.name + ' has a level footprint, a lower path and an uninterrupted climb to the road', () => {
    for (const p of b.outer) assert.equal(hostelGrade(...p), -drop);
    const floor = v => {
      const p = sitePoint(site.u, v);
      return hostelGrade(...p) + hostelSteps(...p);
    };
    assert.equal(floor(site.door), -drop);
    assert.equal(floor(site.crest + 2), 0);
    for (const step of steps) {
      const v = site.crest + step.start;
      assert.ok(Math.abs(floor(v + 0.01) - step.y - 0.045) < 1e-6);
      assert.ok(Math.abs(floor(v + 0.01) - floor(v + step.depth - 0.01)) < 1e-6);
    }
    for (let v = site.door; v < site.crest + 2; v += 0.05) {
      assert.ok(Math.abs(floor(v + 0.05) - floor(v)) < rise + 0.05);
    }
  });
}
