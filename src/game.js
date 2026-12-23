'use strict';
const $ = id => document.getElementById(id), rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer:coarse)').matches;
const PEEL = 12.5;
const G = { mode: 'load', t: 0, bot: true, score: 0, mult: 1, chain: 0, set: 1, time: 0, best: 0, stats: null };
try { G.best = +localStorage.getItem('longperiod.best') || 0; } catch { }
const K = { l: 0, r: 0, u: 0, d: 0, s: 0 }, tapped = {};
const me = {}, cam = { p: [0, 5, 10], look: [0, 0, 0], off: [-8, 3, 4], lo: [5, 1, 0], roll: 0, fov: 1.15, shake: 0 };
let trail = [], wet = 0, fade = 0, slow = 1;

function reset(bot) {
  G.bot = bot; G.score = 0; G.mult = 1; G.chain = 0; G.set = 1; G.time = 0; G.stats = { air: 0, tube: 0, turns: 0, combo: 1 };
  wave.Hm = bot ? 11 : 9; if (wave.xb > 8000) wave.xb = 0;
  Object.assign(me, { x: wave.xb + (bot ? 14 : 26), r: .16, vx: PEEL + 1, vd: 5, psi: -.5, turn: 0, st: 'ride', p: [0, 0, 0], v: [PEEL, 0, 0], axe: 0, tube: 0, tubeGone: 0, spin: 0, flip: 0, yaw: 0, airT: 0, grab: 0, grabT: 0, cr: .4, lean: 0, N: [0, 1, 0], F: [1, 0, 0], S: [0, 0, 1], top: 0, turnFrom: 0, dead: 0, landed: 0, sw: 0, want: .5, wantT: 0 });
  trail = []; for (const k in tapped) delete tapped[k];
}
function award(name, pts, sub) {
  if (G.bot) return; G.chain = 5; const got = Math.round(pts * G.mult / 10) * 10; G.score += got;
  const c = $('call'); c.innerHTML = ''; c.append(name); const s = document.createElement('small'); s.textContent = (sub ? sub + '  ' : '') + '+' + got.toLocaleString('en'); c.append(s); c.classList.remove('go'); void c.offsetWidth; c.classList.add('go');
  G.mult = Math.min(8, G.mult + .5); G.stats.combo = Math.max(G.stats.combo, G.mult);
}
function say(t, s) { const c = $('call'); c.innerHTML = ''; c.append(t); const e = document.createElement('small'); e.textContent = s; c.append(e); c.classList.remove('go'); void c.offsetWidth; c.classList.add('go'); }

