// The land. Forty kilometres square, and it repeats, so there is no edge to fly off.
// Its big shapes were carved beforehand (rivers, then erosion noise, then rock layers); close by, the same erosion noise goes on carving here, live, down to a few metres.
import * as T from '../lib/three.module.min.js';
import { AIR, AIR_GLSL, LAMPU, LAMP_GLSL } from './air.js';
import { EYE, EYE_GLSL } from './mirror.js';
import { getPacked, getImage, pixels, breathe, clamp, mix, sat, smooth, rand } from './util.js';
export const L = 40960, N = 2048, CELL = 20;
const COL = h => new T.Color(h).convertSRGBToLinear === undefined ? new T.Color(h) : new T.Color(h);
const lin = h => { const c = new T.Color(h); return new T.Vector3(c.r, c.g, c.b); }; // three keeps colours linear inside

export const NOISE_GLSL = /* glsl */`
vec2 hash2(ivec2 c){uvec2 v=uvec2(c);v=v*1664525u+1013904223u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>16u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>16u;return vec2(v&0xffffu)/65535.;}
#ifndef TABLE
float vnoise(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);ivec2 c=ivec2(i);return mix(mix(hash2(c).x,hash2(c+ivec2(1,0)).x,f.x),mix(hash2(c+ivec2(0,1)).x,hash2(c+ivec2(1,1)).x,f.x),f.y)*2.-1.;}
#endif
`;
// the same for the land, which needs a great deal of it: one look into a table of chance numbers instead of many sums.
// the last of the four numbers repeats after 128 steps. every size the land asks for goes a whole number of such rounds into one lap of the world, so that no seam shows where the world begins again
const chance = () => { const n = 256, d = new Uint8Array(n * n * 4), R = rand(4711); for (let i = 0; i < d.length; i++) d[i] = R() * 256; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) d[(y * n + x) * 4 + 3] = d[((y & 127) * n + (x & 127)) * 4 + 3]; return Object.assign(new T.DataTexture(d, n, n), { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, magFilter: T.LinearFilter, minFilter: T.LinearFilter, needsUpdate: true }); };
export const RAND_GLSL = /* glsl */`uniform sampler2D tNo;
float vnoise(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return textureLod(tNo,(i+f+.5)/256.,0.).a*2.-1.;}
// Erosion noise, one octave. Each cell lays its own stripes down the slope; where cells meet, the waves are blended and brought back to full length.
// p: metres. g: which way is up the slope. lam: metres from ridge to ridge. n: ridges in one lap of the world. gives height and its two slopes
vec3 gully(vec2 p,vec2 g,float lam,int n){p=p/lam-.5;vec2 i=floor(p),f=p-i,a=vec2(-g.y,g.x),s=vec2(0.);ivec4 c=ivec4(i,i+1.);c+=n*ivec4(lessThan(c,ivec4(0)));c-=n*ivec4(greaterThanEqual(c,ivec4(n)));c&=255;float W=0.,F=0.;
  for(int k=0;k<4;k++){vec4 h=texelFetch(tNo,ivec2((k&1)==0?c.x:c.z,k<2?c.y:c.w),0);vec2 v=f-vec2(float(k&1),float(k>>1))-(h.xy-.5)*.24;float w=max(0.,1.-dot(v,v)*1.2913);w*=w*(.55+.9*h.z);
  // no two gullies are the same distance apart
  float r=.66+.74*fract(h.w*7.31),q=6.2831853*(r*dot(v,a)+(h.w-.5)*.85);s+=w*vec2(cos(q),sin(q));W+=w;F+=w*r;}W=max(W,1e-4);s/=W;float l=length(s);s*=min(1.,l*2.)/max(l,1e-4);return vec3(s.x,-s.y*6.2831853/lam*(F/W)*a);}
`;
const LODS = [[5, 440], [10, 1150], [20, 3000], [40, 6600], [80, 13500], [160, 28000], [320, 60000], [640, 140000]], G = 16;
// which scans lie where: walls, ledges, rubble, soil, sand, scrub, snow, tree tops from above, rock from above, forest floor
const FLOOR = { desert: ['face', 'beds', 'scree', 'gravel', 'sand', 'dry', 'canopy', 'slab'], alps: ['crag', 'beds', 'scree', 'gravel', 'meadow', 'snow', 'canopy', 'leaves'] };
const KIND = { desert: { WALL: 'face', BEDS: 'beds', RUBBLE: 'scree', SOIL: 'gravel', SAND: 'sand', SCRUB: 'dry', SNOW: 'sand', CROWN: 'canopy', TOP: 'slab', LEAVES: 'dry' }, alps: { WALL: 'crag', BEDS: 'beds', RUBBLE: 'scree', SOIL: 'gravel', SAND: 'gravel', SCRUB: 'meadow', SNOW: 'snow', CROWN: 'canopy', TOP: 'scree', LEAVES: 'leaves' } };
export const setReach = k => { for (const [i, r] of [440, 1150, 3000, 6600, 13500, 28000, 60000, 140000].entries()) LODS[i][1] = r * (i === 7 ? 1 : k); };

const kinds = id => { const k = id === 'rockies' ? 'alps' : 'desert', o = {}; for (const n in KIND[k]) o[n] = FLOOR[k].indexOf(KIND[k][n]).toFixed(1); return o; };

