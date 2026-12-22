// Score reachable targets by viewing angle and distance. At the threshold
// the centre can be behind the camera even when looking at the handle.
export function focus(p, yaw, at, range) {
  const x = at[0] - p.x, z = at[1] - p.z, distance = Math.hypot(x, z);
  if (distance > range) return -Infinity;
  const facing = distance < 0.32 ? 1 : -(Math.sin(yaw) * x + Math.cos(yaw) * z) / distance;
  return facing > 0.35 ? facing - 0.35 * distance : -Infinity;
}

export const FRAME = 0.055;
export const swing = (t) => 1.75 * t * t * (3 - 2 * t);

// Closest point on a hinged leaf in door coordinates. Mirror the test
// for a second leaf. The same eased angle drives the displayed panels.
export function touchesLeaf(door, x, z, progress, radius) {
  const half = door.w / 2 - FRAME, length = 2 * half / door.leaves - 0.004;
  if (z > length + radius || z < -radius - 0.049 || Math.abs(x) > half + length + radius) return false;
  const a = swing(progress), dx = Math.cos(a), dz = Math.sin(a);
  for (let i = 0; i < door.leaves; i++) {
    const u = half + (i ? -x : x), v = z + 0.03;
    const t = Math.max(0, Math.min(length, u * dx + v * dz));
    if (Math.hypot(u - t * dx, v - t * dz) < radius + 0.019) return true;
  }
  return false;
}

// Aim at the nearest point across the paired leaves. Side walls and the
// reverse of the facade must never offer an entrance.
export function portalFocus(p, yaw, { wall: [x, z], dir: [dx, dz] }) {
  const depth = (p.x - x) * dx + (p.z - z) * dz;
  const lateral = (p.x - x) * dz - (p.z - z) * dx;
  if (depth < 0 || depth > 4.6 || Math.abs(lateral) > 2.6) return -Infinity;
  const offset = Math.max(-1.1, Math.min(1.1, lateral));
  return focus(p, yaw, [x + dz * offset, z - dx * offset], 4.6);
}