// ---------- rider ----------
function botInput() {
  const d = wave.xb - me.x; if (me.st === 'air') return { steer: 0, u: 0, dn: 0, sp: me.airT > .2 && me.airT < me.airLen - .5 ? 1 : 0 };
  if ((me.wantT -= 1 / 120) < 0) { me.wantT = rnd(1.1, 2.1); me.want = me.want > .5 ? rnd(.12, .3) : rnd(.7, .95); if (Math.random() < .22 && d < 2) me.want = -.3; }
  let w = me.want; if (d > 8) w = clamp(w, .52, .68);
  const aim = clamp((me.r - w) * 3.2, -.95, d > 8 ? .35 : 1.15);
  return { steer: clamp((aim - me.psi) * 3, -1, 1), u: d > 4 ? 1 : 0, dn: d < -20 ? 1 : 0, sp: 0 };
}
function step(dt) {
  wave.t += dt; const I = G.bot ? botInput() : { steer: K.l - K.r + (K.ax || 0), u: K.u || K.s, dn: K.d, sp: K.s }; I.steer = clamp(I.steer, -1, 1);
  const d = wave.xb - me.x, Hm = wave.Hm, peel = PEEL + (G.bot ? 0 : (G.set - 1) * .75);
  const s = wave.section(me.x);
  wave.xb += dt * peel * (1 + .55 * sstep(22, 80, -d)) * (me.tube > 0 ? .95 : 1);
  if (!G.bot && G.mode === 'play' && me.st !== 'dead') {
    G.time += dt; if ((G.chain -= dt) < 0) G.mult = 1; if (d > -25) G.score += dt * 40; // only near the curl: cruising the shoulder earns nothing
    if (G.time > G.set * 32) { G.set++; say('Set ' + G.set, 'Bigger, and peeling faster'); audio.hit(300, 2.5, .5); }
    wave.Hm += (Math.min(9 + (G.set - 1) * 1.5, 18) - wave.Hm) * dt * .25;
  }
  me.turn = 0;
  if (me.st === 'ride') {
    const f = wave.frame(me.x, me.r), sa = -f.D[1];
    let sp = Math.hypot(me.vx, me.vd), a = Math.atan2(-me.vd, me.vx);
    const rate = 2.7 * I.steer; me.psi += rate * dt; if (Math.abs(I.steer) < .1) me.psi *= Math.exp(-1.5 * dt); me.psi = clamp(me.psi, -2.1, 1.75);
    const da = (me.psi - a) * (1 - Math.exp(-5.5 * dt)); a += da; sp *= 1 - Math.abs(da) * .07; me.turn = da / dt;
    const goal = peel + 2.8 + (I.u ? 4.2 : 0) - (I.dn ? 9 : 0); sp += (goal - sp) * dt * (I.dn ? 1.1 : .42); sp = clamp(sp, 3, 31);
    me.vx = Math.cos(a) * sp; me.vd = -Math.sin(a) * sp + (9.8 * sa * 1.12 - 5.7) * dt;
    me.x += me.vx * dt; me.r += me.vd * dt / f.L; me.r = Math.min(me.r, 5);
    // turns
    if (me.r < .36 && me.psi > .55) { me.top = 1; me.turnFrom = me.psi; }
    if (me.top && me.psi < -.25) { me.top = 0; if (me.r < .5 && me.turnFrom > .7) { G.stats.turns++; const near = Math.abs(d) < 9; award(near ? 'Under the lip' : 'Off the top', near ? 450 : 220); burst(me.p, 40, 6); audio.hit(4200, .5, .3, 'bandpass'); } }
    if (me.r > .6) me.top = 0;
    if (me.psi < -1.95 && !me.cut) { me.cut = 1; award('Cutback', 300); G.stats.turns++; } if (me.psi > -.6) me.cut = 0;
    // crest: fly or get turned back down
    if (me.r < .05) {
      if (-me.vd > 5.5 && s.tau < .4 && s.col < .1) launch(f);
      else { me.r = .05; me.vd = Math.max(me.vd, 1.5); me.psi = Math.min(me.psi, -.15); }
    }
    if (s.tau > .3 && me.r < .16) { me.r = .16; me.vd = Math.max(me.vd, 1); me.psi = Math.min(me.psi, .1); }
    const g = wave.frame(me.x, me.r); me.p = g.p; me.v = V.add(V.mul(g.X, me.vx), g.D, me.vd); me.fr = g;
    // the lip and the tube
    const head = me.p[1] + 1, t = Math.sqrt(clamp((s.H - head) / (.97 * s.H), 0, 1)), zc = s.R * t, down = s.tau >= t;
    const inside = s.tau > .6 && me.p[2] < zc - .4 && s.col < .35;
    if (inside) { me.tube += dt; me.tubeGone = 0; if (!G.bot) { G.score += dt * 260 * G.mult; G.stats.tube += dt; G.chain = 5; } }
    else if (me.tube > 0 && (me.tubeGone += dt) > .35) { if (me.tube > .7) { award('Barrel', me.tube * 700, me.tube.toFixed(1) + ' s'); audio.hit(900, 1.4, .7); spit(); } me.tube = 0; }
    const bad = (down && Math.abs(me.p[2] - zc) < .7 && s.d > 2) || (s.d > 2.2 * Hm && !inside) || s.d > 5.5 * Hm; me.axe = bad ? me.axe + dt : Math.max(0, me.axe - dt * 2);
    if (me.axe > .4) { if (G.bot) { me.x = wave.xb + 14; me.r = .4; me.axe = 0; trail = []; cam.p[0] = me.x; } else die(s.d > 5 * Hm ? 'Too deep. The tube shut.' : inside || s.d < 2.2 * Hm ? 'Axed by the lip.' : 'Caught in the whitewater.'); }
  } else if (me.st === 'air') {
    me.airT += dt; me.v[1] -= 12.5 * dt; me.p = V.add(me.p, me.v, dt); me.x = me.p[0]; me.vx = me.v[0];
    if (!G.bot) { me.spin += I.steer * 7.4 * dt; const fl = (tapped.u && K.u ? 1 : 0) - (tapped.d && K.d ? 1 : 0); me.flip += fl * 6.6 * dt; if (!I.steer) me.spin = ease(me.spin, dt); if (!fl) me.flip = ease(me.flip, dt); }
    me.grab += ((I.sp ? 1 : 0) - me.grab) * Math.min(1, dt * 10); if (me.grab > .6) me.grabT += dt;
    const h = wave.drop(me.x, me.p[2]); if (me.v[1] < 0 && me.p[1] <= h.y + .05) land(h);
  } else { me.dead += dt; me.v[1] -= 9 * dt; me.v = V.mul(me.v, Math.exp(-1.2 * dt)); me.p = V.add(me.p, me.v, dt); const h = wave.drop(me.p[0], me.p[2]); if (me.p[1] < h.y - .5) me.p[1] = h.y - .5; }
  me.landed = Math.max(0, me.landed - dt * 2.2);
  orient(dt, I); spray(dt, s);
}
const TAU = Math.PI * 2, ease = (a, dt) => { const g = Math.round(a / TAU) * TAU; return a + (g - a) * (1 - Math.exp(-6 * dt)); };
function launch(f) {
  me.st = 'air'; me.airT = me.top = 0; me.spin = me.flip = me.grabT = 0; me.psi0 = me.psi; delete tapped.u; delete tapped.d; me.launchY = me.p[1];
  const vy = clamp(-me.vd * .92, 7, 15), vx = Math.max(me.vx, PEEL + 4); let T = 1.4; for (let i = 0; i < 4; i++) { const y = wave.face(me.x + vx * T, .36)[1]; T = (vy + Math.sqrt(Math.max(vy * vy + 25 * (f.p[1] - y), 1))) / 12.5; }
  const z = wave.face(me.x + vx * T, .36)[2]; me.airLen = T; me.v = [vx, vy, (z - f.p[2]) / T]; me.p = V.add(f.p, [0, .15, 0]); burst(me.p, 50, 7); audio.hit(3000, .6, .35, 'bandpass');
}
function land(h) {
  const n = Math.round(me.spin / TAU), m = Math.round(me.flip / TAU), off = Math.abs(me.spin - n * TAU) + Math.abs(me.flip - m * TAU);
  me.st = 'ride'; me.r = clamp(h.r, .12, 4); const f = wave.frame(me.x, me.r); me.vx = me.v[0]; me.vd = clamp(V.dot(me.v, f.D), 2, 14); me.psi = -.45; me.p = f.p; me.landed = 1; burst(me.p, 110, 8); audio.hit(1400, .8, .7);
  cam.shake = .5; if (off > 1.25 && !G.bot) return die('Landed sideways.');
  G.stats.air = Math.max(G.stats.air, me.airT); if (me.airT < .5) return;
  const parts = []; if (m) parts.push(Math.abs(m) > 1 ? 'Double flip' : m > 0 ? 'Front flip' : 'Backflip'); if (n) parts.push(Math.abs(n) * 360 + ''); if (me.grabT > .3) parts.push('grab');
  award(parts.length ? parts.join(' ').replace(/^grab/, 'Grab') : 'Air', 300 + me.airT * 220 + Math.abs(n) * 700 + Math.abs(m) * 900 + Math.min(me.grabT, 2) * 350, me.airT.toFixed(1) + ' s' + (off > .6 ? ', sketchy' : ''));
}
function die(why) {
  me.st = 'dead'; me.dead = 0; me.v = [me.vx * .7, 5, 3]; burst(me.p, 260, 10); audio.hit(700, 2.2, 1); cam.shake = 1; G.why = why; me.tube = 0;
}
function orient(dt, I) {
  let X, D, N, psi = me.psi, lean = 0;
  if (me.st === 'ride') { ({ X, D, N } = me.fr); lean = clamp(me.turn * .30, -.75, .75); }
  else { N = V.norm(V.mix(me.N0 || [0, 1, 0], [0, .92, .4], clamp(me.airT * 2.5, 0, 1))); D = V.norm(V.cross([1, 0, 0], N)); X = V.cross(N, D); psi = me.st === 'air' ? mix(me.psi0, -.5, sstep(0, me.airLen, me.airT)) + me.spin : me.psi + me.dead * 5; }
  if (me.st === 'ride') me.N0 = N;
  me.lean += (lean - me.lean) * Math.min(1, dt * 9); let F = V.add(V.mul(X, Math.cos(psi)), D, -Math.sin(psi)), S = V.cross(F, N);
  const c = Math.cos(me.lean), s = Math.sin(me.lean); [N, S] = [V.add(V.mul(N, c), S, -s), V.add(V.mul(S, c), N, s)];
  const fl = me.st === 'air' ? -me.flip : me.st === 'dead' ? me.dead * 4 : 0; if (fl) { const a = Math.cos(fl), b = Math.sin(fl);[F, N] = [V.add(V.mul(F, a), N, b), V.add(V.mul(N, a), F, -b)]; }
  const k = me.st === 'air' || me.st === 'dead' ? 1 : Math.min(1, dt * 22); N = V.norm(V.mix(me.N, N, k)); F = V.mix(me.F, F, k); F = V.norm(V.add(F, N, -V.dot(F, N))); me.N = N; me.F = F; me.S = V.cross(F, N);
  const cr = me.st === 'air' ? .55 + me.grab * .4 : clamp(.42 + Math.abs(me.lean) * .55 + (I.u ? .18 : 0) + (me.tube > 0 ? .3 : 0) + me.landed * .45 - (I.dn ? .15 : 0), 0, 1); me.cr += (cr - me.cr) * Math.min(1, dt * 8);
}
function pose() {
  const c = me.cr, g = me.grab * (me.st === 'air' ? 1 : 0), w = Math.sin(G.t * 2.3) * .025, L = me.lean, hy = .86 - .36 * c;
  const ff = [.36, .125, .02], bf = [-.42, .125, .03], hip = [-.07 - .04 * c, hy, .13 + .13 * c], chest = [.04 + .06 * c, hy + .40 - .07 * c, -.03 - .10 * c], neck = [chest[0] + .05, chest[1] + .15, chest[2] - .03], head = [neck[0] + .06, neck[1] + .12, neck[2] - .04];
  const ik = (a, b, l, m, bend) => { const d = V.sub(b, a), D = Math.min(V.len(d), l + m - .005), n = V.norm(d), h = (l * l - m * m + D * D) / (2 * D), k = Math.sqrt(Math.max(l * l - h * h, 0)); const p = V.norm(V.add(bend, n, -V.dot(bend, n))); return V.add(V.add(a, n, h), p, k); };
  const hf = V.add(hip, [.10, 0, -.01]), hb = V.add(hip, [-.10, 0, .01]), sf = V.add(chest, [.17, .05, -.02]), sb = V.add(chest, [-.17, .06, .02]);
  let hF = [chest[0] + .56, chest[1] + .02 + w - L * .28, chest[2] - .22], hB = [chest[0] - .56, chest[1] + .16 - w + L * .30, chest[2] - .10];
  if (me.tube > 0) hB = [chest[0] - .30, chest[1] - .10, chest[2] - .48]; hF = V.mix(hF, [.12, .13, -.24], g); hB = V.mix(hB, [chest[0] - .45, chest[1] + .50, chest[2] + .05], g);
  if (me.st === 'dead') { const a = me.dead * 9; hF[1] += Math.sin(a) * .5; hB[1] += Math.cos(a) * .5; }
  const reach = (s, h) => { const d = V.sub(h, s), l = V.len(d); return l > .56 ? V.add(s, d, .56 / l) : h; }; hF = reach(sf, hF); hB = reach(sb, hB);
  const J = [ff, hf, ik(hf, ff, .43, .43, [.35, .3, -1]), bf, hb, ik(hb, bf, .43, .43, [-.1, .3, -1]), hip, chest, sf, ik(sf, hF, .29, .28, [.1, -.7, .4]), hF, sb, ik(sb, hB, .29, .28, [-.1, -.7, .4]), hB, head, [0, 0, 0]];
  return new Float32Array(J.flat());
}

