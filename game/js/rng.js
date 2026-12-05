// Seeded randomness: Mulberry32, plus a deterministic hash for sector coordinates. The same
// seed always builds the same sector, so replays are reproducible.

/** Mulberry32: a small fast seeded generator. Returns floats in [0, 1). */
class SeededRng {
  constructor(seed) {
    this.a = seed | 0;
  }
  next() {
    this.a = (this.a + 0x6d2b79f5) | 0;
    let t = Math.imul(this.a ^ (this.a >>> 15), 1 | this.a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** A float in [min, max). */
  range(min, max) {
    return min + this.next() * (max - min);
  }
  /** An integer in [min, max]. */
  int(min, max) {
    return Math.floor(this.range(min, max + 1));
  }
  /** Pick one element of an array. */
  pick(array) {
    return array[Math.floor(this.next() * array.length)];
  }
}

/** Create a generator from a seed. */
function createRng(seed) {
  return new SeededRng(seed);
}

/**
 * Deterministic hash of two integer coordinates into [0, 1). Same inputs, same output, no RNG
 * state — used for per-sector details (star twinkle, speckle) that must not depend on call order.
 */
function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}