export class Land {
  constructor(q) { this.q = q; this.max = 1400; this.h = null; }
  // the files of a battlefield. Asked for early, kept until it is built
  static fetch(w) { const K = Land.got || (Land.got = new Map()); let p = K.get(w.id); if (!p) { p = Promise.all([getPacked(`land/${w.id}.a.png`), getPacked(`land/${w.id}.b.png`), getImage(`land/${w.id}.webp`), getImage(`sky/${w.id}.webp`)]); Land.floor(w, Land.q || {}); K.set(w.id, p); p.catch(() => K.delete(w.id)); } return p; }
  async load(w, info, say = () => { }) {
    this.w = w; const [a, b, img, sky] = await Land.fetch(w); this.sky = sky; Land.got.delete(w.id); say(.4); await breathe();
    const I = info[w.id], n = N, m = n >> 1, h = new Float32Array(n * n), un = (d, s) => { const v = new DataView(d.buffer, d.byteOffset), k = v.getUint32(0, true), hn = v.getUint32(4, true), o = new Int32Array(k * k); let hp = 8 + k * k; for (let i = 0; i < k * k; i++) { let z = d[8 + i]; if (z === 255) { z += d[hp] | (d[hp + 1] << 8); hp += 2; } o[i] = z & 1 ? -(z + 1 >> 1) : z >> 1; } for (let i = 1; i < k; i++) { o[i] += o[i - 1]; o[i * k] += o[(i - 1) * k]; } for (let y = 1; y < k; y++) { let p = y * k + 1; for (let x = 1; x < k; x++, p++) o[p] += o[p - 1] + o[p - k] - o[p - k - 1]; } return o; };
    const c = un(a); await breathe(); const r = un(b); say(.55); await breathe();
    // the points between: a smooth curve through their neighbours, then what was left over
    const M = m - 1; for (let y = 0; y < m; y++) { const o = y * 2 * n, s = y * m; for (let x = 0; x < m; x++) { const v = c[s + x]; h[o + x * 2] = v; h[o + x * 2 + 1] = (9 * (v + c[s + ((x + 1) & M)]) - c[s + ((x - 1) & M)] - c[s + ((x + 2) & M)]) / 16; } }
    for (let y = 0; y < m; y++) { const o = (y * 2 + 1) * n, p0 = ((y - 1) & M) * 2 * n, p1 = y * 2 * n, p2 = ((y + 1) & M) * 2 * n, p3 = ((y + 2) & M) * 2 * n; for (let x = 0; x < n; x++) h[o + x] = (9 * (h[p1 + x] + h[p2 + x]) - h[p0 + x] - h[p3 + x]) / 16; }
    let lo = 1e9, hi = -1e9; for (let i = 0; i < n * n; i++) { const v = (h[i] = h[i] * I.q0 + I.lo + r[i] * I.q1); if (v < lo) lo = v; if (v > hi) hi = v; } this.h = h; this.lo = lo; this.hi = hi; say(.7); await breathe();
    this.mask = pixels(img, n, n); this.drown(); say(.8); await breathe(); this.sun(); await breathe(); this.bounds(); this.textures(img); say(.9); await breathe(); this.floor = await Land.floor(w, this.q); this.build(); return this;
  }
  // nothing grows where there is water
  drown() { const M = this.mask, h = this.h, w = this.w, k = N - 1, off = (i, l) => { if (h[i] < l + .9) M[i * 4 + 1] = 0; else if (h[i] < l + 3) M[i * 4 + 1] = M[i * 4 + 1] * .6; }; if (w.water != null) for (let i = 0; i < N * N; i++) if (h[i] < w.water + 3) off(i, w.water); for (const l of w.lakes || []) { const r = Math.ceil(l.r / CELL) + 1, a = Math.round(l.x / CELL), b = Math.round(l.z / CELL); for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (!l.c || i * i + j * j < r * r) off((((b + j) & k) * N) + ((a + i) & k), l.y); } }
  // height anywhere (x, z in metres, any lap of the world)
  at(x, z) { const u = x / CELL, v = z / CELL, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, k = N - 1, a = (j & k) * N, b = ((j + 1) & k) * N, p = i & k, q = (i + 1) & k, h = this.h; return (h[a + p] * (1 - f) + h[a + q] * f) * (1 - g) + (h[b + p] * (1 - f) + h[b + q] * f) * g; }
  // with the water on top
  top(x, z) { const h = this.at(x, z); let t = this.w.water === null || this.w.water === undefined ? h : Math.max(h, this.w.water); for (const l of this.lakes) { if (l.y <= t) continue; let dx = x - l.x, dz = z - l.z; dx -= L * Math.round(dx / L); dz -= L * Math.round(dz / L); if (Math.abs(dx) < l.r && Math.abs(dz) < l.r && (!l.c || dx * dx + dz * dz < l.r * l.r)) t = l.y; } return t; }
  normal(x, z, o) { const e = 14; return o.set(this.at(x - e, z) - this.at(x + e, z), 2 * e, this.at(x, z - e) - this.at(x, z + e)).normalize(); }
  plants(x, z) { const k = N - 1; return this.mask[((Math.round(z / CELL) & k) * N + (Math.round(x / CELL) & k)) * 4 + 1] / 255; }
  // how much sun reaches a point in the air: 0 in the shade of the land, 1 in the open
  lit(x, y, z) { const m = N >> 1, k = m - 1, u = (x - 10) / 40, v = (z - 10) / 40, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, S = this.S, a = (j & k) * m, b = ((j + 1) & k) * m, p = i & k, q = (i + 1) & k; const s = (S[a + p] * (1 - f) + S[a + q] * f) * (1 - g) + (S[b + p] * (1 - f) + S[b + q] * f) * g; return smooth(-12, 12, y - s); }
  // first point where a line meets the ground. gives the distance, or -1
  ray(x, y, z, dx, dy, dz, far) { let t = 0; for (let i = 0; i < 260 && t < far; i++) { const g = y + dy * t - this.at(x + dx * t, z + dz * t); if (g < 0) { let a = Math.max(0, t - this._s), b = t; for (let k = 0; k < 8; k++) { const m = (a + b) / 2; if (y + dy * m < this.at(x + dx * m, z + dz * m)) b = m; else a = m; } return b; } if (y + dy * t > this.hi && dy >= 0) return -1; this._s = Math.max(6, g * .45); t += this._s; } return -1; }
  // shade: walk away from the sun one row at a time, carrying the edge of the shadow and letting it fall as the light does
  sun() {
    const n = N, h = this.h, s = AIR.uSun.value, ax = Math.abs(s.x) >= Math.abs(s.z), main = ax ? s.x : s.z, side = (ax ? s.z : s.x) / Math.abs(main), drop = CELL * Math.hypot(1, side) * Math.tan(Math.asin(s.y)), dir = main > 0 ? -1 : 1, S = new Float32Array(n * n).fill(-1e5), k = n - 1, P = new Float32Array(n).fill(-1e5), Q = new Float32Array(n);
    // row i takes from the row nearer the sun, shifted sideways
    const fi = Math.floor(side), ff = side - fi; for (let q = 0; q < n * 1.5; q++) { const i = (dir > 0 ? q : -q) & k; for (let j = 0; j < n; j++) { const j0 = (j + fi) & k, e = P[j0] * (1 - ff) + P[(j0 + 1) & k] * ff - drop, o = ax ? j * n + i : i * n + j, v = h[o]; S[o] = e; Q[j] = e > v ? e : v; } P.set(Q); }
    this.Sf = S; const m = n >> 1, C = (this.S = new Float32Array(m * m)); for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) C[y * m + x] = Math.max(S[y * 2 * n + x * 2], S[y * 2 * n + x * 2 + 1], S[(y * 2 + 1) * n + x * 2], this.h[y * 2 * n + x * 2] - 60);
  }
  bounds() { // lowest and highest ground in every 80 m square, and in bigger and bigger ones
    let m = N >> 2, a = new Float32Array(m * m), b = new Float32Array(m * m); const h = this.h, k = N - 1; for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { let lo = 1e9, hi = -1e9; for (let j = -1; j < 5; j++) for (let i = -1; i < 5; i++) { const v = h[((y * 4 + j) & k) * N + ((x * 4 + i) & k)]; if (v < lo) lo = v; if (v > hi) hi = v; } a[y * m + x] = lo - 4; b[y * m + x] = hi + 4; }
    this.mm = [[m, a, b]]; while (m > 1) { const M = m >> 1, A = new Float32Array(M * M), B = new Float32Array(M * M); for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const p = y * 2 * m + x * 2; A[y * M + x] = Math.min(a[p], a[p + 1], a[p + m], a[p + m + 1]); B[y * M + x] = Math.max(b[p], b[p + 1], b[p + m], b[p + m + 1]); } this.mm.push([M, A, B]); m = M; a = A; b = B; }
  }
  textures(img) {
    const n = N, h = this.h, k = n - 1, S = this.Sf, o = new Uint8Array(n * n * 4), M = this.mask; for (let y = 0, p = 0; y < n; y++) { const u = ((y - 1) & k) * n, d = ((y + 1) & k) * n, r = y * n; for (let x = 0; x < n; x++, p += 4) { const l = (x - 1) & k, e = (x + 1) & k, v = h[r + x], gx = (h[r + e] - h[r + l]) / 40, gz = (h[d + x] - h[u + x]) / 40, q = 1 / Math.sqrt(gx * gx + gz * gz + 1); o[p] = 127.5 - gx * q * 127.5; o[p + 1] = 127.5 - gz * q * 127.5; o[p + 2] = sat((v - S[r + x]) / 26 + .42) * 255; o[p + 3] = clamp(127 + (h[r + l] + h[r + e] + h[u + x] + h[d + x] - 4 * v) * 2.2, 0, 255); } }
    // on a sharp rim, light and slope come out like beads on a grid this coarse: even them out there, and only there
    { const C = [], M = new Uint8Array(n * n); for (let y = 0; y < n; y++) { const u = ((y - 1) & k) * n, d = ((y + 1) & k) * n, r = y * n; for (let x = 0; x < n; x++) { const q = h[r + ((x - 1) & k)] + h[r + ((x + 1) & k)] + h[u + x] + h[d + x] - 4 * h[r + x]; if (q > 20 || q < -20) for (let j = -2; j <= 2; j++) { const z = ((y + j) & k) * n; for (let i = -2; i <= 2; i++) M[z + ((x + i) & k)] = 1; } } } for (let i = 0; i < n * n; i++) if (M[i]) C.push(i);
      const T1 = new Uint8Array(C.length * 4), W = [1, 2, 1]; for (let it = 0; it < 3; it++) { for (let c = 0; c < C.length; c++) { const p = C[c], y = p / n | 0, x = p & k; let s0 = 8, s1 = 8, s2 = 8, s3 = 8; for (let j = -1; j < 2; j++) { const r = ((y + j) & k) * n; for (let i = -1; i < 2; i++) { const q = (r + ((x + i) & k)) * 4, w = W[i + 1] * W[j + 1]; s0 += o[q] * w; s1 += o[q + 1] * w; s2 += o[q + 2] * w; s3 += o[q + 3] * w; } } c *= 4; T1[c] = s0 >> 4; T1[c + 1] = s1 >> 4; T1[c + 2] = s2 >> 4; T1[c + 3] = s3 >> 4; c /= 4; } for (let c = 0; c < C.length; c++) { const q = C[c] * 4; o[q] = T1[c * 4]; o[q + 1] = T1[c * 4 + 1]; o[q + 2] = T1[c * 4 + 2]; o[q + 3] = T1[c * 4 + 3]; } } }
    this.Sf = null; const D = (a, w, H, f, t, x = {}) => Object.assign(new T.DataTexture(a, w, H, f, t), { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, magFilter: T.LinearFilter, minFilter: T.LinearFilter, needsUpdate: true, ...x });
    this.tH = D(h, n, n, T.RedFormat, T.FloatType, { magFilter: T.NearestFilter, minFilter: T.NearestFilter }); this.tN = D(o, n, n, T.RGBAFormat, T.UnsignedByteType, { minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: this.q.aniso }); this.tM = D(M, n, n, T.RGBAFormat, T.UnsignedByteType, { minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true });
    // shade height and ground height together, coarse, for light in the air and for mirrors
    const m = n >> 1, f = new Uint16Array(m * m * 2), F = T.DataUtils.toHalfFloat, lo = this.lo; for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const p = y * m + x; f[p * 2] = F(this.S[p] - lo); f[p * 2 + 1] = F(h[y * 2 * n + x * 2] * .5 + h[(y * 2 + 1) * n + x * 2 + 1] * .5 - lo); } this.tL = D(f, m, m, T.RGFormat, T.HalfFloatType);
    this.tSt = this.strata();
  }
  // the rock column as a picture: up is up, and side by side a few ways it could have been laid down
  strata() {
    const w = this.w, H = 1024, V = 8, d = new Uint8Array(H * V * 4), lo = Math.min(this.lo, w.strata[0][0]) - 10, hi = Math.max(this.hi, w.strata.at(-1)[0]) + 10, K = w.strata.map(s => [s[0], new T.Color(s[1]).convertLinearToSRGB(), s[2]]); this.st = [lo, 1 / (hi - lo)];
    const R = rand(77), thin = Array.from({ length: 5 }, (_, o) => { const n = Math.round((hi - lo) / [46, 21, 9.5, 4.6, 2.4][o]), a = Array.from({ length: n + 2 }, () => R() * 2 - 1); return y => { const t = (y - lo) / (hi - lo) * n, i = Math.floor(t), f = smooth(.32, .68, t - i); return mix(a[i], a[Math.min(n + 1, i + 1)], f); }; });
    for (let v = 0; v < V; v++) for (let i = 0; i < H; i++) { const y = lo + (i + .5) / H * (hi - lo) + Math.sin(v * 2.4) * 5; let k = 1; while (k < K.length - 1 && K[k][0] < y) k++; const A = K[k - 1], B = K[k], t = sat((y - A[0]) / Math.max(1, B[0] - A[0])), hard = mix(A[2], B[2], t), cal = w.calm ?? 1, a = (thin[0](y + v * 3) * .35 + thin[1](y + v * 7) * .30 + thin[2](y - v * 5) * .28 + thin[3](y + v * 11) * .22 + thin[4](y) * .14) * cal, L1 = 1 + a * .20, warm = thin[1](y * .97 + 40) * .06, p = (v * H + i) * 4; d[p] = clamp(mix(A[1].r, B[1].r, t) * (L1 + warm) * 255, 0, 255); d[p + 1] = clamp(mix(A[1].g, B[1].g, t) * L1 * 255, 0, 255); d[p + 2] = clamp(mix(A[1].b, B[1].b, t) * (L1 - warm) * 255, 0, 255); d[p + 3] = clamp((hard * .55 + a * .45 * (.4 + hard * .6) + .12) * 255, 0, 255); }
    return Object.assign(new T.DataTexture(d, H, V, T.RGBAFormat), { wrapS: T.ClampToEdgeWrapping, wrapT: T.MirroredRepeatWrapping, magFilter: T.LinearFilter, minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true, colorSpace: T.SRGBColorSpace, anisotropy: this.q.aniso, needsUpdate: true });
  }
  // the scanned materials a battlefield is made of. two stacks of pictures: colour and height in one; slopes, roughness and how open to the sky in the other
  static floor(w, q) {
    const set = FLOOR[w.id === 'rockies' ? 'alps' : 'desert'], dir = (q.tex || 512) >= 1024 ? 'hi' : 'lo', key = dir + set.join(), was = Land.fl; if (was && was.key === key) return was.p;
    const p = Promise.all(set.flatMap(n => [getImage(`tex/${dir}/${n}.c.webp`), getImage(`tex/${dir}/${n}.d.webp`)])).then(async im => {
      const s = im[0].naturalWidth, n = s * s, h = s >> 1, A = new Uint8Array(n * 4 * set.length), B = new Uint8Array(n * 4 * set.length); for (let i = 0; i < set.length; i++) { const c = pixels(im[i * 2], s, s), d = pixels(im[i * 2 + 1], s, s * 3 + h), o = i * n * 4; await breathe(); for (let k = 0, x = 0, y = 0; k < n; k++) { const q = o + k * 4, r = (3 * n + (y >> 1) * s + (x >> 1)) * 4; A[q] = c[k * 4]; A[q + 1] = c[k * 4 + 1]; A[q + 2] = c[k * 4 + 2]; A[q + 3] = d[(2 * n + k) * 4]; B[q] = d[k * 4]; B[q + 1] = d[(n + k) * 4]; B[q + 2] = d[r]; B[q + 3] = d[r + h * 4]; if (++x === s) { x = 0; y++; } } im[i * 2] = im[i * 2 + 1] = null; await breathe(); }
      // once it is on the graphics chip, nothing here needs the numbers any more
      const t = d => { const x = new T.DataArrayTexture(d, s, s, set.length); return Object.assign(x, { onUpdate: () => { x.image = { data: null, width: s, height: s, depth: set.length }; x.onUpdate = null; }, format: T.RGBAFormat, type: T.UnsignedByteType, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, magFilter: T.LinearFilter, minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: q.aniso, needsUpdate: true }); }, o = { A: t(A), B: t(B), set }; if (was) was.p.then(x => { x.A.dispose(); x.B.dispose(); }, () => { }); return o;
    }); Land.fl = { key, p }; p.catch(() => { if (Land.fl && Land.fl.key === key) Land.fl = null; }); return p;
  }
  build() {
    const g = new T.InstancedBufferGeometry(), P = [], I = []; for (let z = 0; z <= G; z++) for (let x = 0; x <= G; x++) P.push(x, 0, z); for (let z = 0; z < G; z++) for (let x = 0; x < G; x++) { const a = z * (G + 1) + x, b = a + 1, c = a + G + 1, d = c + 1; const m = (G + 1) * (G + 1) + z * G + x; I.push(a, m, b, b, m, d, d, m, c, c, m, a); } for (let z = 0; z < G; z++) for (let x = 0; x < G; x++) P.push(x + .5, 0, z + .5);
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); this.iA = new T.InstancedBufferAttribute(new Float32Array(this.max * 4), 4).setUsage(T.DynamicDrawUsage); this.iB = new T.InstancedBufferAttribute(new Float32Array(this.max * 2), 2).setUsage(T.DynamicDrawUsage); g.setAttribute('iA', this.iA); g.setAttribute('iB', this.iB); g.instanceCount = 0;
    const w = this.w, C = w.col, id = { canyon: 0, rockies: 1, redrock: 2, slick: 3 }[w.id]; this.lakes = w.lakes || [];
    this.u = { ...AIR, ...LAMPU, ...EYE, tH: { value: this.tH }, tN: { value: this.tN }, tM: { value: this.tM }, tSt: { value: this.tSt }, tA: { value: this.floor.A }, tB: { value: this.floor.B }, tNo: { value: Land.tNo || (Land.tNo = chance()) }, uVP: { value: new T.Matrix4() }, uR: { value: LODS.map(l => l[1]) }, uPix: { value: .001 }, uSt: { value: new T.Vector2(...this.st) }, cSoil: { value: lin(C.soil) }, cSand: { value: lin(C.sand) }, cScrub: { value: lin(C.scrub) }, cWood: { value: lin(C.wood) }, cWood2: { value: lin(C.wood2) }, cSnow: { value: lin(C.snow) }, cBounce: { value: lin(C.bounce) }, uLine: { value: new T.Vector4(w.treeLine || 9e3, w.snowLine || 9e4, w.water ?? -1e4, this.q.woodFar || 1500) }, uJet: { value: Array.from({ length: 2 }, () => new T.Vector4(0, -1e5, 0, 0)) }, uJetA: { value: Array.from({ length: 2 }, () => new T.Vector4(1, 0, 0, 10)) } };
    this.mat = new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: this.u, defines: { TABLE: 1, WORLD: id, ...kinds(w.id), DETAIL: this.q.detail, RUNS: this.q.runs ?? 4, ...{ CALM0: '.06', CALM1: '.34', SLOPEA: '.105', CLIFFA: '.080', STEEP0: '1.', STEEP1: '2.2', FORESTR: '.10', VARN: '.75', UP0: '1.4', UP1: '1.95', LAY0: '1.0', LAY1: '2.4', TOPS: '2400.', TOPF: '384.', SEEP0: '1330.', SEEP1: '1560.' }, ...(w.carve || {}) }, vertexShader: VS, fragmentShader: FS }); this.mesh = new T.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.matrixAutoUpdate = false; this.geo = g;
    this.group = new T.Group(); this.group.add(this.mesh); this.A = { geo: g, iA: this.iA, iB: this.iB, u: this.u, k: 1, lod: this.q.lod, far: this.q.far, max: this.max, clip: -1e9, pl: Array.from({ length: 5 }, () => new Float64Array(4)), n: 0 }; this.pl = this.A.pl; if (w.water != null || this.lakes.length) this.twin();
  }
  // the land as still water shows it: the same squares, coarser, painted in one go, and nothing of what lies below the water
  twin() {
    const g = new T.InstancedBufferGeometry(), max = 700, k = this.q.reflReach || .5, a = n => new T.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(T.DynamicDrawUsage); g.setAttribute('position', this.geo.attributes.position); g.setIndex(this.geo.index); const iA = a(4), iB = a(2); g.setAttribute('iA', iA); g.setAttribute('iB', iB); g.instanceCount = 0;
    const u = { ...this.u, uVP: { value: new T.Matrix4() }, uR: { value: LODS.map((l, i) => l[1] * (i > 5 ? 1 : k)) }, uPix: { value: .001 }, uClip: { value: 0 } }, m = new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: u, defines: { ...this.mat.defines, DETAIL: 0, RUNS: 2 }, vertexShader: VS, fragmentShader: LITE }), o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 1; o.matrixAutoUpdate = false; o.layers.set(1); this.group.add(o);
    this.B = { geo: g, iA, iB, u, k, lod: Math.max(1, this.q.lod), far: this.q.far * .8, max, clip: 0, pl: Array.from({ length: 5 }, () => new Float64Array(4)), n: 0, mat: m };
  }
  // choose squares: fine ones near, coarse ones far, only those in sight. E: for whose eyes, yours or those of the water
  see(cam, H = 720, E = this.A) {
    const u = E.u; this.E = E; u.uPix.value = 2 * Math.tan(cam.fov * Math.PI / 360) / H; const m = u.uVP.value.copy(cam.matrixWorldInverse); m.elements[12] = m.elements[13] = m.elements[14] = 0; m.premultiply(cam.projectionMatrix); const e = m.elements, P = E.pl, set = (i, a, b, c, d) => { const q = P[i]; q[0] = a; q[1] = b; q[2] = c; q[3] = d; };
    set(0, e[3] + e[0], e[7] + e[4], e[11] + e[8], e[15] + e[12]); set(1, e[3] - e[0], e[7] - e[4], e[11] - e[8], e[15] - e[12]); set(2, e[3] + e[1], e[7] + e[5], e[11] + e[9], e[15] + e[13]); set(3, e[3] - e[1], e[7] - e[5], e[11] - e[9], e[15] - e[13]); set(4, e[3], e[7], e[11], e[15]);
    const c = AIR.uCam.value; this.cx = c.x; this.cy = c.y; this.cz = c.z; E.n = 0; const top = LODS.length - 1, s = LODS[top][0] * G, R = E.far, x0 = Math.floor((c.x - R) / s), x1 = Math.floor((c.x + R) / s), z0 = Math.floor((c.z - R) / s), z1 = Math.floor((c.z + R) / s); for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.node(x, z, top);
    E.iA.clearUpdateRanges(); E.iB.clearUpdateRanges(); E.iA.addUpdateRange(0, E.n * 4); E.iB.addUpdateRange(0, E.n * 2); E.iA.needsUpdate = E.iB.needsUpdate = true; E.geo.instanceCount = E.n;
  }
  node(ix, iz, l) {
    const E = this.E, cell = LODS[l][0], s = cell * G, x = ix * s - this.cx, z = iz * s - this.cz; let lo = this.lo, hi = this.hi; if (l < 7) { const M = this.mm[l], k = M[0] - 1, p = (iz & k) * M[0] + (ix & k); lo = M[1][p]; hi = M[2][p]; } if (hi < E.clip) return; if (lo < E.clip) lo = E.clip; lo -= this.cy; hi -= this.cy;
    for (let i = 0; i < 5; i++) { const q = E.pl[i]; if (q[0] * (q[0] > 0 ? x + s : x) + q[1] * (q[1] > 0 ? hi : lo) + q[2] * (q[2] > 0 ? z + s : z) + q[3] < 0) return; }
    const dx = x > 0 ? x : x + s < 0 ? -x - s : 0, dy = lo > 0 ? lo : hi < 0 ? -hi : 0, dz = z > 0 ? z : z + s < 0 ? -z - s : 0, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d > E.far) return;
    if (l > E.lod && d < E.u.uR.value[l - 1]) { const a = ix * 2, b = iz * 2, fx = x + s / 2 < 0 ? 1 : 0, fz = z + s / 2 < 0 ? 1 : 0; this.node(a + fx, b + fz, l - 1); this.node(a + 1 - fx, b + fz, l - 1); this.node(a + fx, b + 1 - fz, l - 1); this.node(a + 1 - fx, b + 1 - fz, l - 1); return; }
    if (E.n >= E.max) return; const i = E.n++, A = E.iA.array, B = E.iB.array, w = v => ((v % N) + N) % N; A[i * 4] = x; A[i * 4 + 1] = z; A[i * 4 + 2] = cell; A[i * 4 + 3] = l; B[i * 2] = w(ix * s / CELL); B[i * 2 + 1] = w(iz * s / CELL);
  }
  dispose() { for (const t of [this.tH, this.tN, this.tM, this.tL, this.tSt]) t && t.dispose(); this.geo && this.geo.dispose(); this.mat && this.mat.dispose(); if (this.B) { this.B.geo.dispose(); this.B.mat.dispose(); } this.h = this.S = this.mask = null; }
}

