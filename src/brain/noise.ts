// Deterministic 3D gradient noise & domain-warped cortical gyri/sulci generator

const PERM = new Uint8Array(512);
const GRAD3: [number, number, number][] = [
  [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
  [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
  [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1],
];

// Deterministic seeded shuffle
(() => {
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let seed = 133742;
  for (let i = 255; i > 0; i--) {
    seed = (seed * 16807) % 2147483647;
    const j = seed % (i + 1);
    const tmp = p[i];
    p[i] = p[j];
    p[j] = tmp;
  }
  for (let i = 0; i < 512; i++) {
    PERM[i] = p[i & 255];
  }
})();

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + t * (b - a);
}

function grad(hash: number, x: number, y: number, z: number): number {
  const g = GRAD3[hash % 12];
  return g[0] * x + g[1] * y + g[2] * z;
}

export function noise3D(x: number, y: number, z: number): number {
  const X = Math.floor(x) & 255;
  const Y = Math.floor(y) & 255;
  const Z = Math.floor(z) & 255;

  const xf = x - Math.floor(x);
  const yf = y - Math.floor(y);
  const zf = z - Math.floor(z);

  const u = fade(xf);
  const v = fade(yf);
  const w = fade(zf);

  const A = PERM[X] + Y;
  const AA = PERM[A] + Z;
  const AB = PERM[A + 1] + Z;
  const B = PERM[X + 1] + Y;
  const BA = PERM[B] + Z;
  const BB = PERM[B + 1] + Z;

  const x1 = lerp(grad(PERM[AA], xf, yf, zf), grad(PERM[BA], xf - 1, yf, zf), u);
  const x2 = lerp(grad(PERM[AB], xf, yf - 1, zf), grad(PERM[BB], xf - 1, yf - 1, zf), u);
  const y1 = lerp(x1, x2, v);

  const x3 = lerp(grad(PERM[AA + 1], xf, yf, zf - 1), grad(PERM[BA + 1], xf - 1, yf, zf - 1), u);
  const x4 = lerp(grad(PERM[AB + 1], xf, yf - 1, zf - 1), grad(PERM[BB + 1], xf - 1, yf - 1, zf - 1), u);
  const y2 = lerp(x3, x4, v);

  return lerp(y1, y2, w);
}

export function fbm3D(x: number, y: number, z: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3D(x * freq, y * freq, z * freq);
    norm += amp;
    amp *= 0.5;
    freq *= 2.04;
  }
  return sum / norm;
}

/**
 * Generates realistic cerebral gyri (rounded ridges) and sulci (narrow creased valleys)
 * using domain-warped 3D noise shaped into rounded pillow-like convolutions.
 * Returns a value roughly in [0, 1], where 0 = deep sulcus valley, 1 = rounded gyrus crest.
 */
export function corticalFoldPattern(x: number, y: number, z: number): number {
  // Domain warp so folds meander organically like real cerebral convolutions (gyri & sulci)
  const warpFreq = 1.85;
  const wx = fbm3D(x * warpFreq + 3.1, y * warpFreq + 1.7, z * warpFreq + 0.9, 2) * 0.62;
  const wy = fbm3D(x * warpFreq - 2.4, y * warpFreq + 5.2, z * warpFreq - 1.3, 2) * 0.62;
  const wz = fbm3D(x * warpFreq + 1.2, y * warpFreq - 3.8, z * warpFreq + 4.4, 2) * 0.62;

  const px = x * 3.15 + wx;
  const py = y * 3.15 + wy;
  const pz = z * 3.15 + wz;

  // Primary sinuous gyri bands
  const n1 = noise3D(px, py, pz);
  // Secondary finer cortical folds
  const n2 = noise3D(px * 1.85 + 7.3, py * 1.85 - 4.1, pz * 1.85 + 2.8);

  // Convert zero-crossings into narrow crisp sulcal valleys and broad rounded pillowy gyri crests
  const ridge1 = Math.pow(Math.min(1, Math.abs(n1) * 2.15), 0.46);
  const ridge2 = Math.pow(Math.min(1, Math.abs(n2) * 2.0), 0.54);

  const combined = ridge1 * 0.76 + ridge2 * 0.24;
  return Math.max(0, Math.min(1, combined));
}
