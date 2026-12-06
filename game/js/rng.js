// Deterministic randomness for the survey: a Mulberry32 generator plus a coordinate hash.
// One seed always rebuilds the same sector, so any survey can be replayed exactly.

/** Mulberry32 in a small wrapper. `next()` yields floats in [0, 1). */
class MulberryRng {
  constructor(seedValue) {
    this.word = seedValue | 0;
  }
  next() {
    this.word = (this.word + 0x6d2b79f5) | 0;
    let mixed = Math.imul(this.word ^ (this.word >>> 15), 1 | this.word);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  }
  /** A float in [low, high). */
  range(low, high) {
    return low + this.next() * (high - low);
  }
  /** A whole number in [low, high]. */
  int(low, high) {
    return Math.floor(this.range(low, high + 1));
  }
  /** One entry chosen from a list. */
  pick(list) {
    return list[Math.floor(this.next() * list.length)];
  }
}

/** Build a generator from a seed. */
function createRng(seedValue) {
  return new MulberryRng(seedValue);
}

/**
 * A coordinate hash into [0, 1): same pair of integers, same result, no stored state.
 * Drives per-spot details (star twinkle, ground speckle) that must not depend on call order.
 */
function hash2(cx, cy) {
  let h = (cx * 374761393 + cy * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}
