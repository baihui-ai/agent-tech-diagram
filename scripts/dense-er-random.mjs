/** Integer-seeded MT19937 compatible with Python's documented Random interface.
 * This is an algorithm implementation; no Python executable or saved draws. */
export function sourceRandom(seed = 101) {
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw Error("ER_RANDOM_SEED");
  const mt = new Uint32Array(624);
  mt[0] = 19650218;
  for (let i = 1; i < 624; i++)
    mt[i] = (Math.imul(1812433253, mt[i - 1] ^ (mt[i - 1] >>> 30)) + i) >>> 0;
  let i = 1;
  for (let k = 624; k > 0; k--) {
    mt[i] =
      ((mt[i] ^ Math.imul(mt[i - 1] ^ (mt[i - 1] >>> 30), 1664525)) + seed) >>>
      0;
    if (++i >= 624) {
      mt[0] = mt[623];
      i = 1;
    }
  }
  for (let k = 623; k > 0; k--) {
    mt[i] =
      ((mt[i] ^ Math.imul(mt[i - 1] ^ (mt[i - 1] >>> 30), 1566083941)) - i) >>>
      0;
    if (++i >= 624) {
      mt[0] = mt[623];
      i = 1;
    }
  }
  mt[0] = 0x80000000;
  let index = 624;
  const word = () => {
      if (index >= 624) {
        for (let k = 0; k < 624; k++) {
          const y = (mt[k] & 0x80000000) | (mt[(k + 1) % 624] & 0x7fffffff);
          mt[k] =
            (mt[(k + 397) % 624] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0)) >>> 0;
        }
        index = 0;
      }
      let y = mt[index++];
      y ^= y >>> 11;
      y ^= (y << 7) & 0x9d2c5680;
      y ^= (y << 15) & 0xefc60000;
      y ^= y >>> 18;
      return y >>> 0;
    },
    random = () =>
      ((word() >>> 5) * 67108864 + (word() >>> 6)) / 9007199254740992;
  random.below = (n) => {
    if (!Number.isSafeInteger(n) || n < 1 || n > 0xffffffff)
      throw Error("ER_RANDOM_RANGE");
    const bits = 32 - Math.clz32(n);
    let v;
    do {
      v = word() >>> (32 - bits);
    } while (v >= n);
    return v;
  };
  random.sample = (values, count) => {
    if (count < 0 || count > values.length) throw Error("ER_RANDOM_SAMPLE");
    const pool = [...values],
      result = [];
    for (let k = 0; k < count; k++) {
      const j = random.below(pool.length - k);
      result.push(pool[j]);
      pool[j] = pool[pool.length - k - 1];
    }
    return result;
  };
  return random;
}
export function shuffle(values, random) {
  const a = [...values];
  for (let i = a.length - 1; i > 0; i--) {
    const j = random.below(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
