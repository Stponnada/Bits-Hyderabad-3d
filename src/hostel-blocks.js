import { blockAxes } from './rooftops.js';

// Three generations of hostel, told apart by their facades in the drone and street views.
const FAMILY = { 'Valmiki Bhavan': 'hostelB', 'Vishwakarma Bhavan': 'hostelB', 'Malviya Bhavan': 'hostelC', 'Gautam Bhavan': 'hostelC' };
export const hostelFamily = (b) => FAMILY[b.name] || 'hostel';

// style for a single wall: chamfered court corners are open stairs, long fronts of the newer blocks carry galleries
export function hostelWalls(b) {
  const fam = hostelFamily(b), { u } = blockAxes(b.outer);
  const n = b.outer.length, convex = (i) => { const a = b.outer[(i + n - 1) % n], c = b.outer[i % n], d = b.outer[(i + 1) % n]; return (c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0]) > 0; };
  const fins = new Set();
  if (fam === 'hostel') for (let i = 0; i < n; i++) { const p = b.outer[i], q = b.outer[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > 9.5 && l < 13.2 && convex(i) && convex(i + 1)) fins.add(p); }
  const pick = (p, q, len, isHole) => {
    const d = Math.abs(((q[0] - p[0]) * u[0] + (q[1] - p[1]) * u[1]) / len), skew = d > 0.25 && d < 0.97;
    if (isHole && skew && len > 2 && len < 9) return fam === 'hostelB' ? 'hostelBStair' : 'hostelStair';
    if (fins.has(p) && !isHole) return 'hostelFin';
    if (len > 15) return fam === 'hostelB' ? 'hostelBal' : fam === 'hostelC' ? 'hostelCBal' : null;
    return null;
  };
  return pick;
}