// ---------- spray ----------
function puff(x, y, z, vx, vy, vz, s0, s1, life, a, k = 0, g = 6, dr = .8) { if (R.parts.length < R.PMAX) R.parts.push({ x, y, z, vx, vy, vz, s0, s1, life, a, k, g, dr, t: 0, seed: Math.random() }); }
function burst(p, n, v) { for (let i = 0; i < n; i++) { const a = rnd(TAU), q = rnd(v); puff(p[0], p[1] + .1, p[2], me.vx * .75 + Math.cos(a) * q, rnd(.4, 1) * v, Math.sin(a) * q + 1, .05, rnd(.07, .17), rnd(.5, 1.2), .9, 1, 11, .5); if (i % 4 === 0) puff(p[0], p[1], p[2], me.vx * .6 + rnd(-3, 3), rnd(1, v * .6), rnd(-2, 3), .3, rnd(1, 2.2), rnd(.5, 1.1), .3, 0, 5, 1.2); } }
function spit() { for (let i = 0; i < 90; i++) puff(wave.xb - 6, rnd(1, 5), rnd(3, 8), PEEL + rnd(6, 24), rnd(-1, 4), rnd(-2, 3), .4, rnd(2, 4), rnd(.7, 1.6), .4, 0, 2, 1.1); }
const acc = {}; const every = (k, rate, dt, f) => { acc[k] = (acc[k] || 0) + rate * dt; while (acc[k] >= 1) { acc[k]--; f(); } };
function spray(dt, s) {
  const Hm = wave.Hm, xb = wave.xb;
  every('drift', 95, dt, () => { const d = rnd(-5 * Hm, .8 * Hm), x = xb - d, q = wave.section(x), k = Math.exp(-Math.max(-d, 0) / 26); puff(x, q.H + .1, rnd(-1, .4), rnd(-2, 2), rnd(1.5, 5) * (.5 + k), rnd(-13, -5), .25, rnd(1.6, 4.6) * (.4 + k), rnd(.8, 2.1), .30 * (.25 + k), 0, 2.5, .6); });
  every('impact', 170, dt, () => { const d = rnd(1.6 * Hm, 6 * Hm), q = wave.section(xb - d), j = rnd(1); puff(xb - d, .3, q.R * rnd(.95, 1.1), rnd(-3, 5), rnd(3, Hm * 1.0) * j + 2, rnd(-1, 8), .6, rnd(2.2, 5.5), rnd(.8, 1.9), .55, 0, 9, .5); });
  every('drops', 150, dt, () => { const d = rnd(1.4 * Hm, 4 * Hm), q = wave.section(xb - d); puff(xb - d, .3, q.R * rnd(.95, 1.1), rnd(-4, 7), rnd(5, Hm * 1.3), rnd(-2, 10), .06, rnd(.12, .34), rnd(.8, 1.7), .85, 1, 11, .3); });
  every('bore', 80, dt, () => { const d = rnd(5 * Hm, 16 * Hm), q = wave.section(xb - d); puff(xb - d, q.bh * rnd(.4, 1.1), rnd(0, 1.2 * q.H), rnd(-2, 4), rnd(2, 8), rnd(-3, 6), 1, rnd(3, 7), rnd(1, 2.4), .42, 0, 6, .6); });
  if (me.st === 'ride') {
    const sp = Math.hypot(me.vx, me.vd), tn = Math.min(Math.abs(me.turn) / 2.4, 1.2), side = Math.sign(me.turn) || 1, f = me.fr;
    every('rail', sp * 3 + tn * sp * 22, dt, () => { const b = rnd(-.8, .3), o = V.add(V.add(me.p, me.F, b), me.S, side * .22), q = rnd(.3, 1) * (1.5 + tn * 7), sv = V.add(V.mul(me.S, side * q), f.N, rnd(.5, 1) * (1 + tn * 5.5)); puff(o[0], o[1] + .05, o[2], me.v[0] * .55 + sv[0], me.v[1] * .4 + sv[1], me.v[2] * .4 + sv[2], .03, rnd(.04, .10) + tn * .04, rnd(.3, .9), .85, 1, 11, .5); });
    every('fan', tn * tn * sp * 4.5, dt, () => { const o = V.add(V.add(me.p, me.F, -.5), me.S, side * .3), q = rnd(2, 7) * tn, sv = V.add(V.mul(me.S, side * q), f.N, rnd(1.5, 5.5) * tn); puff(o[0], o[1], o[2], me.v[0] * .5 + sv[0], me.v[1] * .4 + sv[1], me.v[2] * .4 + sv[2], .18, rnd(.7, 1.9), rnd(.4, .9), .22, 0, 8, .9); });
  }
  const P = R.parts; let n = 0; for (let i = 0; i < P.length; i++) { const a = P[i]; a.t += dt; if (a.t >= a.life) continue; const k = 1 - a.dr * dt; a.vx *= k; a.vz *= k; a.vy = a.vy * k - a.g * dt; a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt; if (a.y < -1) continue; P[n++] = a; } P.length = n;
  // wake: points ride up the face with the water
  for (const e of trail) { e.age += dt; if (e.brk) continue; const f = wave.frame(e.x, e.r); e.r -= 5.5 * dt / f.L; e.f = f; } while (trail.length && (trail[0].age > 2.6 || trail[0].r < .03)) trail.shift();
  if (me.st === 'ride') { const l = trail[trail.length - 1]; if (!l || Math.hypot(me.p[0] - l.x0, me.p[2] - l.z0, me.p[1] - l.y0) > .5) { trail.push({ x: me.x - .4 * me.F[0], r: me.r, x0: me.p[0], y0: me.p[1], z0: me.p[2], age: 0, f: me.fr, w0: .13 + Math.min(Math.abs(me.turn), 2) * .13, v: (l ? l.v : 0) + .5 }); if (trail.length > 159) trail.shift(); } } else if (me.st === 'air' && me.airT < .05) trail = [];
}

