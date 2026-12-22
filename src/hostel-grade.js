// Local metres along the frontage and out towards Lover's Lane.
// The road stays at datum. The two flights and landing are estimated from photos.
const k = 1 / Math.sqrt(5);
export const axis = [2 * k, k];
export const sitePoint = (u, v) => [179.75 + (2 * u + v) * k, -252.2 + (u - 2 * v) * k];
export const siteUV = (x, z) => [(2 * (x - 179.75) + z + 252.2) * k, (x - 179.75 - 2 * (z + 252.2)) * k];
export const rise = 0.15, drop = 15 * rise;
export const sites = [
  { id: 19222558, u: 0, door: 0, crest: 30, rear: -80, half: 49 },
  { id: 19221996, u: 199, door: -6, crest: 36, rear: -119, half: 48 },
];
export const steps = Array.from({ length: 15 }, (_, i) => ({
  start: -7.4 + i * 0.4 + (i >= 7 ? 1.4 : 0), depth: i === 6 ? 1.8 : 0.4, y: (i - 14) * rise,
}));
const clamp = a => Math.min(1, Math.max(0, a));
export function bank(s, u, v) {
  const side = s.half - Math.abs(u);
  // The two rear wings meet the next pair of hostels at different depths.
  const rear = s.u === 0 ? s.rear + 20 * clamp((u - 36) / 5)
    : s.rear + 40 * (1 - clamp((u - 8) / 14));
  const edge = Math.min(clamp(side / 7), clamp((v - rear) / 7));
  const slope = clamp((s.crest - v) / 7.4);
  const run = s.crest - v;
  const underSteps = (Math.min(3.2, run) + Math.max(0, run - 4.6)) / 6;
  return -drop * edge * (slope + (clamp(underSteps) - slope) * clamp(3.5 - Math.abs(u)));
}
export function hostelGrade(x, z) {
  if (x < 95 || x > 427 || z < -310 || z > -30) return 0;
  const [u, v] = siteUV(x, z);
  for (const s of sites) if (Math.abs(u - s.u) < s.half && v < s.crest && v > s.rear) return bank(s, u - s.u, v);
  return 0;
}
export function hostelSteps(x, z) {
  const [u, v] = siteUV(x, z);
  for (const s of sites) {
    const d = v - s.crest;
    if (Math.abs(u - s.u) > 2 || d < -7.4 || d >= 0) continue;
    for (let i = steps.length - 1; i >= 0; i--) if (d >= steps[i].start) return steps[i].y + 0.045 - hostelGrade(x, z);
  }
  return 0;
}
