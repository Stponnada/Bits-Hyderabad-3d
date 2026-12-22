// The academic grid is rotated relative to the campus map. Keep the door
// model, walkable recess, prompt and return point in the same coordinates.
export const ANGLE = 0.45;
const C = Math.cos(ANGLE), S = Math.sin(ANGLE);
export const acadWorld = (u, v) => [u * C - v * S, u * S + v * C];
export const acadLocal = (x, z) => [x * C + z * S, -x * S + z * C];

function entrance(u, v, du, dv, name, landing = 2) {
  const dir = acadWorld(du, dv), wall = acadWorld(u, v);
  const out = acadWorld(u + landing * du, v + landing * dv);
  return { u, v, normal: [du, dv], name, wall, out, dir };
}

export const libraryDoor = entrance(-244.3, -130, 0, 1, 'Central Lawns');
export const hallFront = entrance(-285.3, -80.1, 1, 0, 'Central Lawns', 3.4);
export const hallRear = entrance(-384, -85.6, -1, 0, 'Rear entrance');
const diagonal = Math.atan2(48.472, 50.035);
export const hallWalk = entrance(-350.4, -50.1, -Math.sin(diagonal), Math.cos(diagonal), 'Covered walk');

// The survey closes the entire colonnade with one edge. Follow the jambs
// to the recessed glass instead, leaving the rest of the footprint solid.
export function recess(outer, door, halfWidth, depth) {
  const [dx, dz] = door.dir;
  const local = ([x, z]) => {
    x -= door.wall[0]; z -= door.wall[1];
    return [x * dz - z * dx, x * dx + z * dz];
  };
  const point = (a, d) => [door.wall[0] + dz * a + dx * d, door.wall[1] - dx * a + dz * d];
  return outer.flatMap((p, i) => {
    const [a, h] = local(p), [b, k] = local(outer[(i + 1) % outer.length]);
    if (Math.min(a, b) > -halfWidth || Math.max(a, b) < halfWidth) return [p];
    const at = t => h + (k - h) * (t - a) / (b - a);
    if (Math.abs(at(0) - depth) > 1) return [p];
    const t = Math.sign(a) * halfWidth;
    return [p, point(t, at(t)), point(t, 0), point(-t, 0), point(-t, at(-t))];
  });
}
