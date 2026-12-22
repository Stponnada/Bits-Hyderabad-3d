// Partition static instances once so each camera (including shadow and reflection
// cameras) can reject whole sections. Keep source indices for seeded variation.
export function spatialBatches(items, limit, x = p => p.x, z = p => p.z) {
  const batches = [];
  function split(ids) {
    if (ids.length <= limit) { batches.push(ids); return; }
    const span = axis => {
      const values = ids.map(i => axis(items[i]));
      return Math.max(...values) - Math.min(...values);
    };
    const axis = span(x) >= span(z) ? x : z;
    ids.sort((a, b) => axis(items[a]) - axis(items[b]));
    const mid = ids.length >> 1;
    split(ids.slice(0, mid));
    split(ids.slice(mid));
  }
  if (items.length) split(items.map((_, i) => i));
  return batches;
}
