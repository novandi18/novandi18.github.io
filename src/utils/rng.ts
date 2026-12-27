/** Seeded RNG (mulberry32). Every placement in the universe is reproducible from its seed. */
export interface Rng {
  /** Uniform in [0, 1). */
  next(): number;
  range(min: number, max: number): number;
  /** Approximately normal, mean 0, standard deviation 1. */
  gaussian(): number;
  /** Uniformly distributed unit vector. */
  unitVector(): [number, number, number];
}

export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (min, max) => min + (max - min) * next(),
    gaussian: () => {
      const u = Math.max(next(), 1e-9);
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * next());
    },
    unitVector: () => {
      const z = next() * 2 - 1;
      const a = next() * Math.PI * 2;
      const r = Math.sqrt(Math.max(0, 1 - z * z));
      return [r * Math.cos(a), r * Math.sin(a), z];
    },
  };
}