// ---------- camera ----------
function camera(dt) {
  const air = me.st === 'air', tube = me.tube > .15; let off, lo;
  if (G.mode === 'title') { const a = G.t * .11; off = [15 + 5 * Math.sin(a), 1.7 + .5 * Math.sin(a * 1.7), 14 + 3 * Math.cos(a)]; lo = [-7, 3.1, -3]; }
  else if (me.st === 'dead') { off = [-8, 3.4, 6]; lo = [2, 0, 0]; }
  else if (tube) { off = [-4.7, 1.25, 1.1]; lo = [8, 1.5, .1]; }
  else { const p = clamp(me.psi, -1.3, 1.3) * (air ? -.25 : 1); off = [-7.4 * Math.cos(p * .5), air ? 1.6 : 2.35 - p * .8, 3.2 + 2.6 * Math.sin(p) + (air ? 7 : 0)]; lo = [6 * Math.cos(p * .6), air ? -.7 : 1.1 + .9 * Math.sin(p), -1.2 - 2.6 * Math.sin(p * .7)]; }
  const portrait = innerHeight > innerWidth ? 1.35 : 1, k = 1 - Math.exp(-dt * (tube ? 4 : 3.2)); cam.off = V.mix(cam.off, V.mul(off, G.mode === 'title' ? portrait * 1.05 : portrait), k); cam.lo = V.mix(cam.lo, lo, k);
  const b = 1 - Math.exp(-dt * 13); cam.a = cam.a ? [me.p[0], mix(cam.a[1], me.p[1], b), mix(cam.a[2], me.p[2], b)] : me.p;
  const p = V.add(cam.a, cam.off), s = wave.section(p[0]);
  // stay out of the wall, under the curtain, above the water
  if (G.mode !== 'title') for (let r = 1; r > .04; r -= .04) { const f = wave.face(p[0], r, s); if (f[1] >= p[1] - .8) { p[2] = Math.max(p[2], f[2] + 1.0); break; } }
  const t = Math.sqrt(clamp((s.H - p[1] - .4) / (.97 * s.H), 0, 1)); if (s.tau > t - .08 && G.mode === 'play' && me.st === 'ride') p[2] = Math.min(p[2], Math.max(s.R * t - 1.3, 1.5));
  p[1] = Math.max(p[1], wave.drop(p[0], p[2]).y + .85); const q = 1 - Math.exp(-dt * 16); cam.y = cam.y === undefined ? p[1] : mix(cam.y, p[1], q); cam.z = cam.z === undefined ? p[2] : mix(cam.z, p[2], q); p[1] = cam.y; p[2] = cam.z;
  cam.shake *= Math.exp(-dt * 3); const j = calm ? 0 : cam.shake * .35 + (tube ? .025 : 0) + .012; const T = G.t * 9; p[1] += Math.sin(T * 1.7) * j * .5; p[2] += Math.sin(T * 1.3 + 2) * j * .5;
  cam.p = p; cam.look = V.add(cam.a, cam.lo); cam.roll += ((G.mode === 'title' || calm ? 0 : clamp(me.lean * -.13, -.12, .12)) - cam.roll) * k;
  const sp = Math.hypot(me.vx, me.vd); cam.fov += ((G.mode === 'title' ? .92 : 1.05 + clamp((sp - 12) * .012, 0, .2) + (tube ? .14 : 0) + (innerHeight > innerWidth ? .22 : 0)) - cam.fov) * k;
}