// Erosion noise, all of it. Runs of gullies from wide to narrow: each run follows the slopes the wider ones left, and keeps off their crests and beds, so that they branch like the real thing.
// q: which way is up, and how steeply; it comes back with the gullies in it. px: metres a picture point covers, finer runs than that are left out. e: +1 on a crest, -1 in a gully bed. gives how far the ground is cut
const CARVE = /* glsl */`
float carve(vec2 p,inout vec2 q,float mid,float all,float px,int runs,out float e,out float busy){
  float s0=length(q),stp=smoothstep(STEEP0,STEEP1,s0),on=smoothstep(CALM0,CALM1,s0)*all*clamp(.80+.85*mid,.12,1.35),A=mix(SLOPEA,CLIFFA,stp)*sqrt(1.+s0*s0),lam=68.26667,dh=0.,m=1.;int n=600;e=0.;busy=0.;if(on<.004)return 0.;
  for(int k=0;k<runs;k++){float f=1.-smoothstep(.15,.40,px/lam);if(f<=0.)break;float sl=length(q)+1e-4;vec3 g=gully(p,q/sl,lam,n);float a=lam*A*on*f*m*(k<2?1.:smoothstep(.10,.75,s0)*.85+.15);q+=a*g.yz*(1.+.35*(1.-abs(g.x)));dh+=a*(g.x-.45);e+=g.x*f*m*(k==0?1.:.75);busy+=f*m;m*=.30+.70*sqrt(max(0.,1.-g.x*g.x));lam*=.5;n*=2;}
  e*=on*min(1.,mix(SLOPEA,CLIFFA,stp)*13.+.10);return dh;}
`;
const VS = /* glsl */`precision highp float;precision highp int;precision highp sampler2D;
uniform sampler2D tH;uniform mat4 uVP;uniform float uR[8];uniform vec3 uCam;in vec4 iA;in vec2 iB;out vec3 vRel;out vec3 vTx;
${NOISE_GLSL}${RAND_GLSL}${CARVE}
float H(vec2 x){vec2 f=floor(x),t=x-f;ivec2 i=ivec2(f);return mix(mix(texelFetch(tH,i&2047,0).r,texelFetch(tH,(i+ivec2(1,0))&2047,0).r,t.x),mix(texelFetch(tH,(i+ivec2(0,1))&2047,0).r,texelFetch(tH,(i+ivec2(1,1))&2047,0).r,t.x),t.y);}
vec4 W(float t){float a=t*t,b=a*t;return vec4(-.5*b+a-.5*t,1.5*b-2.5*a+1.,-1.5*b+2.*a+.5*t,.5*b-.5*a);}
float Hc(vec2 x){vec2 f=floor(x),t=x-f;ivec2 i=ivec2(f)-1;vec4 a=W(t.x),b=W(t.y);float s=0.;for(int y=0;y<4;y++){float r=0.;for(int k=0;k<4;k++)r+=a[k]*texelFetch(tH,(i+ivec2(k,y))&2047,0).r;s+=b[y]*r;}return s;}
void main(){float c=iA.z;int l=int(iA.w+.5);vec2 g=position.xz;vec3 r=vec3(iA.x+g.x*c,0.,iA.y+g.y*c);vec2 x=iB+g*(c/20.);float h=H(x);r.y=h-uCam.y;float d=length(r),R=uR[l],cut=0.;
  // before a finer square gives way to a coarser one, its points slide on to the coarser one's
  float k=clamp((d/R-.72)/.23,0.,1.);bool mid=fract(g.x)>.25;if(mid){vec2 q=floor(g),od=fract(q*.5)*2.;g=mix(g,q-od+od.x*od.y,k);}else g-=fract(g*.5)*2.*k;r.xz=vec2(iA.x+g.x*c,iA.y+g.y*c);x=iB+g*(c/20.);h=c<15.||(mid&&c<25.)?Hc(x):H(x);
  // the two widest runs of gullies are truly cut into the ground nearby. they are gone before the coarser squares begin, or the seam would open
  #if DETAIL>0
  if(c<15.&&d<uR[1]*.94){vec2 q=vec2(H(x+vec2(.6,0.))-H(x-vec2(.6,0.)),H(x+vec2(0.,.6))-H(x-vec2(0.,.6)))/24.,p=x*20.;float s=length(q);if(s>.05){float e,f;cut=carve(p,q,vnoise(p/80.),smoothstep(uR[1]*.94,uR[1]*.54,d),c*.5,2,e,f);h+=cut;}}
  #endif
  r.y=h-uCam.y;vRel=r;vTx=vec3(x,cut);gl_Position=uVP*vec4(r,1.);}`;

