// Small WebGL2 renderer: MSAA paper scene -> light map -> emissive -> bloom -> post.
import { rgb, TAU } from './util.js';

const VS = `#version 300 es
layout(location=0) in vec2 aPos; layout(location=1) in vec2 aUv; layout(location=2) in vec4 aCol; layout(location=3) in vec4 aExt;
uniform vec4 uM; uniform vec2 uO; out vec2 vUv; out vec4 vCol; out vec4 vExt;
void main(){ vUv=aUv; vCol=aCol; vExt=aExt; gl_Position=vec4(mat2(uM.xy,uM.zw)*aPos+uO,0.,1.); }`;
const FS = `#version 300 es
precision mediump float; in highp vec2 vUv; in vec4 vCol; in vec4 vExt; uniform sampler2D uTex; uniform sampler2D uGrain; out vec4 o;
void main(){ vec4 c; if(vExt.x>0.){ float g=texture(uGrain,vUv).r; c=vec4(vCol.rgb*(1.+(g-.5)*vExt.x),1.)*vCol.a; }
 else { c=texture(uTex,vUv)*vec4(vCol.rgb*vCol.a,vCol.a); } c.a*=1.-vExt.y; o=c; }`;
const VQ = `#version 300 es
layout(location=0) in vec2 aPos; out vec2 vUv; void main(){ vUv=aPos*.5+.5; gl_Position=vec4(aPos,0.,1.); }`;
const FT = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uTex; uniform vec4 uR; out vec4 o; void main(){ vec2 u=vUv*uR.xy+uR.zw; o=texture(uTex,vec2(u.x,1.-u.y)); }`;
const FL = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uTex; uniform sampler2D uLight; uniform vec3 uAmb; out vec4 o;
void main(){ vec3 s=texture(uTex,vUv).rgb; vec3 l=texture(uLight,vUv).rgb*1.7+uAmb; l=l/(1.+max(l-.95,0.)*.85); o=vec4(s*l,1.); }`;
const FD = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uTex; uniform vec2 uPx; uniform float uTh; out vec4 o;
void main(){ vec3 c=texture(uTex,vUv+uPx*vec2(-1.,-1.)).rgb+texture(uTex,vUv+uPx*vec2(1.,-1.)).rgb+texture(uTex,vUv+uPx*vec2(-1.,1.)).rgb+texture(uTex,vUv+uPx).rgb; c*=.25;
 float m=max(c.r,max(c.g,c.b)); o=vec4(c*smoothstep(uTh,uTh+.35,m),1.); }`;
const FB = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uTex; uniform vec2 uPx; out vec4 o;
void main(){ vec3 c=texture(uTex,vUv).rgb*.227; c+=(texture(uTex,vUv+uPx*1.385).rgb+texture(uTex,vUv-uPx*1.385).rgb)*.316; c+=(texture(uTex,vUv+uPx*3.23).rgb+texture(uTex,vUv-uPx*3.23).rgb)*.0703; o=vec4(c,1.); }`;
const FP = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uTex; uniform sampler2D uBl; uniform sampler2D uBl2; uniform sampler2D uGrain; out vec4 o;
uniform vec2 uAsp; uniform vec4 uShock[3]; uniform vec4 uSplit; uniform vec4 uSplitA; uniform float uAb; uniform vec4 uFlash; uniform vec4 uVig; uniform float uSat; uniform float uTime;
void main(){ vec2 uv=vUv; vec2 p=uv*uAsp; float gap=0.; float edge=0.;
 if(uSplitA.x>0.){ float d=dot(p-uSplit.xy,uSplit.zw); vec2 t=vec2(-uSplit.w,uSplit.z); float s=sign(d); p+= -t*s*uSplitA.x; p-=uSplit.zw*s*uSplitA.y; gap=1.-smoothstep(uSplitA.y*.9,uSplitA.y+.002,abs(d)); edge=exp(-max(abs(d)-uSplitA.y,0.)*42.)*uSplitA.z; uv=p/uAsp; }
 vec2 off=vec2(0.); for(int i=0;i<3;i++){ vec4 s=uShock[i]; if(s.w>0.){ vec2 v=p-s.xy; float l=length(v); float k=(l-s.z)/.07; off-=v/max(l,.001)*s.w*exp(-k*k); } }
 uv+=off/uAsp; vec2 cd=(uv-.5)*uAb+off*.35;
 vec3 c; c.r=texture(uTex,uv+cd).r; c.g=texture(uTex,uv).g; c.b=texture(uTex,uv-cd).b;
 vec3 b=texture(uBl,uv).rgb*.5+texture(uBl2,uv).rgb*.55; c+=b*(1.-c*.7);
 float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l)*vec3(.86,.92,1.12),c,uSat);
 vec2 q=vUv-.5; float vg=smoothstep(.34,1.12,dot(q,q)*2.1); c=mix(c,uVig.rgb,vg*uVig.a);
 c=mix(c,vec3(1.,.95,.82)*(.75+.5*edge),gap); c+=vec3(1.,.8,.45)*edge*.9;
 c=mix(c,uFlash.rgb,uFlash.a); c+=(texture(uGrain,vUv*uAsp*3.1+uTime).r-.5)*.022; o=vec4(c,1.); }`;

class Batch {
  constructor(gl, max) {
    this.gl = gl; this.max = max; const b = new ArrayBuffer(max * 24); this.f = new Float32Array(b); this.u = new Uint32Array(b); this.n = 0;
    this.vao = gl.createVertexArray(); this.vbo = gl.createBuffer(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, max * 24, gl.DYNAMIC_DRAW);
    [[2, gl.FLOAT, false, 0], [2, gl.FLOAT, false, 8], [4, gl.UNSIGNED_BYTE, true, 16], [4, gl.UNSIGNED_BYTE, true, 20]].forEach((a, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, a[0], a[1], a[2], 24, a[3]); });
    gl.bindVertexArray(null);
  }
  v(x, y, s, t, c, e) { if (this.n >= this.max) return; const i = this.n++ * 6, f = this.f; f[i] = x; f[i + 1] = y; f[i + 2] = s; f[i + 3] = t; this.u[i + 4] = c; this.u[i + 5] = e; }
  quadV(x0, y0, x1, y1, x2, y2, x3, y3, r, c0, c1, e) {
    if (this.n + 6 > this.max) return;
    this.v(x0, y0, r.u0, r.v0, c0, e); this.v(x1, y1, r.u1, r.v0, c1, e); this.v(x2, y2, r.u1, r.v1, c1, e);
    this.v(x0, y0, r.u0, r.v0, c0, e); this.v(x2, y2, r.u1, r.v1, c1, e); this.v(x3, y3, r.u0, r.v1, c0, e);
  }
  /** centred, rotated sprite. add=1 -> additive */
  spr(r, x, y, w, h, rot, hex, a, add = 0) {
    const c = Math.cos(rot) * 0.5, s = Math.sin(rot) * 0.5, ax = c * w, ay = s * w, bx = -s * h, by = c * h, k = rgb(hex, a);
    this.quadV(x - ax - bx, y - ay - by, x + ax - bx, y + ay - by, x + ax + bx, y + ay + by, x - ax + bx, y - ay + by, r, k, k, add ? 0xff00 : 0);
  }
  /** textured ribbon from A to B, colours at each end */
  line(r, x0, y0, x1, y1, w0, w1, hex, a0, a1, add = 0) {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l * 0.5, ny = dx / l * 0.5;
    this.quadV(x0 - nx * w0, y0 - ny * w0, x1 - nx * w1, y1 - ny * w1, x1 + nx * w1, y1 + ny * w1, x0 + nx * w0, y0 + ny * w0, r, rgb(hex, a0), rgb(hex, a1), add ? 0xff00 : 0);
  }
  arc(r, x, y, rad, w, a0, a1, hex, a, add = 0) {
    const n = Math.max(3, Math.ceil(Math.abs(a1 - a0) / 0.22)); const k = rgb(hex, a), e = add ? 0xff00 : 0, i0 = rad - w / 2, i1 = rad + w / 2;
    let c0 = Math.cos(a0), s0 = Math.sin(a0);
    for (let i = 1; i <= n; i++) { const t = a0 + (a1 - a0) * i / n, c = Math.cos(t), s = Math.sin(t); this.quadV(x + c0 * i0, y + s0 * i0, x + c * i0, y + s * i0, x + c * i1, y + s * i1, x + c0 * i1, y + s0 * i1, r, k, k, e); c0 = c; s0 = s; }
  }
  disc(r, x, y, rad, hex, a, add = 0, a1 = TAU) { const n = 28, k = rgb(hex, a), e = add ? 0xff00 : 0, u = (r.u0 + r.u1) / 2, v = (r.v0 + r.v1) / 2; for (let i = 0; i < n; i++) { const p = a1 * i / n, q = a1 * (i + 1) / n; this.v(x, y, u, v, k, e); this.v(x + Math.cos(p) * rad, y + Math.sin(p) * rad, u, v, k, e); this.v(x + Math.cos(q) * rad, y + Math.sin(q) * rad, u, v, k, e); } }
  draw() { const gl = this.gl; if (!this.n) return; gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo); gl.bufferData(gl.ARRAY_BUFFER, this.f, gl.DYNAMIC_DRAW, 0, this.n * 6); gl.drawArrays(gl.TRIANGLES, 0, this.n); }
}

export class Gfx {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    this.quality = 1; this.lost = false;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => location.reload());
    const prog = (vs, fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); } gl.linkProgram(p); const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name; u[nm.replace('[0]', '')] = gl.getUniformLocation(p, nm); } return { p, u }; };
    this.pS = prog(VS, FS); this.pT = prog(VQ, FT); this.pL = prog(VQ, FL); this.pD = prog(VQ, FD); this.pB = prog(VQ, FB); this.pP = prog(VQ, FP);
    this.quad = gl.createVertexArray(); gl.bindVertexArray(this.quad); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    this.scene = new Batch(gl, 96000); this.light = new Batch(gl, 6000); this.glow = new Batch(gl, 48000);
    this.buildAtlas(); this.buildGrain();
    this.post = { shocks: [], split: null, ab: 0, flash: [1, 1, 1, 0], vig: [0.02, 0.02, 0.08, 0.75], sat: 1, amb: [0.6, 0.6, 0.8], time: 0 };
    this.cam = { x: 0, y: 0, zoom: 1, rot: 0 }; this.W = 480; this.H = 854; this.floor = null; this.frame = null;
  }
  tex(src, repeat, mip) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); const w = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (mip) gl.generateMipmap(gl.TEXTURE_2D); return t; }
  buildGrain() { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#808080'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 1500; i++) { const l = Math.random() * 14 + 3, a = Math.random() * TAU, px = Math.random() * 256, py = Math.random() * 256; x.strokeStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.13)' : 'rgba(0,0,0,.13)'; x.lineWidth = Math.random() * 1.3 + 0.4; for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { x.beginPath(); x.moveTo(px + ox, py + oy); x.lineTo(px + ox + Math.cos(a) * l, py + oy + Math.sin(a) * l); x.stroke(); } } const d = x.getImageData(0, 0, 256, 256); for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() - 0.5) * 34; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } x.putImageData(d, 0, 0); this.grain = this.tex(c, true, true); }
  buildAtlas() {
    const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); this.r = {}; let px = 2, py = 2, rowH = 0;
    const add = (name, w, h, fn) => { if (px + w + 2 > S) { px = 2; py += rowH + 2; rowH = 0; } x.save(); x.translate(px, py); x.beginPath(); x.rect(0, 0, w, h); x.clip(); fn(x, w, h); x.restore(); this.r[name] = { u0: px / S, v0: py / S, u1: (px + w) / S, v1: (py + h) / S, w, h }; px += w + 2; rowH = Math.max(rowH, h); };
    const radial = (stops) => (g, w, h) => { const q = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); stops.forEach(([o, a]) => q.addColorStop(o, `rgba(255,255,255,${a})`)); g.fillStyle = q; g.fillRect(0, 0, w, h); };
    add('white', 8, 8, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 8, 8); }); { const r = this.r.white; r.u0 += 3 / S; r.v0 += 3 / S; r.u1 -= 3 / S; r.v1 -= 3 / S; }
    add('glow', 128, 128, radial([[0, 1], [0.12, 0.75], [0.35, 0.3], [0.65, 0.08], [1, 0]]));
    add('soft', 128, 128, radial([[0, 1], [0.5, 0.5], [1, 0]]));
    add('dot', 48, 48, radial([[0, 1], [0.72, 1], [0.92, 0]]));
    add('ring', 128, 128, radial([[0, 0], [0.78, 0], [0.9, 1], [0.95, 1], [1, 0]]));
    add('puff', 128, 128, (g) => { for (let i = 0; i < 26; i++) { const a = Math.random() * TAU, d = Math.random() * 32, r = 14 + Math.random() * 16, X = 64 + Math.cos(a) * d, Y = 64 + Math.sin(a) * d; const q = g.createRadialGradient(X, Y, 0, X, Y, r); q.addColorStop(0, 'rgba(255,255,255,.28)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); } });
    // blade: bright core, tapered on both ends
    add('blade', 256, 48, (g, w, h) => { const d = g.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const u = i / (w - 1), v = Math.abs(j / (h - 1) * 2 - 1); const th = Math.pow(Math.sin(Math.PI * Math.pow(u, 1.7)), 0.8); const k = th > 0.001 ? Math.max(0, 1 - v / th) : 0; const o = (j * w + i) * 4; d.data[o] = d.data[o + 1] = d.data[o + 2] = 255; d.data[o + 3] = 255 * Math.min(1, k * k * 1.6 + Math.pow(k, 6)); } const t = document.createElement('canvas'); t.width = w; t.height = h; t.getContext('2d').putImageData(d, 0, 0); g.drawImage(t, 0, 0); });
    add('beam', 32, 48, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(0.35, 'rgba(255,255,255,.35)'); q.addColorStop(0.5, 'rgba(255,255,255,1)'); q.addColorStop(0.65, 'rgba(255,255,255,.35)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); }); { const r = this.r.beam; r.u0 += 8 / S; r.u1 -= 8 / S; }
    add('flame', 64, 80, (g) => { const f = (s, a) => { g.fillStyle = `rgba(255,255,255,${a})`; g.beginPath(); g.moveTo(32, 74); g.bezierCurveTo(32 - 30 * s, 72, 32 - 24 * s, 40, 32 - 2 * s, 76 - 72 * s); g.bezierCurveTo(32 + 4 * s, 40, 32 + 28 * s, 50, 32, 74); g.fill(); }; f(0.95, 0.35); f(0.75, 0.5); f(0.45, 1); });
    add('scissor', 48, 48, (g) => { g.strokeStyle = '#fff'; g.lineWidth = 4; g.lineCap = 'round'; for (const s of [-1, 1]) { g.beginPath(); g.arc(11, 24 + s * 10, 6.5, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(17, 24 + s * 7); g.lineTo(44, 24 - s * 9); g.stroke(); } });
    const word = (key, txt, size, col = '#fff', stroke = 'rgba(20,14,40,.85)') => { const font = `900 ${size}px "Noto Serif TC","Songti TC","Noto Sans TC","PingFang TC","Microsoft JhengHei",serif`; x.font = font; const w = Math.ceil(x.measureText(txt).width) + 16, h = Math.ceil(size * 1.3) + 8; add(key, w, h, (g) => { g.font = font; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = size * 0.17; g.strokeStyle = stroke; g.strokeText(txt, 8, h / 2 + 1); g.fillStyle = col; g.fillText(txt, 8, h / 2 + 1); }); };
    for (const d of '0123456789+') word('n' + d, d, 38); word('perfect', '見切', 52); word('sever', '沿線裁', 48); word('block', '擋', 44); word('snap', '斷線', 46); word('multi', '連裁', 46); word('heal', '補紙', 40); word('stun', '破綻', 48); word('back', '反裁', 44); word('slip', '滑開', 44); word('ward', '護盾', 46); word('refl', '打回', 50);
    this.atlas = this.tex(c, false, true);
  }
  setBackdrop(floor, frame) { const gl = this.gl; for (const k of ['floor', 'frame']) if (this[k]) gl.deleteTexture(this[k]); this.floor = this.tex(floor); this.frame = frame ? this.tex(frame) : null; }
  target(w, h) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h, free: () => { gl.deleteTexture(t); gl.deleteFramebuffer(f); } }; }
  resize(cssW, cssH, W, H) {
    const gl = this.gl, dpr = Math.min(window.devicePixelRatio || 1, 2.5); let s = dpr * this.quality; const cap = 1500 / Math.max(cssW, cssH) * (this.quality < 0.8 ? 0.75 : 1.12); s = Math.min(s, Math.max(cap, 0.6));
    const w = Math.max(2, Math.round(cssW * s)), h = Math.max(2, Math.round(cssH * s)); this.W = W; this.H = H;
    if (this.canvas.width === w && this.canvas.height === h && this.t) return; this.canvas.width = w; this.canvas.height = h;
    if (this.t) { Object.values(this.t).forEach((t) => t.free()); gl.deleteRenderbuffer(this.rb); gl.deleteFramebuffer(this.ms); }
    const q = (d) => [Math.max(1, w / d | 0), Math.max(1, h / d | 0)];
    this.t = { scene: this.target(w, h), comp: this.target(w, h), light: this.target(...q(5)), b1: this.target(...q(4)), b2: this.target(...q(4)), c1: this.target(...q(10)), c2: this.target(...q(10)) };
    this.rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.rb); const smp = Math.min(this.quality < 0.8 ? 2 : 4, gl.getParameter(gl.MAX_SAMPLES)); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, smp, gl.RGBA8, w, h); this.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.rb);
  }
  begin() { this.scene.n = this.light.n = this.glow.n = 0; }
  bind(unit, t) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); }
  full(p, tex, tgt, set) { const gl = this.gl; gl.useProgram(p.p); gl.bindFramebuffer(gl.FRAMEBUFFER, tgt ? tgt.f : null); gl.viewport(0, 0, tgt ? tgt.w : this.canvas.width, tgt ? tgt.h : this.canvas.height); this.bind(0, tex); gl.uniform1i(p.u.uTex, 0); set && set(p.u); gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  sprites(batch) { const gl = this.gl, p = this.pS, c = this.cam, z = c.zoom, cs = Math.cos(c.rot) * z, sn = Math.sin(c.rot) * z, ax = 2 / this.W, ay = -2 / this.H; gl.useProgram(p.p); this.bind(0, this.atlas); this.bind(1, this.grain); gl.uniform1i(p.u.uTex, 0); gl.uniform1i(p.u.uGrain, 1); gl.uniform4f(p.u.uM, cs * ax, sn * ay, -sn * ax, cs * ay); const X = this.W / 2 + c.x, Y = this.H / 2 + c.y; gl.uniform2f(p.u.uO, -(cs * X - sn * Y) * ax, -(sn * X + cs * Y) * ay); batch.draw(); }
  backdrop(t, par, tgt) { const z = 1 + (this.cam.zoom - 1) * par, M = 30, sx = this.W / (this.W + 2 * M) / z, sy = this.H / (this.H + 2 * M) / z; const ox = this.cam.x * par / (this.W + 2 * M), oy = this.cam.y * par / (this.H + 2 * M); const gl = this.gl, p = this.pT; gl.useProgram(p.p); this.bind(0, t); gl.uniform1i(p.u.uTex, 0); gl.uniform4f(p.u.uR, sx, sy, (1 - sx) / 2 + ox, (1 - sy) / 2 - oy); gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  end() {
    if (this.lost) return; const gl = this.gl, T = this.t, P = this.post;
    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms); gl.viewport(0, 0, T.scene.w, T.scene.h); gl.clearColor(0.05, 0.05, 0.1, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    if (this.floor) this.backdrop(this.floor, 0.8); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.sprites(this.scene); if (this.frame) this.backdrop(this.frame, 1.7);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.scene.f); gl.blitFramebuffer(0, 0, T.scene.w, T.scene.h, 0, 0, T.scene.w, T.scene.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.light.f); gl.viewport(0, 0, T.light.w, T.light.h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.blendFunc(gl.ONE, gl.ONE); this.sprites(this.light);
    gl.disable(gl.BLEND); this.full(this.pL, T.scene.t, T.comp, (u) => { this.bind(1, T.light.t); gl.uniform1i(u.uLight, 1); gl.uniform3fv(u.uAmb, P.amb); });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.sprites(this.glow); gl.disable(gl.BLEND);
    this.full(this.pD, T.comp.t, T.b1, (u) => { gl.uniform2f(u.uPx, 1 / T.comp.w, 1 / T.comp.h); gl.uniform1f(u.uTh, 0.62); });
    this.full(this.pB, T.b1.t, T.b2, (u) => gl.uniform2f(u.uPx, 1 / T.b1.w, 0)); this.full(this.pB, T.b2.t, T.b1, (u) => gl.uniform2f(u.uPx, 0, 1 / T.b1.h));
    this.full(this.pB, T.b1.t, T.c1, (u) => gl.uniform2f(u.uPx, 1 / T.c1.w, 0)); this.full(this.pB, T.c1.t, T.c2, (u) => gl.uniform2f(u.uPx, 0, 1 / T.c1.h)); this.full(this.pB, T.c2.t, T.c1, (u) => gl.uniform2f(u.uPx, 1.6 / T.c1.w, 0));
    const asp = [this.W / this.H, 1];
    this.full(this.pP, T.comp.t, null, (u) => {
      this.bind(1, T.b1.t); this.bind(2, T.c1.t); this.bind(3, this.grain); gl.uniform1i(u.uBl, 1); gl.uniform1i(u.uBl2, 2); gl.uniform1i(u.uGrain, 3); gl.uniform2fv(u.uAsp, asp);
      const s = new Float32Array(12); P.shocks.slice(-3).forEach((k, i) => { const q = this.toUv(k.x, k.y); s[i * 4] = q[0] * asp[0]; s[i * 4 + 1] = q[1]; s[i * 4 + 2] = k.r / this.H; s[i * 4 + 3] = k.s; }); gl.uniform4fv(u.uShock, s);
      const sp = P.split; if (sp) { const q = this.toUv(sp.x, sp.y); gl.uniform4f(u.uSplit, q[0] * asp[0], q[1], sp.nx, -sp.ny); gl.uniform4f(u.uSplitA, Math.max(sp.slide, 1e-5), sp.gap, sp.edge, 0); } else gl.uniform4f(u.uSplitA, 0, 0, 0, 0);
      gl.uniform1f(u.uAb, P.ab); gl.uniform4fv(u.uFlash, P.flash); gl.uniform4fv(u.uVig, P.vig); gl.uniform1f(u.uSat, P.sat); gl.uniform1f(u.uTime, Math.random());
    });
    for (let i = 1; i < 4; i++) this.bind(i, null);
  }
  toUv(x, y) { const c = this.cam, dx = (x - this.W / 2 - c.x) * c.zoom, dy = (y - this.H / 2 - c.y) * c.zoom; return [dx / this.W + 0.5, 0.5 - dy / this.H]; }
}
