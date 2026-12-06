// Seeded chance: a Mulberry32 generator plus a coordinate hash that needs no state.
// The same seed always grows the same sector, so a survey can be replayed exactly and
// the four stills come out byte-identical every run.

/** Mulberry32: a tiny, fast seeded generator. Hands out floats in [0, 1). */
class Mulberry {
  constructor(seed) {
    this.seedState = seed | 0;
  }
  draw() {
    this.seedState = (this.seedState + 0x6d2b79f5) | 0;
    let t = Math.imul(this.seedState ^ (this.seedState >>> 15), 1 | this.seedState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** A float in [low, high). */
  between(low, high) {
    return low + this.draw() * (high - low);
  }
  /** A whole number in [low, high]. */
  whole(low, high) {
    return Math.floor(this.between(low, high + 1));
  }
  /** One element of a list, picked at random. */
  choose(list) {
    return list[Math.floor(this.draw() * list.length)];
  }
}

/** Build a generator from a seed. */
function makeRng(seed) {
  return new Mulberry(seed);
}

/**
 * A deterministic hash of two whole coordinates into [0, 1). Same inputs, same
 * output, no generator state — used for per-sector details (star twinkle, ground
 * speckle) that must not depend on the order things are drawn in.
 */
function hashPair(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}