const FS = /* glsl */`precision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DArray;
layout(location=0) out highp vec4 o;in vec3 vRel;in vec3 vTx;uniform sampler2D tN,tM,tSt;uniform sampler2DArray tA,tB;uniform vec2 uSt;uniform float uPix;uniform vec3 cSoil,cSand,cScrub,cWood,cWood2,cSnow,cBounce;uniform vec4 uLine,uJet[2],uJetA[2];
${AIR_GLSL}${LAMP_GLSL}${NOISE_GLSL}${RAND_GLSL}${CARVE}${EYE_GLSL}
// one look at a scanned material. c: how much lighter or darker, redder or greener than its average. h: height. n: slopes. r: roughness. o: how open to the sky
struct Mt{vec3 c;float h,r,o;vec2 n;};
// how often a picture is laid in one lap of the world. always a whole number
#define LAP(n) (n/40960.)
// where a whole repeat shrinks to a few points, its average will do
#define FAR(k) (px*(k)>.24)
Mt pick(vec2 u,float l,vec2 x,vec2 y){vec4 a=textureGrad(tA,vec3(u,l),x,y),b=textureGrad(tB,vec3(u,l),x,y);return Mt(a.rgb*a.rgb*4.,a.a,b.b,b.a,b.rg*2.-1.);}
Mt blend(Mt a,Mt b,float k){return Mt(mix(a.c,b.c,k),mix(a.h,b.h,k),mix(a.r,b.r,k),mix(a.o,b.o,k),mix(a.n,b.n,k));}
// laid on the ground as it is; laid across, so that two sizes of one picture never line up; laid on a wall
#define LAY(l,k) pick(p*(k),l,dpx*(k),dpy*(k))
#define CROSS(l,k) pick(p.yx*(k)+.37,l,dpx.yx*(k),dpy.yx*(k))
#define SIDE(u,l,k,c) pick((u)*(k),l,vec2(dpx.c,-dys.x)*(k),vec2(dpy.c,-dys.y)*(k))
void main(){float d=length(vRel);vec3 v=-vRel/d;vec2 uv=(vTx.xy+.5)/2048.,p=vTx.xy*20.;float y=uCam.y+vRel.y;vec4 a=texture(tN,uv);vec3 m=texture(tM,uv).rgb;
  vec3 n;n.xz=a.rg*2.-1.;n.y=sqrt(max(.02,1.-dot(n.xz,n.xz)));vec2 g=-n.xz/n.y,g0=g;float s0=length(g),big=vnoise(p/320.),mid=vnoise(p/80.),px=d*uPix/sqrt(max(dot(n,v),.12)),er,busy;
  float dh=carve(p,g,mid,1.,px,RUNS,er,busy)-vTx.z;float sl=length(g);n=normalize(vec3(-g.x,1.,-g.y));
  // the beds of rock stay level while the ground is cut back through them: that is what draws them out into points and bays
  // seen from the side they are thin and sharp, but never ruled with a pen: joints and falls have broken every edge. where the ground lies flatter, rubble hides all but the thickest
  float ys=y+dh;vec2 w=mix(g0,g,.22);w*=w;w*=w;w/=w.x+w.y+1e-5;float wa=abs(g0.x)>abs(g0.y)?p.y:p.x,nearby=1.-smoothstep(500.,1700.,d),jag=0.;if(nearby>0.)jag=(vnoise(vec2(wa/20.,ys/8.))*2.4+vnoise(vec2(wa/8.+9.,ys/3.1))*1.1)*nearby;
  float yy=ys+6.*big+2.2*mid+jag,lay=3.8*(1.-smoothstep(LAY0,LAY1,s0*.55+sl*.45));vec2 su=vec2((yy-uSt.x)*uSt.y,.5+big*.22+mid*.05);vec4 st=texture(tSt,su,lay),st2=st;if(d<5000.)st2=textureGrad(tSt,su+vec2(.0016,0.),dFdx(su)*exp2(lay),dFdy(su)*exp2(lay));float ledge=(st.a-st2.a)*2.4,yt=y+dh*.35;
  // ---- rock, seen from the side it faces: near, and again ever larger
  const Mt EVEN=Mt(vec3(1.),.5,.82,1.,vec2(0.));
  float hard=step(.47,texture(tSt,vec2(su.x-jag*uSt.y,su.y),2.5).a+mid*.05),lr=hard>.5?WALL:BEDS;vec2 ux=vec2(p.y,-yt),uz=vec2(p.x,-yt);
  float calmS=1.,veg=m.g,dep=m.b,rock=smoothstep(.62,.98,s0*.62+sl*.38+er*.20+mid*.08+big*.05),rk=rock;vec2 dpx=dFdx(p),dpy=dFdy(p),dys=vec2(dFdx(yt),dFdy(yt));
  #if WORLD==1
  rk=max(smoothstep(1.02,1.50,s0*.70+sl*.30+er*.34+mid*.14+.2),smoothstep(3380.,3760.,y+er*70.));
  #elif WORLD==3
  rk=1.;
  #endif
  // walls wear the scan of a wall, near and again five times as large; rock that lies back wears one made to be seen from above
  Mt q1=EVEN,q2=EVEN;vec2 rw=vec2(0.),rt=rw;float nr=1./(1.+d/5200.),up=smoothstep(UP1,UP0,s0*.6+sl*.4);
  if(rk>.012){
    if(up<.985){const float K1=LAP(2400.),K2=LAP(450.);bool f1=!FAR(K1),f2=!FAR(K2);
      if(w.x>.05){if(f1)q1=SIDE(ux,lr,K1,y);if(f2)q2=SIDE(ux+31.,lr,K2,y);}
      if(w.y>.05){float k=w.x>.05?w.y/(w.x+w.y):1.;if(f1)q1=blend(q1,SIDE(uz,lr,K1,x),k);if(f2)q2=blend(q2,SIDE(uz+31.,lr,K2,x),k);}
      #if DETAIL>1
      if(d<420.){const float K0=LAP(9500.);Mt q0;if(w.y>w.x)q0=SIDE(uz,WALL,K0,x);else q0=SIDE(ux,WALL,K0,y);float k=smoothstep(420.,90.,d)*.75;q1.c*=mix(vec3(1.),q0.c,k);q1.n+=q0.n*k;q1.o*=mix(1.,q0.o,k);}
      #endif
      rw=(q1.n*1.6*nr+q2.n*1.9)*(1.-up);
      // a kilometre off, the wall wears it once more, as big as a house front
      
      #if DETAIL>1
      float k3=smoothstep(.045,.17,px*K1)*(1.-up);
      #else
      float k3=smoothstep(.11,.21,px*K1)*(1.-up);
      #endif
      if(k3>.01){const float K3=LAP(94.);Mt q3=EVEN,qz;if(w.x>.12)q3=SIDE(ux+57.,WALL,K3,y);if(w.y>.12){qz=SIDE(uz+57.,WALL,K3,x);if(w.x>.12)q3=blend(q3,qz,w.y/(w.x+w.y));else q3=qz;}
        rw+=q3.n*2.7*k3;q2.c*=mix(vec3(1.),q3.c*sqrt(q3.c),.80*k3);q2.o*=mix(1.,q3.o*q3.o,.75*k3);q2.h=mix(q2.h,q3.h,.55*k3);}}
    if(up>.015){const float K1=LAP(TOPS),K2=LAP(TOPF);Mt b1=EVEN,b2=EVEN;if(!FAR(K1))b1=LAY(TOP,K1);if(!FAR(K2))b2=CROSS(WALL,K2);q1=blend(q1,b1,up);q2=blend(q2,b2,up);b1.o=.35+.65*b1.o;rt=(b1.n*1.25*nr+b2.n.yx*1.1)*up;}}
  // ---- how much of what lies here
  #if WORLD==1
  rock=smoothstep(1.02,1.50,s0*.70+sl*.30+er*.34+mid*.14+q2.h*.4-.2)*.94;rock=max(rock,smoothstep(3380.,3760.,y+er*70.)*smoothstep(.30,.62,s0*.6+sl*.4+er*.30));
  #elif WORLD==3
  rock=max(rock,(1.-dep)*.86*smoothstep(1290.,1320.,y)+(1.-smoothstep(1285.,1300.,y)));
  #endif
  float talus=smoothstep(.26,.52,s0*.6+sl*.4-er*.05)*(1.-rock),bed=smoothstep(.0,-.75,er)*(1.-rock*.6); // rubble below the walls; fine stuff washed into the gully beds
  // ---- the ground cover
  vec3 stc=st.rgb,soil=cSoil;float l1=dep+mid*.07+vnoise(p/10.)*.09>.35&&s0+mid*.03<.22?SAND:SOIL,wood=smoothstep(.40,.56,veg+mid*.13+er*FORESTR),scrub=smoothstep(.04,.40,veg)*(1.-wood),mixT=0.,farw=smoothstep(uLine.w*.55,uLine.w,d),mic=0.;Mt t1=EVEN,t2=EVEN,t3=EVEN,gt=EVEN;if(rock<.992){
  vec3 above=texture(tSt,su+vec2(46.*uSt.y,0.)).rgb;soil=mix(cSoil,mix(stc,above,.5),.34+.44*talus);
  #if WORLD==0
  soil=mix(soil,cSand,smoothstep(762.,726.,y)*.8);soil=mix(soil,cSoil*vec3(.86,.92,.86),smoothstep(2225.,2250.,y));soil=mix(soil,vec3(.27,.27,.19),smoothstep(1118.,1135.,ys)*smoothstep(1290.,1220.,ys)*.45);
  #endif
  soil=mix(soil,cSand,(dep*(1.-talus)*.6+bed*.30));soil*=1.+.12*big+.10*mid;
  #if WORLD==1
  l1=SCRUB;
  #else
  // scrub creeps into sand and stones tuft by tuft
  float creep=smoothstep(.05,.42,scrub);if(creep>.96)l1=SCRUB;
  #if DETAIL<2
  if(creep>.48+vnoise(p/2.5)*.30)l1=SCRUB;
  #endif
  #endif
  bool crown=wood>.5&&farw>.3;if(wood>.5)l1=crown?CROWN:LEAVES;bool dune=l1==SAND&&SAND!=SOIL;float gk=crown?LAP(394.):dune?LAP(1107.):l1==SCRUB?LAP(2156.):LAP(3151.);
  if(!FAR(gk)){t1=LAY(l1,gk);
    #if DETAIL>1
    // the same scan once more, turned and shifted: which of the two shows wanders about, so that no pattern repeats
    if(!crown&&d<2600.){float g2=dune?LAP(787.):l1==SCRUB?LAP(1531.):LAP(2239.);Mt b;if(dune)b=pick(p*g2+.43,l1,dpx*g2,dpy*g2);else{b=CROSS(l1,g2);b.n=b.n.yx;}t1=blend(t1,b,smoothstep(.30,.70,.5+vnoise(p/40.+7.)*.9+(b.h-t1.h)*.35));}
    #endif
    // small stones and ripples cast small shadows when the sun is low
    if(d<900.){vec2 so=uSun.xz/max(length(uSun.xz),.05)*min(.55,.16/max(uSun.y,.1));float lo=log2(max(px*gk*1024.,1.));mic=textureLod(tA,vec3((p+so)*gk,l1),lo).a-t1.h;
      #if DETAIL>1
      mic=max(mic,textureLod(tA,vec3((p+so*2.2)*gk,l1),lo+.5).a-t1.h-.06);
      #endif
      mic*=smoothstep(900.,250.,d);}}
  #if WORLD!=1&&DETAIL>1
  if(creep>.02&&creep<=.96&&wood<=.5&&!FAR(LAP(2156.))){Mt b=LAY(SCRUB,LAP(2156.));t1=blend(t1,b,smoothstep(.34,.66,creep*1.05+(b.h-.3)*1.1*(1.-abs(creep*2.-1.))));}
  #endif
  if(talus>.02&&!FAR(LAP(3724.))){t2=CROSS(RUBBLE,LAP(3724.));t2.n=t2.n.yx;}
  if(dune){const float g3=LAP(275.);if(!FAR(g3)){t3=LAY(l1,g3);float k=(.25+.75*smoothstep(-.35,.45,vnoise(p/160.+3.)))*(1.-smoothstep(.012,.05,px*g3));t3.n*=k;t3.c=mix(vec3(1.),t3.c,k);t3.o=mix(1.,t3.o,k);t3.h=mix(.5,t3.h,k);}}else{float g3=crown?LAP(299.):LAP(611.);if(!FAR(g3)){t3=CROSS(l1,g3);t3.n=t3.n.yx;}}
  #if DETAIL>1
  if(!FAR(LAP(95.))){Mt w3=LAY(WALL,LAP(95.));t3.c*=mix(vec3(1.),w3.c,.42);t3.h=t3.h*.6+w3.h*.4;}
  #endif
  // where two kinds meet, the higher grain wins: stones stand out of soil, soil fills the cracks
  mixT=smoothstep(.36,.64,talus*.92+(t2.h-t1.h)*.75*step(.02,talus));if(wood>.5)mixT*=.25;gt=blend(t1,t2,mixT);}
  wood*=1.-smoothstep(.35,.75,rock);scrub*=1.-rock;
  // ---- paint
  vec3 m3=mix(vec3(1.),t3.c,.62);vec3 cr=stc*.80*mix(vec3(1.),q1.c,.90)*mix(vec3(1.),q2.c*sqrt(max(q2.c,.0)),.72);float rr=q1.r*.55+q2.r*.45,qh=q1.h*.6+q2.h*.4;
  #if WORLD!=1
  if(rock>.02){// desert varnish: minerals washed down the wall for ten thousand years, dark and a little shiny
    float s=vnoise(vec2(wa/6.4,ys/150.))*.55+vnoise(vec2(wa/20.,ys/240.+7.))*.6+big*.35;float vn=smoothstep(.02,.62,s)*smoothstep(1.05,1.7,s0)*hard*VARN;cr*=mix(vec3(1.),vec3(.40,.35,.37),vn);rr=mix(rr,.45,vn*.8);}
  #else
  if(rock>.02){float li=smoothstep(.1,.7,vnoise(p/16.)*.6+mid*.6);cr=mix(cr,cr*vec3(.72,.76,.70)+vec3(.012,.014,.006),li*.5);}
  #endif
  cr*=.80+.26*a.a+.16*er;vec3 cg=soil*gt.c*m3;
  #if WORLD==1
  cg=mix(cg,cScrub*gt.c*m3,scrub*(1.-mixT)*.85);
  #else
  // between the tufts the bare soil shows
  cg=mix(cg*mix(1.,1.12,scrub),cScrub*gt.c*m3,scrub*(1.-mixT)*mix(.30,1.,smoothstep(.14,.46,gt.h*.75+t3.h*.25)));
  #endif
 cg*=.92+.10*er;
  #if WORLD==1
  float gold=smoothstep(.10,.55,big*.7+mid*.5+.22-er*.12)*smoothstep(3270.,3120.,y+60.*mid)*smoothstep(2680.,2760.,y);vec3 wc=mix(cWood,cWood2,gold);
  #else
  vec3 wc=mix(cWood,cWood2,.5+.5*mid);
  #endif
  vec3 wf=wc*t1.c*mix(vec3(1.),m3,.6);cg=mix(cg,mix(mix(cSoil,wc,.35)*.60*t1.c,wf,farw),wood);
  vec3 al=mix(cg,cr,rock);float rg=mix(mix(gt.r,.90,wood),rr,rock),wet=0.;
  #if WORLD==1
  // snow keeps to the couloirs and the lee of the ribs, and slides off what is too steep
  float sa=y+120.*big+42.*mid-er*150.-dot(g0,uSun.xz)*-150.,snow=smoothstep(uLine.y-60.,uLine.y+190.,sa+(.5-q2.h)*190.*rock)*(1.-smoothstep(1.25,1.95,s0*.65+sl*.35+er*.35+(q1.h-.5)*.8*rock));snow=max(snow,smoothstep(uLine.y-420.,uLine.y-60.,sa)*smoothstep(.85,.4,sl)*smoothstep(.40,.62,t3.h+t1.h*.4-.1)*.85);snow*=1.-wood*.6;snow=smoothstep(.34,.66,snow+(t1.h-.5)*.45*(1.-rock)+(q1.h-.5)*.35*rock);
  Mt sn=EVEN;if(snow>.01){if(!FAR(LAP(1517.)))sn=LAY(SNOW,LAP(1517.));Mt s2=EVEN;if(!FAR(LAP(256.)))s2=CROSS(SNOW,LAP(256.));sn.n+=s2.n.yx*.7;}al=mix(al,cSnow*(.90+.10*sn.h),snow);rg=mix(rg,sn.r*.92,snow);
  #elif WORLD==3
  float salt=smoothstep(.45,.75,dep)*smoothstep(1312.,1300.,y)*smoothstep(1284.,1292.,y)*(1.-smoothstep(.1,.25,s0));if(salt>0.){vec2 c=p/9.;vec2 ci=floor(c),cf=c-ci;float f1=9.,f2=9.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 e=vec2(float(i),float(j)),h=e+hash2(ivec2(ci+e))-cf;float q=dot(h,h);if(q<f1){f2=f1;f1=q;}else if(q<f2)f2=q;}float cr2=smoothstep(.10,.0,sqrt(f2)-sqrt(f1))*(1.-smoothstep(200.,900.,d));al=mix(al,vec3(.80,.76,.72)*(1.-.12*cr2)*(.95+.08*mid),salt*.92);rock*=1.-salt;rg=mix(rg,.50,salt);calmS=1.-.88*salt;}
  #endif
  #if WORLD==0||WORLD==3
  wet=smoothstep(uLine.z+7.+3.*mid,uLine.z+.6,y);
  #endif
  #if WORLD==3||WORLD==0
  if(s0>1.2&&ys<SEEP1){float s=smoothstep(.34,.60,vnoise(vec2(wa/32.,floor(ys/90.)*3.1))+.25*vnoise(vec2(wa/3.2,ys/70.)))*smoothstep(1.2,1.9,s0)*smoothstep(SEEP1,SEEP0,ys);wet=max(wet,s*.55);}
  #endif
  al*=mix(1.,.50,wet);rg=mix(rg,.17,wet);
  // ---- relief too small to be cut
  vec2 r2=gt.n*mix(1.45,1.5,wood*farw)*(wood>.5?1.:nr)+t3.n*.75;
  #if WORLD==1
  r2=mix(r2,sn.n*1.25*nr+t3.n*.2,snow);mic*=1.-snow*.8;rw*=1.-snow*.75;rt*=1.-snow*.75;
  #endif
  vec3 nb=n;n+=rock*vec3(rw.x*w.y,-(rw.y+ledge*.8*(1.-up))*.85,rw.x*w.x);n.xz+=rock*rt+(1.-rock)*r2*calmS;n=normalize(n);if(dot(n,v)<.0)n=normalize(n-v*dot(n,v)*1.05);
  float ao=mix(.62,1.,clamp(a.a+.25,0.,1.))*(1.-.34*smoothstep(.1,-1.,er))*mix(mix(1.,gt.o,.80)*(.88+.26*gt.h)*mix(1.,t3.o,.45),mix(1.,q1.o,.85)*mix(1.,q2.o,.62)*(.84+.36*qh),rock);
  float sky=m.r,sh=a.b;
  for(int i=0;i<2;i++){vec4 J=uJet[i];vec3 e=vRel-J.xyz;
    if(J.w>0.&&dot(e,uSun)<0.){vec3 q=e-uSun*dot(e,uSun);float R=uJetA[i].w;if(dot(q,q)<R*R*4.){vec3 f=uJetA[i].xyz;f=f-uSun*dot(f,uSun);float fl=max(length(f),.2);f/=fl;float x=dot(q,f),z=length(q-f*x);float bl=.10+min(1.,-dot(e,uSun)/900.);float k=1.-smoothstep(1.-bl*.5,1.+bl,length(vec2(x/(R*fl),z/(R*.24)))),k2=1.-smoothstep(1.-bl*.5,1.+bl,length(vec2((x+R*.25)/(R*.34*fl),z/(R*.70))));sh*=1.-max(k,k2)*J.w*.85/(1.+bl*1.5);}}}
  float cs=cloudSun(uCam+vRel,clamp(log2(px/40.),0.,5.));
  // ---- light, by the book: a rough body under a clear skin
  float nl=max(dot(n,uSun),0.),nv=max(dot(n,v),.06),lv=dot(uSun,v);float open=sh*cs;sh*=smoothstep(-.22,.14,dot(nb,uSun)+.05)*(1.-clamp(mic*2.4,0.,.52)*(1.-rock));
  vec3 dx=dFdx(n),dy=dFdy(n);float al2=rg*rg;al2=sqrt(min(1.,al2*al2+min(1.6*(dot(dx,dx)+dot(dy,dy)),.25)));
  float on=max(0.,1.+.42*(lv-nl*nv)/max(nl,nv)*.6-.10);vec3 S=uSunC*(sh*cs);
  vec3 H=normalize(uSun+v);float nh=max(dot(n,H),0.),vh=max(dot(v,H),0.),D=al2*al2/(PI*pow(nh*nh*(al2*al2-1.)+1.,2.)),V=.5/(mix(2.*nl*nv,nl+nv,al2)+1e-3),fr=pow(1.-vh,5.),F=.04+max(.96-rg*.92,0.)*fr;vec3 spec=S*min(D*V*F*nl,24.);
  vec3 amb=sky9(n)*(.34+.66*sky)*ao,R=reflect(-v,n);vec4 kb=rg*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float a4=min(kb.x*kb.x,exp2(-9.28*nv))*kb.x+kb.y,eb=.04*(-1.04*a4+kb.z)+(1.04*a4+kb.w);
  vec3 er1=sky9(n);if(rg<.62)er1=mix(around(R,sqrt(rg)*5.2),er1,smoothstep(.12,.62,rg));vec3 ref=er1*eb*(.25+.75*sky)*ao;
  // light that has already been on another wall
  vec3 n0=normalize(vec3(-g0.x,1.,-g0.y));vec3 bo=cBounce*uSunC*(uSun.y*(1.35*(1.-sky)+.22*(1.-n.y))*(.45+.55*sh)*(.35+.65*cs)+.30*open*max(dot(n0,uSun),0.)*(1.-.5*nl))*ao;
  #if WORLD==1
  {amb*=mix(1.,1.14,snow);float gl=hash2(ivec2(floor(p*3.1))).x;spec+=S*snow*step(.9965,gl)*smoothstep(.55,.98,nh)*(1.-smoothstep(60.,420.,d))*9.;}
  #endif
  vec3 c=al*(S*(nl*on)/PI+amb+bo*.55)+spec+ref;
  if(lampN>0)c+=(al+.04*(1.-rg))*lamps(vRel,n,.12)*ao;
  o=vec4(fogged(c,vRel,d),code(d));}`;