// ---------- loop ----------
const show = (id, on) => $(id).classList.toggle('off', !on);
function setMode(m) { G.mode = m; show('title', m === 'title'); show('over', m === 'over'); show('pause', m === 'pause'); show('hud', m === 'play'); show('load', m === 'load'); }
function play() { audio.start(); reset(false); fade = 0; cam.a = null; cam.y = cam.z = undefined; cam.off = [-7, 2.5, 4]; cam.lo = [6, 0, -1]; wet = 0; setMode('play'); document.activeElement && document.activeElement.blur(); say('Set 1', touch ? 'Drag left side to carve. Hold right side to drive' : 'Left climbs the wall. Right drops down it'); }
function over() {
  const s = Math.round(G.score), nb = s > G.best; if (nb) { G.best = s; try { localStorage.setItem('longperiod.best', s); } catch { } }
  $('why').textContent = G.why + (nb ? ' New best.' : ''); $('fs').textContent = s.toLocaleString('en'); const S = G.stats, el = $('stats'); el.innerHTML = '';
  for (const [v, l] of [[S.tube.toFixed(1) + ' s', 'barrelled'], [S.air.toFixed(1) + ' s', 'longest air'], [S.turns, 'turns'], ['x' + S.combo, 'best chain'], [G.best.toLocaleString('en'), 'best']]) { const e = document.createElement('span'), b = document.createElement('b'); b.textContent = v; e.append(b, l); el.append(e); } setMode('over'); $('again').focus({ preventScroll: true });
}
let hudT = 0;
function hud(dt) {
  if ((hudT -= dt) > 0) return; hudT = .06; $('score').textContent = Math.round(G.score).toLocaleString('en'); $('mult').textContent = G.mult > 1 ? 'x' + G.mult : ''; $('ft').textContent = Math.round(wave.Hm * 3.28) + ' ft'; $('sn').textContent = 'Set ' + G.set; $('sv').textContent = Math.round(Math.hypot(...me.v) * 3.6);
  const a = me.x - wave.xb; $('dot').setAttribute('cx', clamp(60 + a * 2.4, 4, 246)); $('dot').setAttribute('cy', me.st === 'air' ? 8 : 40 - clamp(me.p[1] / wave.Hm, 0, 1) * 26);
}
let last = 0, rem = 0, ms = 16, slowF = 0;
function advance(dt) { G.t += dt; rem += dt * slow; let n = 0; while (rem >= 1 / 120 && n++ < 12) { step(1 / 120); rem -= 1 / 120; } if (n > 12) rem = 0; if (me.st === 'dead' && me.dead > 1.7 && G.mode === 'play') over(); camera(dt); wet += ((me.st === 'dead' && G.mode === 'play' ? clamp(me.dead * 1.2 - .5, 0, .9) : G.mode === 'over' ? .55 : 0) - wet) * Math.min(1, dt * 4); fade = Math.min(1, fade + dt * 1.6); slow += ((me.st === 'dead' ? .55 : me.st === 'air' && !calm ? .82 : 1) - slow) * Math.min(1, dt * 8); hud(dt); }
function render() {
  const g = wave.section(me.x), h = wave.drop(me.x, me.p[2]), lit = me.st === 'air' ? sstep(-2, 3, me.p[1] - g.H) : 1 - sstep(-.2, .15, g.H * .95 - me.p[1] - me.p[2] * .57);
  R.draw({ t: wave.t, cam: cam.p, look: cam.look, roll: cam.roll, fov: cam.fov, vel: [me.v[0], me.v[1] * .5, me.v[2] * .5], blur: calm || G.mode === 'title' ? 0 : clamp((Math.hypot(me.vx, me.vd) - 11) * .0045, 0, .075), wet, fade, sunV: me.tube > 0 ? .15 : .8,
    shadow: me.st === 'ride' ? me.p : [me.x, h.y, me.p[2]], shadowA: me.st === 'ride' ? 1 : .4, trail: trail.map(e => ({ p: V.add(e.f.p, e.f.N, .07), s: V.norm(V.cross(e.f.N, dirOf(e))), w: e.w0 + e.age * .34, v: e.v, a: clamp(e.age / 2.6, 0, 1) })),
    rider: { p: V.add(me.p, me.N, .02), F: me.F, N: me.N, S: me.S, J: pose(), lit, show: !(me.st === 'dead' && me.dead > .7) } });
}
function dirOf(e) { const i = trail.indexOf(e), a = trail[Math.max(i - 1, 0)].f.p, b = trail[Math.min(i + 1, trail.length - 1)].f.p; return V.norm(V.sub(b, a)); }
function frame(now) {
  requestAnimationFrame(frame); if (window.__manual) return; const raw = now - last; last = now; const dt = Math.min(raw / 1000, .05); if (G.mode === 'pause' || dt <= 0) return;
  advance(dt); R.resize(); render(); audio.update(clamp(1 - Math.abs(me.x - wave.xb) / 70, 0, 1), Math.hypot(...me.v), Math.min(Math.abs(me.turn) / 3, 1), me.tube > .2, me.st === 'air');
  if (raw < 100) ms += (raw - ms) * .04; if ((slowF += dt) > 1.5) { slowF = 0; if (ms > 21 && R.scale > .5) R.scale = Math.max(.5, R.scale * .87); } // drop resolution before dropping frames
}
const KM = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', Space: 's' };
addEventListener('keydown', e => {
  const k = KM[e.code]; if (k && G.mode === 'play') { e.preventDefault(); K[k] = 1; if (!e.repeat) tapped[k] = 1; }
  if (e.repeat) return; if (e.code === 'KeyM') audio.mute(); if ((e.code === 'Escape' || e.code === 'KeyP') && (G.mode === 'play' || G.mode === 'pause')) setMode(G.mode === 'play' ? 'pause' : 'play');
  if (e.code === 'KeyR' && (G.mode === 'over' || G.mode === 'play')) play(); if ((e.code === 'Space' || e.code === 'Enter') && (G.mode === 'title' || G.mode === 'over')) { e.preventDefault(); play(); }
});
addEventListener('keyup', e => { const k = KM[e.code]; if (k) K[k] = 0; }); addEventListener('blur', () => { for (const k in K) K[k] = 0; if (G.mode === 'play') setMode('pause'); });
const pts = {}; addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' || G.mode !== 'play') return; pts[e.pointerId] = { x: e.clientX, y: e.clientY, left: e.clientX < innerWidth / 2 }; if (!pts[e.pointerId].left) K.s = 1; });
addEventListener('pointermove', e => { const p = pts[e.pointerId]; if (p && p.left) K.ax = clamp((p.x - e.clientX) / 55, -1, 1); else if (p) { K.d = e.clientY - p.y > 40 ? 1 : 0; K.s = 1 - K.d; } }); const up = e => { const p = pts[e.pointerId]; if (!p) return; if (p.left) K.ax = 0; else K.s = K.d = 0; delete pts[e.pointerId]; }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
$('go').onclick = $('again').onclick = play; $('res').onclick = () => setMode('play');
for (const [k, t] of touch ? [['Drag left half', 'carve, spin in the air'], ['Hold right half', 'drive, grab in the air'], ['Pull right half down', 'stall for the barrel']] : [['Left / Right', 'climb and drop, spin in the air'], ['Up / Down', 'drive and stall, flip in the air'], ['Space', 'grab'], ['M  Esc  R', 'mute, pause, restart']]) { const b = document.createElement('b'), s = document.createElement('span'); b.textContent = k; s.textContent = t; $('keys').append(b, s); }
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); location.reload(); });
(async () => {
  try { await R.init(p => { $('bar').style.width = p * 100 + '%'; if (p > .4) $('lt').textContent = 'Waiting for the swell'; }); }
  catch (e) { console.error(e); $('lt').textContent = 'Could not start: ' + e.message.split('\n')[0]; return; }
  reset(true); for (let i = 0; i < 480; i++) step(1 / 120); setMode('title'); requestAnimationFrame(t => { last = t; frame(t); });
})();
