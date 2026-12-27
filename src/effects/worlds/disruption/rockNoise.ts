import { createRng } from '../../../utils/rng';

/** CPU noise for geometry building. Allocation-free per sample, deterministic per seed. */
export interface RockNoise {
  /** Perlin gradient noise, roughly -1..1, smooth. */
  smooth(x: number, y: number, z: number): number;
  /** Linearly interpolated value noise, -1..1. Its creases read as broken stone, not as waves. */
  chipped(x: number, y: number, z: number): number;
}

export function createRockNoise(seed: number): RockNoise {
  const rng = createRng(seed ^ 0x5bd1e995);
  const perm = new Uint8Array(512);
  const value = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    perm[i] = i;
    value[i] = rng.next() * 2 - 1;
  }
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    const held = perm[i]!;
    perm[i] = perm[j]!;
    perm[j] = held;
  }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i]!;

  const grad = (hash: number, x: number, y: number, z: number): number => {
    const h = hash & 15;
    const u = h < 8 ? x : y;
    const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
    return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
  };

  const smooth = (px: number, py: number, pz: number): number => {
    const fx = Math.floor(px);
    const fy = Math.floor(py);
    const fz = Math.floor(pz);
    const ix = fx & 255;
    const iy = fy & 255;
    const iz = fz & 255;
    const x = px - fx;
    const y = py - fy;
    const z = pz - fz;
    const u = x * x * x * (x * (x * 6 - 15) + 10);
    const v = y * y * y * (y * (y * 6 - 15) + 10);
    const w = z * z * z * (z * (z * 6 - 15) + 10);
    const a = perm[ix]! + iy;
    const b = perm[ix + 1]! + iy;
    const aa = perm[a]! + iz;
    const ab = perm[a + 1]! + iz;
    const ba = perm[b]! + iz;
    const bb = perm[b + 1]! + iz;
    const x00 = grad(perm[aa]!, x, y, z);
    const x10 = grad(perm[ab]!, x, y - 1, z);
    const x01 = grad(perm[aa + 1]!, x, y, z - 1);
    const x11 = grad(perm[ab + 1]!, x, y - 1, z - 1);
    const y0 = x00 + u * (grad(perm[ba]!, x - 1, y, z) - x00);
    const y1 = x10 + u * (grad(perm[bb]!, x - 1, y - 1, z) - x10);
    const y2 = x01 + u * (grad(perm[ba + 1]!, x - 1, y, z - 1) - x01);
    const y3 = x11 + u * (grad(perm[bb + 1]!, x - 1, y - 1, z - 1) - x11);
    const z0 = y0 + v * (y1 - y0);
    return z0 + w * (y2 + v * (y3 - y2) - z0);
  };

  const chipped = (px: number, py: number, pz: number): number => {
    const fx = Math.floor(px);
    const fy = Math.floor(py);
    const fz = Math.floor(pz);
    const ix = fx & 255;
    const iy = fy & 255;
    const iz = fz & 255;
    const x = px - fx;
    const y = py - fy;
    const z = pz - fz;
    const a = perm[ix]! + iy;
    const b = perm[ix + 1]! + iy;
    const aa = perm[a]! + iz;
    const ab = perm[a + 1]! + iz;
    const ba = perm[b]! + iz;
    const bb = perm[b + 1]! + iz;
    const v = (i: number): number => value[perm[i]!]!;
    const x00 = v(aa) + x * (v(ba) - v(aa));
    const x10 = v(ab) + x * (v(bb) - v(ab));
    const x01 = v(aa + 1) + x * (v(ba + 1) - v(aa + 1));
    const x11 = v(ab + 1) + x * (v(bb + 1) - v(ab + 1));
    const y0 = x00 + y * (x10 - x00);
    return y0 + z * (x01 + y * (x11 - x01) - y0);
  };

  return { smooth, chipped };
}
