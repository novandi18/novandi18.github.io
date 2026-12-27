/**
 * Monotone cubic through given points (Fritsch-Carlson): continuous velocity, no overshoot,
 * flat where the data turns around. Input outside the range is clamped.
 */
export class MonotoneCurve {
  private readonly slopes: number[] = [];

  constructor(
    private readonly x: readonly number[],
    private readonly y: readonly number[],
  ) {
    if (x.length < 2 || x.length !== y.length) throw new Error('A curve needs at least two points');
    const d: number[] = [];
    for (let i = 0; i < x.length - 1; i++) {
      if (!(x[i + 1]! > x[i]!)) throw new Error('Curve positions must be increasing');
      d.push((y[i + 1]! - y[i]!) / (x[i + 1]! - x[i]!));
    }
    this.slopes.push(d[0]!);
    for (let i = 1; i < d.length; i++) {
      const a = d[i - 1]!;
      const b = d[i]!;
      this.slopes.push(a * b <= 0 ? 0 : (2 * a * b) / (a + b));
    }
    this.slopes.push(d[d.length - 1]!);
  }

  at(position: number): number {
    const { x, y, slopes } = this;
    const last = x.length - 1;
    // Also sends NaN to the start.
    if (!(position > x[0]!)) return y[0]!;
    if (position >= x[last]!) return y[last]!;
    let i = 0;
    while (position > x[i + 1]!) i++;
    const h = x[i + 1]! - x[i]!;
    const s = (position - x[i]!) / h;
    const s2 = s * s;
    const s3 = s2 * s;
    return (
      (2 * s3 - 3 * s2 + 1) * y[i]! +
      (s3 - 2 * s2 + s) * h * slopes[i]! +
      (3 * s2 - 2 * s3) * y[i + 1]! +
      (s3 - s2) * h * slopes[i + 1]!
    );
  }
}
