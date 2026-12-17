export type Noise2DFn = (x: number, z: number) => number;

/**
 * Deterministic Mulberry32 pseudo-random number generator returning values in [0, 1).
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const F2 = 0.5 * (Math.sqrt(3) - 1);
const G2 = (3 - Math.sqrt(3)) / 6;

const GRAD2: ReadonlyArray<readonly [number, number]> = [
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/**
 * Creates a deterministic seeded 2D Simplex-style noise function returning values in [-1, 1].
 */
export function createNoise2D(seed: number): Noise2DFn {
  const rng = createSeededRng(seed);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    p[i] = i;
  }
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = p[i];
    p[i] = p[j];
    p[j] = tmp;
  }

  const perm = new Uint8Array(512);
  const permMod8 = new Uint8Array(512);
  for (let i = 0; i < 512; i++) {
    perm[i] = p[i & 255];
    permMod8[i] = perm[i] & 7;
  }

  return (x: number, z: number): number => {
    const s = (x + z) * F2;
    const i = Math.floor(x + s);
    const j = Math.floor(z + s);

    const t = (i + j) * G2;
    const X0 = i - t;
    const Z0 = j - t;
    const x0 = x - X0;
    const z0 = z - Z0;

    const i1 = x0 > z0 ? 1 : 0;
    const j1 = x0 > z0 ? 0 : 1;

    const x1 = x0 - i1 + G2;
    const z1 = z0 - j1 + G2;
    const x2 = x0 - 1.0 + 2.0 * G2;
    const z2 = z0 - 1.0 + 2.0 * G2;

    const ii = i & 255;
    const jj = j & 255;

    let n0 = 0;
    let t0 = 0.5 - x0 * x0 - z0 * z0;
    if (t0 > 0) {
      t0 *= t0;
      const g0 = GRAD2[permMod8[ii + perm[jj]]];
      n0 = t0 * t0 * (g0[0] * x0 + g0[1] * z0);
    }

    let n1 = 0;
    let t1 = 0.5 - x1 * x1 - z1 * z1;
    if (t1 > 0) {
      t1 *= t1;
      const g1 = GRAD2[permMod8[ii + i1 + perm[jj + j1]]];
      n1 = t1 * t1 * (g1[0] * x1 + g1[1] * z1);
    }

    let n2 = 0;
    let t2 = 0.5 - x2 * x2 - z2 * z2;
    if (t2 > 0) {
      t2 *= t2;
      const g2 = GRAD2[permMod8[ii + 1 + perm[jj + 1]]];
      n2 = t2 * t2 * (g2[0] * x2 + g2[1] * z2);
    }

    const value = 70.0 * (n0 + n1 + n2);
    return value < -1 ? -1 : value > 1 ? 1 : value;
  };
}

/**
 * Fractal Brownian Motion (FBM) helper combining multiple octaves of 2D noise.
 * Returns normalized values in [-1, 1].
 */
export function fbm2D(
  noise: Noise2DFn,
  x: number,
  z: number,
  octaves = 4,
  lacunarity = 2.0,
  gain = 0.5
): number {
  let amplitude = 1.0;
  let frequency = 1.0;
  let sum = 0.0;
  let maxAmplitude = 0.0;

  for (let o = 0; o < octaves; o++) {
    sum += noise(x * frequency, z * frequency) * amplitude;
    maxAmplitude += amplitude;
    amplitude *= gain;
    frequency *= lacunarity;
  }

  if (maxAmplitude === 0) return 0;
  const normalized = sum / maxAmplitude;
  return normalized < -1 ? -1 : normalized > 1 ? 1 : normalized;
}
