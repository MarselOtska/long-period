'use strict';
// CPU twin of SURF in shaders.js: the rideable face only (segment D).
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const V = {
  add: (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  mix: (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)],
};
const wave = {
  xb: 0, Hm: 9, t: 0,
  chop(x, z) { const t = this.t; return .30 * Math.sin(x * .071 + z * .10 + t * .8) + .22 * Math.sin(x * -.11 + z * .16 + t * 1.1) + .12 * Math.sin(x * .21 + z * .27 + t * 1.7); },
  section(x) {
    const Hm = this.Hm, d = this.xb - x, a = Math.max(-d, 0);
    const H = Hm * mix(.34, 1, Math.exp(-a * a / 28900)) * (1 + .05 * Math.sin(x * .021) + .035 * Math.sin(x * .053 + 1.3));
    const e = sstep(-6.5 * Hm, .3 * Hm, d), tau = Math.max(clamp(d / (1.7 * Hm), 0, 1), .015);
    return { d, H, e, tau, col: sstep(4.5 * Hm, 8 * Hm, d), th: .085 * H * sstep(.015, .3, tau), W: H * mix(2.4, 1.25, e), R: 1.15 * H, bh: H * mix(.55, .3, sstep(100, 500, d)) };
  },
  face(x, r, s = this.section(x)) {
    const { H, e, W, th, col, bh } = s, c = Math.min(r, 1), f = c * Math.PI / 2;
    const z0 = W * r, y0 = H * (.5 + .5 * Math.cos(c * Math.PI));
    const z1 = r < 1 ? W * (1 - Math.cos(f)) - .16 * H * Math.sin(2 * f) * e * e : W * r, y1 = (H - th) * (1 - Math.sin(f));
    let z = mix(z0, z1, e), y = mix(y0, y1, e);
    y += sstep(1.2, 2.6, r) * this.chop(x, z);
    const k = (.6 + .4 * c) * Math.PI / 2;
    return [x, mix(y, bh * Math.cos(k), col), mix(z, 1.3 * H * Math.sin(k) + Math.max(r - 1, 0) * W, col)];
  },
  // surface frame: X along the line, D down the face, N out of the water, L = metres per unit r
  frame(x, r) {
    const p = this.face(x, r), a = this.face(x, r + .01), b = this.face(x, Math.max(r - .01, 0));
    let D = V.sub(a, b); const L = V.len(D) / (r + .01 - Math.max(r - .01, 0)); D = V.norm(D);
    const X = V.norm(V.sub([1, 0, 0], V.mul(D, D[0])));
    return { p, D, X, N: V.norm(V.cross(D, X)), L };
  },
  // lowest crossing of the vertical line at z, i.e. what you land on
  drop(x, z) {
    const s = this.section(x); let r = clamp(z / s.W, 1, 40) + .4, prev = this.face(x, r, s);
    if (z >= prev[2]) return { r, y: prev[1] };
    for (; r > .06; r -= .03) { const p = this.face(x, r, s); if (p[2] <= z) return { r, y: mix(p[1], prev[1], (z - p[2]) / Math.max(prev[2] - p[2], 1e-4)) }; prev = p; }
    return { r: .06, y: s.H };
  },
};
