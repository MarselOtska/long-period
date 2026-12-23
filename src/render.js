'use strict';
const canvas = document.getElementById('c');
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
const M4 = {
  mul(a, b) { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; },
  persp(f, a, n, z) { const t = 1 / Math.tan(f / 2); return new Float32Array([t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (z + n) / (n - z), -1, 0, 0, 2 * z * n / (n - z), 0]); },
};
const NEAR = .25, FAR = 9000;
const R = {
  scale: 1, ready: false, parts: [], PMAX: 5200,
  prog(vs, fs) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(h) + '\n' + s.slice(0, 200)); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i), k = a.name.replace('[0]', ''); u[k] = { l: gl.getUniformLocation(p, a.name), t: a.type }; }
    return { p, u };
  },
  use(P, v) {
    gl.useProgram(P.p); let unit = 0;
    for (const k in P.u) {
      const { l, t } = P.u[k], x = v[k]; if (x === undefined) throw Error('uniform ' + k);
      if (t === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, x); gl.uniform1i(l, unit++); }
      else if (t === gl.FLOAT) gl.uniform1f(l, x); else if (t === gl.FLOAT_VEC2) gl.uniform2fv(l, x); else if (t === gl.FLOAT_VEC3) gl.uniform3fv(l, x); else gl.uniformMatrix4fv(l, false, x);
    }
  },
  tex(w, h, f, mips, wrapS = gl.REPEAT, wrapT = gl.REPEAT, filt = gl.LINEAR) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, f, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : filt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filt);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT); return t;
  },
  fbo(c, d) { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c, 0); if (d) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d, 0); return f; },
  tri() { gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); },
  async init(progress) {
    if (!gl) throw Error('This browser has no WebGL2.');
    if (!gl.getExtension('EXT_color_buffer_float')) throw Error('This GPU cannot render to float textures.');
    this.empty = gl.createVertexArray(); const E = gl.CLAMP_TO_EDGE;
    const bake = (fs, s) => { const P = this.prog(VS_FULL, fs), t = this.tex(s, s, gl.RGBA8, true), f = this.fbo(t); gl.viewport(0, 0, s, s); this.use(P, {}); this.tri(); gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); this.aniso(); gl.deleteFramebuffer(f); return t; };
    const ax = gl.getExtension('EXT_texture_filter_anisotropic'); this.aniso = () => { if (ax) gl.texParameterf(gl.TEXTURE_2D, ax.TEXTURE_MAX_ANISOTROPY_EXT, 8); };
    this.noise = bake(FS_NOISETEX, 1024); this.chop = bake(FS_WAVETEX, 1024);
    this.P = { water: this.prog(VS_WATER, FS_WATER), sky: this.prog(VS_FULL, FS_SKY), rider: this.prog(VS_RIDER, FS_RIDER), trail: this.prog(VS_TRAIL, FS_TRAIL), part: this.prog(VS_PART, FS_PART), down: this.prog(VS_FULL, FS_DOWN), up: this.prog(VS_FULL, FS_UP), comp: this.prog(VS_FULL, FS_COMP), fxaa: this.prog(VS_FULL, FS_FXAA) };
    // sky, clouds and cliffs: raymarched once, in tiles so the tab stays alive
    const big = gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 8192 && !matchMedia('(pointer:coarse)').matches, w = big ? 8192 : 4096, h = big ? 1536 : 1024;
    this.pano = this.tex(w, h, gl.R11F_G11F_B10F, true, gl.REPEAT, E); const f = this.fbo(this.pano), P = this.prog(VS_FULL, FS_PANO), T = 256; let i = 0; const N = w / T * h / T;
    gl.enable(gl.SCISSOR_TEST);
    for (let y = 0; y < h; y += T) for (let x = 0; x < w; x += T) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.scissor(x, y, T, T); this.use(P, {}); this.tri();
      if (++i % 6 === 0) { const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); do { await new Promise(r => setTimeout(r, 0)); } while (gl.clientWaitSync(s, 0, 0) === gl.TIMEOUT_EXPIRED); gl.deleteSync(s); progress(i / N); }
    }
    gl.disable(gl.SCISSOR_TEST); gl.bindTexture(gl.TEXTURE_2D, this.pano); gl.generateMipmap(gl.TEXTURE_2D); gl.deleteFramebuffer(f);
    this.grid(); this.dyn(); this.resize(); this.ready = true;
  },
  grid() {
    const cols = []; for (let i = -130; i <= 250; i++) cols.push(i < 0 ? i / 130 : i / 250);
    const rows = []; const seg = (s, n, f) => { for (let i = 0; i <= n; i++) rows.push([f(i / n), s]); };
    seg(0, 110, u => u); seg(1, 26, u => u); seg(2, 26, u => u); seg(3, 90, u => u * 1.6); const far = []; for (let i = 1; i <= 80; i++) { const t = i / 80; far.push(1.6 + 3.4 * t + 330 * t ** 4); } far.forEach(r => rows.push([r, 3]));
    const v = new Float32Array(cols.length * rows.length * 3), ix = []; let k = 0; const nc = cols.length;
    rows.forEach(([u, s], j) => cols.forEach((c, i) => { v[k++] = c; v[k++] = u; v[k++] = s; if (i && j && rows[j - 1][1] === s) { const a = (j - 1) * nc + i - 1; ix.push(a, a + 1, a + nc, a + 1, a + nc + 1, a + nc); } }));
    this.water = gl.createVertexArray(); gl.bindVertexArray(this.water); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 12, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 12, 8);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(ix), gl.STATIC_DRAW); this.nIdx = ix.length;
  },
  dyn() {
    this.pd = new Float32Array(this.PMAX * 10); this.pvao = gl.createVertexArray(); this.pbuf = gl.createBuffer(); gl.bindVertexArray(this.pvao); gl.bindBuffer(gl.ARRAY_BUFFER, this.pbuf); gl.bufferData(gl.ARRAY_BUFFER, this.pd.byteLength, gl.DYNAMIC_DRAW);
    [[4, 0], [4, 16], [2, 32]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, o); gl.vertexAttribDivisor(i, 1); });
    this.td = new Float32Array(160 * 5 * 6); this.tvao = gl.createVertexArray(); this.tbuf = gl.createBuffer(); gl.bindVertexArray(this.tvao); gl.bindBuffer(gl.ARRAY_BUFFER, this.tbuf); gl.bufferData(gl.ARRAY_BUFFER, this.td.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    const ix = []; for (let j = 0; j < 159; j++) for (let i = 0; i < 4; i++) { const a = j * 5 + i; ix.push(a, a + 1, a + 5, a + 1, a + 6, a + 5); } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
  },
  resize() {
    const k = Math.min(devicePixelRatio || 1, 1.5) * this.scale, w = Math.max(2, Math.round(innerWidth * k)), h = Math.max(2, Math.round(innerHeight * k)); if (w === this.w && h === this.h) return;
    this.w = canvas.width = w; this.h = canvas.height = h; const E = gl.CLAMP_TO_EDGE; (this.rt || []).forEach(t => gl.deleteTexture(t)); (this.fb || []).forEach(f => gl.deleteFramebuffer(f));
    const T = (a, b, f, l) => this.tex(a, b, f, false, E, E, l);
    this.col = T(w, h, gl.RGBA16F); this.dep = T(w, h, gl.DEPTH_COMPONENT24, gl.NEAREST); this.ldr = T(w, h, gl.RGBA8);
    this.fScene = this.fbo(this.col, this.dep); this.fCol = this.fbo(this.col); this.fLdr = this.fbo(this.ldr);
    this.bl = []; let a = w, b = h; for (let i = 0; i < 6; i++) { a = Math.max(1, a >> 1); b = Math.max(1, b >> 1); const t = T(a, b, gl.R11F_G11F_B10F); this.bl.push({ t, f: this.fbo(t), w: a, h: b }); }
    this.rt = [this.col, this.dep, this.ldr, ...this.bl.map(x => x.t)]; this.fb = [this.fScene, this.fCol, this.fLdr, ...this.bl.map(x => x.f)];
  },
  draw(s) { // s: frame state assembled by game.js, positions absolute in x
    const O = Math.floor(s.cam[0] / 64) * 64, rel = p => [p[0] - O, p[1], p[2]], cam = rel(s.cam), tgt = rel(s.look);
    const f = V.norm(V.sub(tgt, cam)); let r = V.norm(V.cross(f, [0, 1, 0])), u = V.cross(r, f); const c = Math.cos(s.roll), q = Math.sin(s.roll); const r2 = V.add(V.mul(r, c), u, q); u = V.add(V.mul(u, c), r, -q); r = r2;
    const view = new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -V.dot(r, cam), -V.dot(u, cam), V.dot(f, cam), 1]);
    const asp = this.w / this.h, vp = M4.mul(M4.persp(s.fov, asp, NEAR, FAR), view);
    const th = Math.tan(s.fov / 2); // inverse view-projection for unit-depth rays, column-major
    const iv = new Float32Array([r[0] * th * asp, r[1] * th * asp, r[2] * th * asp, 0, u[0] * th, u[1] * th, u[2] * th, 0, 0, 0, 0, 0, cam[0] + f[0], cam[1] + f[1], cam[2] + f[2], 1]);
    const G = { uPano: this.pano, uNoise: this.noise, uChop: this.chop, uVP: vp, uIVP: iv, uCam: cam, uT: s.t % 3600, uO: O, uXb: wave.xb - O, uHm: wave.Hm };
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fScene); gl.viewport(0, 0, this.w, this.h); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); this.use(this.P.sky, G); this.tri(); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    const rp = rel(s.rider.p);
    this.use(this.P.water, { ...G, uBoard: rel(s.shadow), uBoardA: s.shadowA }); gl.bindVertexArray(this.water); gl.drawElements(gl.TRIANGLES, this.nIdx, gl.UNSIGNED_INT, 0);
    if (s.rider.show) { this.use(this.P.rider, { ...G, uP: rp, uF: s.rider.F, uN: s.rider.N, uS: s.rider.S, J: s.rider.J, uShade: s.rider.lit }); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 36); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    const n = s.trail.length; if (n > 2) {
      let k = 0; const d = this.td; for (const e of s.trail) for (let i = 0; i < 5; i++) { const v = i / 2 - 1; d[k++] = e.p[0] - O + e.s[0] * v * e.w; d[k++] = e.p[1] + e.s[1] * v * e.w; d[k++] = e.p[2] + e.s[2] * v * e.w; d[k++] = v; d[k++] = e.v; d[k++] = e.a; }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.tbuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, k); this.use(this.P.trail, G); gl.bindVertexArray(this.tvao); gl.drawElements(gl.TRIANGLES, (n - 1) * 24, gl.UNSIGNED_SHORT, 0);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fCol); gl.disable(gl.DEPTH_TEST); const P = this.parts, d = this.pd; let k = 0;
    for (const a of P) { const l = a.t / a.life; d[k++] = a.x - O; d[k++] = a.y; d[k++] = a.z; d[k++] = a.s0 + (a.s1 - a.s0) * Math.sqrt(l); d[k++] = a.vx - s.vel[0]; d[k++] = a.vy - s.vel[1]; d[k++] = a.vz - s.vel[2]; d[k++] = a.a * Math.min(1, a.t * 12) * (1 - l) ** 1.3; d[k++] = a.seed; d[k++] = a.k; }
    if (P.length) { gl.bindBuffer(gl.ARRAY_BUFFER, this.pbuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, k); this.use(this.P.part, { ...G, uR: r, uU: u, uFwd: f, uDepth: this.dep, uRes: [this.w, this.h], uNF: [NEAR, FAR] }); gl.bindVertexArray(this.pvao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, P.length); }
    gl.disable(gl.BLEND); gl.depthMask(true);
    let src = { t: this.col, w: this.w, h: this.h }; this.bl.forEach((b, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); this.use(this.P.down, { uTex: src.t, uPx: [.5 / src.w * 2, .5 / src.h * 2], uFirst: i ? 0 : 1 }); this.tri(); src = b; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = 5; i > 0; i--) { const a = this.bl[i], b = this.bl[i - 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); this.use(this.P.up, { uTex: a.t, uPx: [1 / a.w, 1 / a.h] }); this.tri(); } gl.disable(gl.BLEND);
    const S = V.norm([.6, .4, -.7]), sf = V.dot(S, f), sx = [.5 + .5 * V.dot(S, r) / (sf * th * asp), .5 + .5 * V.dot(S, u) / (sf * th)], pr = V.sub(rp, cam), pf = Math.max(V.dot(pr, f), .1);
    const fo = [clamp(.5 + .5 * V.dot(pr, r) / (pf * th * asp), .2, .8), clamp(.5 + .5 * V.dot(pr, u) / (pf * th), .2, .8)];
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fLdr); gl.viewport(0, 0, this.w, this.h); this.use(this.P.comp, { uTex: this.col, uBloom: this.bl[0].t, uBlur: s.blur, uWet: s.wet, uT: s.t, uFade: s.fade, uFocus: fo, uRes: [this.w, this.h], uSunS: sf > 0 ? sx : [9, 9], uSunV: sf > 0 ? s.sunV : 0 }); this.tri();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.use(this.P.fxaa, { uTex: this.ldr, uPx: [1 / this.w, 1 / this.h] }); this.tri();
  },
};
