// Canonical MT19937 plus explicitly defined portable shuffle/real sampling.
export class MT19937 {
  constructor(seed = 7301) {
    if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) throw Error('USECASE_SEED');
    this.s = new Uint32Array(624);
    this.s[0] = seed;
    for (let i = 1; i < 624; i++)
      this.s[i] = (Math.imul(1812433253, this.s[i - 1] ^ (this.s[i - 1] >>> 30)) + i) >>> 0;
    this.i = 624;
  }
  uint() {
    if (this.i >= 624) {
      for (let i = 0; i < 624; i++) {
        const v = (this.s[i] & 0x80000000) | (this.s[(i + 1) % 624] & 0x7fffffff);
        this.s[i] = (this.s[(i + 397) % 624] ^ (v >>> 1) ^ (v & 1 ? 0x9908b0df : 0)) >>> 0;
      }
      this.i = 0;
    }
    let y = this.s[this.i++];
    y ^= y >>> 11;
    y ^= (y << 7) & 0x9d2c5680;
    y ^= (y << 15) & 0xefc60000;
    y ^= y >>> 18;
    return y >>> 0;
  }
  real() {
    return this.uint() / 4294967296;
  }
  uniform(max) {
    if (!Number.isSafeInteger(max) || max < 0 || max > 0x7fffffff)
      throw Error('USECASE_RANDOM_BOUND');
    if (!max) return 0;
    const bits = Math.ceil(Math.log2(max + 1)),
      mask = 2 ** bits - 1;
    let v;
    do {
      v = this.uint() & mask;
    } while (v > max);
    return v;
  }
  shuffle(values, start = 0, end = values.length) {
    for (let i = start; i < end - 1; i++) {
      const j = i + this.uniform(end - i - 1);
      [values[i], values[j]] = [values[j], values[i]];
    }
    return values;
  }
}
