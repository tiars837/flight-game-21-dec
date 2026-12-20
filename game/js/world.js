// The Skaervik fjords: a deterministic heightfield, villages, the home
// strip, the lighthouse rock and the frozen lake. World units are metres,
// x east, y north, origin at the home strip threshold.

export const WORLD = {
  size: 14000,          // square world, metres
  grid: 140,            // heightfield cells per side
  seaLevel: 0,
  strip: { x: 0, y: 0, heading: 0, length: 620, width: 34, elev: 14 },
  lake: { x: -3400, y: 4300, radius: 780, elev: 6 },
  lighthouse: { x: 3900, y: -2600 },
};

const VILLAGES = [
  { name: 'Skaervik', x: 420, y: -520, houses: 26 },
  { name: 'Tarnby', x: -2100, y: 1500, houses: 17 },
  { name: 'Osthavn', x: 2600, y: 2100, houses: 21 },
  { name: 'Blikstad', x: -800, y: -3300, houses: 14 },
  { name: 'Renvik', x: 1500, y: 4700, houses: 12 },
  { name: 'Havbris', x: 4300, y: -1900, houses: 15 },
];

// Small deterministic PRNG so every copy of the game builds the same fjords.
export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashNoise(ix, iy) {
  let h = (ix * 374761393 + iy * 668265263) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hashNoise(ix, iy), b = hashNoise(ix + 1, iy);
  const c = hashNoise(ix, iy + 1), d = hashNoise(ix + 1, iy + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function ridge(x, y, scale, octaves) {
  let sum = 0, amp = 1, freq = 1 / scale, norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = smoothNoise(x * freq + i * 17.3, y * freq - i * 9.1);
    sum += amp * (1 - Math.abs(2 * n - 1));
    norm += amp; amp *= 0.52; freq *= 2.13;
  }
  return sum / norm;
}

// A winding fjord channel carved through the mountains, running south-west
// to north-east past the home strip.
function fjordDepth(x, y) {
  const bend = Math.sin(y * 0.00042) * 1200 + Math.sin(y * 0.0011 + 2.0) * 300;
  const centre = bend + y * 0.30 - 273;   // channel passes the home strip
  const dist = Math.abs(x - centre);
  const width = 1500 + 380 * Math.sin(y * 0.0007 + 1.2);
  const t = Math.max(0, 1 - dist / width);
  return t * t * (3 - 2 * t);
}

export function terrainHeight(x, y) {
  const m = ridge(x, y, 2600, 5);
  let h = -90 + Math.pow(m, 1.7) * 980;
  h -= fjordDepth(x, y) * 720;                       // carve the waterway
  const dlight = Math.hypot(x - WORLD.lighthouse.x, y - WORLD.lighthouse.y);
  if (dlight < 700) {                                // lighthouse rock shelf
    const t = Math.min(1, Math.max(0, (dlight - 240) / 460));
    h = 26 + (h - 26) * (t * t);
  }
  const dl = Math.hypot(x - WORLD.lake.x, y - WORLD.lake.y);
  if (dl < WORLD.lake.radius * 1.5) {                // flatten the frozen lake
    const t = Math.min(1, Math.max(0, (dl - WORLD.lake.radius) / (WORLD.lake.radius * 0.5)));
    h = WORLD.lake.elev + (h - WORLD.lake.elev) * (t * t);
  }
  const ds = Math.hypot(x - WORLD.strip.x, y - WORLD.strip.y);
  if (ds < 900) {                                    // flatten the home field
    const t = Math.min(1, Math.max(0, (ds - 340) / 560));
    h = WORLD.strip.elev + (h - WORLD.strip.elev) * (t * t);
  }
  for (const v of VILLAGES) {                        // village shelves
    const dv = Math.hypot(x - v.x, y - v.y);
    if (dv < 520) {
      const t = Math.min(1, Math.max(0, (dv - 210) / 310));
      h = 16 + (h - 16) * (t * t);
    }
  }
  const edge = Math.max(Math.abs(x), Math.abs(y)) / (WORLD.size / 2);
  if (edge > 0.86) h += (edge - 0.86) * 2600;        // rim mountains close the map
  return h;
}

let gridCache = null;
export function heightGrid() {
  if (gridCache) return gridCache;
  const n = WORLD.grid, half = WORLD.size / 2, step = WORLD.size / n;
  const heights = new Float32Array((n + 1) * (n + 1));
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++)
      heights[j * (n + 1) + i] = terrainHeight(-half + i * step, -half + j * step);
  gridCache = { heights, n, step, half };
  return gridCache;
}

export function groundAt(x, y) {
  const { heights, n, step, half } = heightGrid();
  const gx = Math.min(n - 0.001, Math.max(0, (x + half) / step));
  const gy = Math.min(n - 0.001, Math.max(0, (y + half) / step));
  const i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j;
  const a = heights[j * (n + 1) + i], b = heights[j * (n + 1) + i + 1];
  const c = heights[(j + 1) * (n + 1) + i], d = heights[(j + 1) * (n + 1) + i + 1];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

export function villages() {
  return VILLAGES.map((v, vi) => {
    const rnd = mulberry(9000 + vi * 131);
    const houses = [];
    for (let i = 0; i < v.houses; i++) {
      const ang = rnd() * Math.PI * 2, rad = 30 + rnd() * 190;
      houses.push({
        x: v.x + Math.cos(ang) * rad, y: v.y + Math.sin(ang) * rad * 0.72,
        w: 14 + rnd() * 16, d: 11 + rnd() * 12, h: 7 + rnd() * 7,
        rot: rnd() * Math.PI, warm: 0.55 + rnd() * 0.45,
      });
    }
    return { ...v, houses };
  });
}

export function pineForest(count = 900) {
  const rnd = mulberry(4242);
  const trees = [];
  let guard = 0;
  while (trees.length < count && guard++ < count * 30) {
    const x = (rnd() - 0.5) * WORLD.size * 0.94;
    const y = (rnd() - 0.5) * WORLD.size * 0.94;
    const h = groundAt(x, y);
    if (h < 12 || h > 330) continue;
    if (Math.hypot(x, y) < 480) continue;
    trees.push({ x, y, h, s: 0.75 + rnd() * 0.9 });
  }
  return trees;
}