// the same ground for the mirror in the water: every colour of the real thing, none of its grain
const LITE = /* glsl */`precision highp float;precision highp int;precision highp sampler2D;
layout(location=0) out highp vec4 o;in vec3 vRel;in vec3 vTx;uniform sampler2D tN,tM,tSt;uniform vec2 uSt;uniform float uPix,uClip;uniform vec3 cSoil,cSand,cScrub,cWood,cWood2,cSnow,cBounce;uniform vec4 uLine;
${AIR_GLSL}${NOISE_GLSL}${RAND_GLSL}${CARVE}
void main(){float y=uCam.y+vRel.y,d=length(vRel);if(y<uClip-d*.003)discard;vec2 uv=(vTx.xy+.5)/2048.,p=vTx.xy*20.;vec4 a=texture(tN,uv);vec3 m=texture(tM,uv).rgb;
  vec3 n;n.xz=a.rg*2.-1.;n.y=sqrt(max(.02,1.-dot(n.xz,n.xz)));vec2 g=-n.xz/n.y,g0=g;float s0=length(g),big=vnoise(p/320.),mid=vnoise(p/80.),px=d*uPix/sqrt(max(dot(n,-vRel/d),.12)),er,busy,dh=carve(p,g,mid,1.,px,RUNS,er,busy),sl=length(g);n=normalize(vec3(-g.x,1.,-g.y));
  float ys=y+dh;vec2 su=vec2((ys+6.*big+2.2*mid-uSt.x)*uSt.y,.5+big*.22+mid*.05);vec4 st=texture(tSt,su,.6);float veg=m.g,dep=m.b,rock=smoothstep(.62,.98,s0*.62+sl*.38+er*.20+mid*.08+big*.05);
  #if WORLD==1
  rock=smoothstep(1.02,1.50,s0*.70+sl*.30+er*.34+mid*.14)*.94;rock=max(rock,smoothstep(3380.,3760.,y+er*70.)*smoothstep(.30,.62,s0*.6+sl*.4+er*.30));
  #elif WORLD==3
  rock=max(rock,(1.-dep)*.86*smoothstep(1290.,1320.,y)+(1.-smoothstep(1285.,1300.,y)));
  #endif
  float talus=smoothstep(.26,.52,s0*.6+sl*.4-er*.05)*(1.-rock),wood=smoothstep(.40,.56,veg+mid*.13+er*FORESTR)*(1.-smoothstep(.35,.75,rock)),scrub=smoothstep(.04,.40,veg)*(1.-wood)*(1.-rock);
  vec3 cr=st.rgb*.72*(.92+.16*er);
  #if WORLD!=1
  {float s=vnoise(vec2((abs(g0.x)>abs(g0.y)?p.y:p.x)/20.,ys/240.+7.))*.8+big*.35;cr*=mix(vec3(1.),vec3(.46,.42,.44),smoothstep(.02,.62,s)*smoothstep(1.05,1.7,s0)*step(.45,st.a)*VARN);}
  #endif
  vec3 cg=mix(cSoil,st.rgb,.34+.44*talus);cg=mix(cg,cSand,dep*(1.-talus)*.6);cg=mix(cg,cScrub*.95,scrub*.85);
  #if WORLD==1
  float gold=smoothstep(.10,.55,big*.7+mid*.5+.22-er*.12)*smoothstep(3270.,3120.,y+60.*mid)*smoothstep(2680.,2760.,y);vec3 wc=mix(cWood,cWood2,gold);
  #else
  vec3 wc=mix(cWood,cWood2,.5+.5*mid);
  #endif
  cg=mix(cg,wc*.95,wood*.9);vec3 al=mix(cg,cr,rock);
  #if WORLD==1
  float sa=y+120.*big+42.*mid-er*150.+dot(g0,uSun.xz)*150.,snow=smoothstep(uLine.y-60.,uLine.y+190.,sa)*(1.-smoothstep(1.25,1.95,s0*.65+sl*.35+er*.35));snow=max(snow,smoothstep(uLine.y-420.,uLine.y-60.,sa)*smoothstep(.85,.4,sl)*.6)*(1.-wood*.6);al=mix(al,cSnow*.92,smoothstep(.34,.66,snow));
  #elif WORLD==3
  al=mix(al,vec3(.76,.72,.68),smoothstep(.45,.75,dep)*smoothstep(1312.,1300.,y)*smoothstep(1284.,1292.,y)*(1.-smoothstep(.1,.25,s0)));
  #endif
  #if WORLD==0||WORLD==3
  al*=mix(1.,.5,smoothstep(uLine.z+7.+3.*mid,uLine.z+.6,y));
  #endif
  float ao=mix(.62,1.,clamp(a.a+.25,0.,1.))*(1.-.34*smoothstep(.1,-1.,er))*.9,cs=cloudSun(uCam+vRel,2.),nl=max(dot(n,uSun),0.);vec3 S=uSunC*a.b*cs,n0=normalize(vec3(-g0.x,1.,-g0.y));
  vec3 c=al*(S*nl/PI*.95+sky9(n)*(.34+.66*m.r)*ao+cBounce*uSunC*(uSun.y*(1.35*(1.-m.r)+.22*(1.-n.y))*(.45+.55*a.b)*(.35+.65*cs)+.30*a.b*cs*max(dot(n0,uSun),0.)*(1.-.5*nl))*ao*.55)+sky9(n)*.03;
  // only the air between the ground and the water: what lies between the water and you is added there
  float k=clamp(1.-(uClip-uCam.y)/max(vRel.y,1e-3),0.,1.),D=d*k,q=vRel.y*k/uFog.y;float q2=vRel.y*k/uMist.y;vec3 e=exp(-D*(uFog.x*exp(-(uClip-uFog.z)/uFog.y)*(q<1e-3?1.:(1.-exp(-q))/q)+uMist.x*exp(-max(uClip-uMist.z,0.)/uMist.y)*(q2<1e-3?1.:(1.-exp(-q2))/q2))*uFogT);o=vec4(c*e+inAir(vRel*k,D)*(1.-e),code(d));}`;
