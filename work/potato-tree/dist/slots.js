// One path for rendering, fasteners and Rapier joints. Each rack of slots
// occupies exactly one consecutive section of the tapered spiral.
const divisions = 192;
const lead = 80,
  run = 8 * divisions,
  tail = 128;
const turns = 7.45;
const phase = 1.72;
const smooth = (x) => x * x * (3 - 2 * x);
export const rail = Array.from({ length: lead + run + tail + 1 }, (_, index) => {
  const u = (index - lead) / run;
  let angle = phase - u * turns * 2 * Math.PI;
  let radius = 0.43 + 2.48 * u;
  let y = 7.015 - 5.81 * u;
  if (index < lead) {
    const f = index / lead;
    radius = 0.044 + 0.386 * smooth(f);
    y = 7.11 - 0.095 * f;
  } else if (index > lead + run) {
    const f = (index - lead - run) / tail;
    radius = 2.91 - 2.85 * smooth(f);
    y = 1.205 - 0.945 * f;
    angle = phase - turns * 2 * Math.PI - 3.15 * f;
  }
  return { x: radius * Math.sin(angle), y, z: radius * Math.cos(angle), angle };
});

const base = [3, 5, 6, 8, 9, 10, 11, 12];
const extra = [1, 3, 5, 7, 9, 11, 13, 15];
export function slots(n, cardCount = 0) {
  const rows = base.map((k, r) =>
    Array.from({ length: k }, (_, i) => base.slice(0, r).reduce((a, b) => a + b, 0) + i),
  );
  for (let i = 64; i < n; i++) {
    let best = 0;
    for (let j = 1; j < 8; j++)
      if ((rows[j].length - base[j] + 0.5) / extra[j] < (rows[best].length - base[best] + 0.5) / extra[best])
        best = j;
    rows[best].push(i);
  }
  const result = [];
  // Keep cards on the same rail, preferring gaps on the front of the tree.
  const cards = rows.map(() => []);
  for (let j = 0; j < cardCount; j++) cards[2 + (j % 5)].push(n + j);
  rows.forEach((row, r) => {
    const count = row.length + cards[r].length;
    const places = Array.from({ length: count }, (_, c) => {
      const index = lead + r * divisions + Math.round(((c + 0.5) * divisions) / count);
      const point = rail[index];
      return { r, c, index, point };
    });
    for (const [j, id] of cards[r].entries()) {
      const desired = (r % 2 ? 1 : -1) * (j ? -1 : 1) * 0.57;
      const score = (slot) => Math.cos(slot.point.angle - desired);
      const best = places.filter((slot) => slot.id === undefined).sort((a, b) => score(b) - score(a))[0];
      best.id = id;
    }
    let next = 0;
    for (const place of places) result[place.id ?? row[next++]] = place;
  });
  // Limit each shape by the actual clearance to its two neighbours along the band.
  const ordered = result.slice().sort((a, b) => a.index - b.index);
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  ordered.forEach((slot, i) => {
    const gap = Math.min(
      ...[ordered[i - 1], ordered[i + 1]].filter(Boolean).map((other) => distance(slot.point, other.point)),
    );
    slot.scale = Math.min(0.865 - 0.00215 * (n - 64), gap / 0.8);
  });
  return result;
}
export function distribute(ids, n) {
  const order = slots(n)
    .map((s, i) => ({ ...s, i }))
    .sort((a, b) => a.r - b.r || a.c - b.c);
  const result = [];
  order.forEach(({ i }, k) => (result[i] = ids[k % ids.length]));
  return result;
}
