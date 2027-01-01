// Clouds with a real inside. They were grown beforehand by a small weather model: warm, moist air that rises, turns to cloud and boils up as it does. A handful of them stand in a box of cells,
// together with how far every cell is from the cloud and how much sun and sky finds its way in. A map says which of them hangs where.
// Every line of sight strides over that map from cloud to cloud, feels its way to the surface, and takes a few steps inside. Close by, noise tears the edge finer than the cells can.
import * as T from '../lib/three.module.min.js';
import { AIR, AIR_GLSL, LAMP } from './air.js';
import { getImage, pixels, breathe, clamp, sat, smooth } from './util.js';
const lin = h => { const c = new T.Color(h); return new T.Vector3(c.r, c.g, c.b); };
// ---- the small box of noise, 64 cells a side, that repeats every way. The very same numbers were used when the light was worked out
const imul = Math.imul, hsh = x => { x ^= x >>> 16; x = imul(x, 0x7feb352d); x ^= x >>> 15; x = imul(x, 0x846ca68b); return (x ^ (x >>> 16)) >>> 0; }, h4 = (i, j, k, s) => hsh(imul(i, 73856093) ^ hsh(imul(j, 19349663) ^ hsh((imul(k, 83492791) + s) | 0))), u01 = h => (h & 0xffffff) / 16777216, wr = (a, n) => ((a % n) + n) % n, B = 64;
function worley(c, seed) {
  const s = B / c, d = new Float32Array(B * B * B).fill(1), R = Math.ceil(s); for (let k = 0; k < c; k++) for (let j = 0; j < c; j++) for (let i = 0; i < c; i++) {
    const h = h4(i, j, k, seed), px = (i + u01(h)) * s, py = (j + u01(hsh(h + 5 | 0))) * s, pz = (k + u01(hsh(h + 11 | 0))) * s, x0 = Math.floor(px), y0 = Math.floor(py), z0 = Math.floor(pz);
    for (let z = z0 - R; z <= z0 + R; z++) { const dz = (z + .5 - pz) / s, zz = (z & 63) << 12; for (let y = y0 - R; y <= y0 + R; y++) { const dy = (y + .5 - py) / s, q = dz * dz + dy * dy; if (q >= 1) continue; const o = zz | ((y & 63) << 6); for (let x = x0 - R; x <= x0 + R; x++) { const dx = (x + .5 - px) / s, e = q + dx * dx, p = o | (x & 63); if (e < d[p]) d[p] = e; } } }
  } for (let i = 0; i < d.length; i++) d[i] = 1 - Math.sqrt(d[i]); return d;
}
function perlin(c, seed) {
  const G = new Float32Array(c * c * c * 3), d = new Float32Array(B * B * B), I = new Int32Array(B), J = new Int32Array(B), F = new Float32Array(B), W = new Float32Array(B); for (let k = 0, p = 0; k < c; k++) for (let j = 0; j < c; j++) for (let i = 0; i < c; i++, p += 3) { const h = h4(i, j, k, seed), u = u01(h) * 2 - 1, a = u01(hsh(h + 9 | 0)) * 2 * 3.14159265, r = Math.sqrt(1 - u * u); G[p] = r * Math.cos(a); G[p + 1] = r * Math.sin(a); G[p + 2] = u; }
  for (let i = 0; i < B; i++) { const x = (i + .5) / B * c, t = x - Math.floor(x); I[i] = Math.floor(x); J[i] = (I[i] + 1) % c; F[i] = t; W[i] = t * t * t * (t * (t * 6 - 15) + 10); }
  for (let z = 0, o = 0; z < B; z++) for (let y = 0; y < B; y++) for (let x = 0; x < B; x++, o++) { const fx = F[x], fy = F[y], fz = F[z], a = W[x], b = W[y], e = W[z], g = (i, j, k, X, Y, Z) => { const p = ((k * c + j) * c + i) * 3; return X * G[p] + Y * G[p + 1] + Z * G[p + 2]; }, i = I[x], i1 = J[x], j = I[y], j1 = J[y], k = I[z], k1 = J[z]; const A = g(i, j, k, fx, fy, fz), A1 = g(i1, j, k, fx - 1, fy, fz), C = g(i, j1, k, fx, fy - 1, fz), C1 = g(i1, j1, k, fx - 1, fy - 1, fz), D = g(i, j, k1, fx, fy, fz - 1), D1 = g(i1, j, k1, fx - 1, fy, fz - 1), E = g(i, j1, k1, fx, fy - 1, fz - 1), E1 = g(i1, j1, k1, fx - 1, fy - 1, fz - 1), p = A + (A1 - A) * a, q = C + (C1 - C) * a, r = D + (D1 - D) * a, s = E + (E1 - E) * a, u = p + (q - p) * b, v = r + (s - r) * b; d[o] = (u + (v - u) * e) * 1.6; } return d;
}
let box = null;
export async function noiseBox() {
  if (box) return box; const m = B * B * B, sum = async (f, c, s, gain) => { const o = new Float32Array(m); let a = 1, w = 0; for (let k = 0; k < 3; k++) { const t = f(c, s + k); for (let i = 0; i < m; i++) o[i] += a * t[i]; w += a; a *= gain; c *= 2; await breathe(); } for (let i = 0; i < m; i++) o[i] /= w; return o; };
  const p = await sum(perlin, 3, 1, .5), r = await sum(worley, 4, 50, .45), g = await sum(worley, 4, 90, .5), b = await sum(perlin, 5, 7, .55); for (let i = 0; i < m; i++) r[i] += p[i] * .38; const D = new Uint8Array(m * 4);
  [r, g, b].forEach((o, c) => { const H = new Uint32Array(1024); for (let i = 0; i < m; i++) H[clamp(((o[i] + 1) * 512) | 0, 0, 1023)]++; let n = 0, lo = 0, hi = 1023; while (n < m * .02) n += H[lo++]; n = 0; while (n < m * .02) n += H[hi--]; const A = lo / 512 - 1, k = 255 / ((hi + 1) / 512 - 1 - A); for (let i = 0; i < m; i++) D[i * 4 + c] = clamp(Math.round((o[i] - A) * k), 0, 255); }); for (let i = 0; i < m; i++) D[i * 4 + 3] = 255;
  return (box = Object.assign(new T.Data3DTexture(D, B, B, B), { format: T.RGBAFormat, type: T.UnsignedByteType, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, wrapR: T.RepeatWrapping, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, unpackAlignment: 1, needsUpdate: true }));
}
// ---- the map of the sky: 64 by 64 fields, each with the number of the cloud over it (none: 0) and how many fields around are empty for certain. And the list of clouds, four entries each:
// where its corner is and how far its cells can tell a distance; from metres to cells; where it stands in the box, and how wide a cell is; how big it is, and how bright
const LW = 40960, CS = 640, NM = LW / CS;
export const CLOUD = /* glsl */`
uniform highp sampler3D tCD,tCL,tCN;uniform highp sampler2D tCM,tCB;uniform vec4 uSpan,uMood;uniform vec3 uOff;
vec4 B0,B1,B2,B3;vec3 Bo;float Be=-1.;
// on to the next cloud along the line c + d t. v: one over d. true: t now stands at its box, and Be says where the line leaves it
bool seek(vec3 c,vec3 d,vec3 v,inout float t){
  vec3 w=c+d*t;vec2 g=w.xz*${(1 / CS).toFixed(8)},f=floor(g),m=texelFetch(tCM,ivec2(f)&${NM - 1},0).rg*255.;float k=max(m.y,1.);vec2 e=(f+mix(vec2(1.-k),vec2(k),step(0.,d.xz))-g)*${CS}.*v.xz;float n=t+max(min(e.x,e.y),0.)+.3;
  if(m.x>.5){int b=int(m.x-.5);B0=texelFetch(tCB,ivec2(0,b),0);B3=texelFetch(tCB,ivec2(3,b),0);vec3 r=w-B0.xyz;r.xz-=${LW}.*floor((r.xz-B3.xz*.5)*${(1 / LW).toFixed(12)}+.5);vec3 p=-r*v,q=(B3.xyz-r)*v,lo=min(p,q),hi=max(p,q);float a=max(max(lo.x,lo.z),max(lo.y,0.)),z=min(hi.x,min(hi.y,hi.z));
    if(z>a&&t+a<=n){Bo=w-r;t+=a;Be=t+z-a;B1=texelFetch(tCB,ivec2(1,b),0);B2=texelFetch(tCB,ivec2(2,b),0);return true;}}
  t=n;return false;}
vec3 cell(vec3 w){return (w-Bo).xzy*B1.xyz+B2.xyz;}
`;
const TRI = 'out vec2 vU;void main(){vU=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
export class Clouds {
  // asked for early, kept until they are built
  static fetch(w) { const K = Clouds.got || (Clouds.got = new Map()), n = e => getImage(`cloud/${w.id}.${e}.webp`); let p = K.get(w.id); if (!p) { p = Promise.all([n('d'), n('l'), n('s')]); K.set(w.id, p); p.catch(() => K.delete(w.id)); } return p; }
  constructor(w, info, q) { this.w = w; this.I = info; this.q = q; this.off = new T.Vector3(); this.t = 0; }
  // unpack the pictures into boxes of cells, a strip at a time
  async load() {
    const [d, l, s] = await Clouds.fetch(this.w); Clouds.got.delete(this.w.id); const { A, c, lc, T: K, B: L, y, h } = this.I, [ax, az, ay] = A, lx = ax >> 1, lz = az >> 1, ly = ay >> 1, cv = document.createElement('canvas'), G = cv.getContext('2d', { willReadFrequently: true });
    const un = async (img, w, z, n, cols, o, st, parts) => { const W = w * cols * parts; cv.width = W; cv.height = z; let beat = performance.now(); for (let r = 0; r * cols < n; r++) { G.drawImage(img, 0, r * z, W, z, 0, 0, W, z); const p = G.getImageData(0, 0, W, z).data; for (let i = 0; i < cols && r * cols + i < n; i++) for (let g = 0; g < parts; g++) for (let b = 0, e = (r * cols + i) * w * z * st + g; b < z; b++) { let a = (b * W + g * w * cols + i * w) * 4; for (let x = 0; x < w; x++, a += 4, e += st) o[e] = p[a]; } if (performance.now() - beat > 40) { await breathe(); beat = performance.now(); } } return o; };
    const D = (this.D = await un(d, ax, az, ay, c, new Uint8Array(ax * az * ay), 1, 1)), E = (this.E = await un(l, lx, lz, ly, lc, new Uint8Array(lx * lz * ly * 4).fill(255), 4, 3)); cv.width = cv.height = 1; this.S = pixels(s, 256, 256);
    const V = (a, x, z, n, f) => Object.assign(new T.Data3DTexture(a, x, z, n), { format: f, type: T.UnsignedByteType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, unpackAlignment: 1, needsUpdate: true }); this.tD = V(D, ax, az, ay, T.RedFormat); this.tL = V(E, lx, lz, ly, T.RGBAFormat);
    this.tS = Object.assign(new T.Texture(s), { colorSpace: T.NoColorSpace, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: 2, flipY: false, needsUpdate: true }); this.tN = await noiseBox();
    // the list and the map
    const N = L.length, F = new Float32Array(N * 16), M = (this.M = new Uint8Array(NM * NM * 2)); this.bx = L.map(([t, x, z, y0, sh, sv, lum = 1], i) => { const [ox, oz, oy, nx, nz, ny, v, far] = K[t], vh = v * sh, vv = v * sv, b = { x, y: y0, z, X: nx * vh, Y: ny * vv, Z: nz * vh, kx: 1 / vh, ky: 1 / vv, ox, oz, oy }; F.set([x, y0, z, far * Math.min(sh, sv), 1 / (vh * ax), 1 / (vh * az), 1 / (vv * ay), 1 / (9 * vh), ox / ax, oz / az, oy / ay, vh, b.X, b.Y, b.Z, lum], i * 16); for (let j = Math.floor(z / CS); j * CS < z + b.Z; j++) for (let k = Math.floor(x / CS); k * CS < x + b.X; k++) M[(wr(j, NM) * NM + wr(k, NM)) * 2] = i + 1; return b; });
    for (let j = 0; j < NM; j++) for (let i = 0; i < NM; i++) { let k = 1; if (!M[(j * NM + i) * 2]) for (k = 1; k < 24; k++) { let hit = false; for (let a = -k; a <= k && !hit; a++) for (const [p, q] of [[a, -k], [a, k], [-k, a], [k, a]]) if (M[(wr(j + q, NM) * NM + wr(i + p, NM)) * 2]) { hit = true; break; } if (hit) break; } M[(j * NM + i) * 2 + 1] = k; }
    const P = (a, w, z, f, t) => Object.assign(new T.DataTexture(a, w, z, f, t), { minFilter: T.NearestFilter, magFilter: T.NearestFilter, generateMipmaps: false, unpackAlignment: 1, needsUpdate: true }); this.tM = P(M, NM, NM, T.RGFormat, T.UnsignedByteType); this.tB = P(F, 4, N, T.RGBAFormat, T.FloatType);
    this.u = { tCD: { value: this.tD }, tCL: { value: this.tL }, tCN: { value: this.tN }, tCM: { value: this.tM }, tCB: { value: this.tB }, uSpan: { value: new T.Vector4(y, y + h, this.q.cloudFar || 60000, 0) }, uMood: { value: new T.Vector4(...(this.w.mood || [.35, .85, .9, 1])) }, uOff: { value: this.off } }; return this;
  }
  // shade for everything below
  use() { const { y, h, base } = this.I; AIR.tCS.value = this.tS; AIR.uCS.value.set(1 / LW, base ?? y, h, this.w.shade ?? .8); }
  tick(dt) { this.t += dt; const W = this.w.wind || [9, 3], O = this.w.drift || [0, 0]; this.off.set((O[0] - this.t * W[0]) % LW, 0, (O[1] - this.t * W[1]) % LW); AIR.uCO.value.set(this.off.x, this.off.z); }
  // which cloud's box a place is in: its number, and the place in cells of that box
  in(x, y, z) { const { y: y0, h } = this.I; if (!this.D || y < y0 || y > y0 + h) return null; const X = x + this.off.x, Z = z + this.off.z, i = this.M[(wr(Math.floor(Z / CS), NM) * NM + wr(Math.floor(X / CS), NM)) * 2]; if (!i) return null; const b = this.bx[i - 1], a = wr(X - b.x, LW), c = wr(Z - b.z, LW), e = y - b.y; if (a > b.X || c > b.Z || e < 0 || e > b.Y) return null; const o = this.o || (this.o = [0, 0, 0]); o[0] = b.ox + a * b.kx; o[1] = b.oz + c * b.kx; o[2] = b.oy + e * b.ky; return o; }
  look(A, X, Z, Y, u, v, w, st, ch) { u = clamp(u - .5, 0, X - 1.001); v = clamp(v - .5, 0, Z - 1.001); w = clamp(w - .5, 0, Y - 1.001); const i = Math.floor(u), j = Math.floor(v), k = Math.floor(w), f = u - i, g = v - j, e = w - k, P = (k * Z + j) * X + i, G = o => A[(P + o) * st + ch], R = o => (G(o) * (1 - f) + G(o + 1) * f) * (1 - g) + (G(o + X) * (1 - f) + G(o + X + 1) * f) * g; return (R(0) * (1 - e) + R(X * Z) * e) / 255; }
  // how thick the cloud is at a point: 0 in clear air, 1 in the heart of it
  at(x, y, z) { const p = this.in(x, y, z), A = this.I.A; return p ? sat((this.look(this.D, A[0], A[1], A[2], p[0], p[1], p[2], 1, 0) - .5) * 3) : 0; }
  // how much sun comes through to a point
  sun(x, y, z) { const { y: y0, base = y0 } = this.I, S = AIR.uSun.value; if (!this.E) return 1; if (y < base) { const k = (base - y) / S.y, n = 256, u = (x + S.x * k + this.off.x) / LW * n, v = (z + S.z * k + this.off.z) / LW * n, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, G = (a, b) => this.S[(wr(b, n) * n + wr(a, n)) * 4] / 255; return (G(i, j) * (1 - f) + G(i + 1, j) * f) * (1 - g) + (G(i, j + 1) * (1 - f) + G(i + 1, j + 1) * f) * g; } const p = this.in(x, y, z), A = this.I.A; return p ? Math.pow(this.look(this.E, A[0] >> 1, A[1] >> 1, A[2] >> 1, p[0] / 2, p[1] / 2, p[2] / 2, 4, 0), 3) : 1; }
  dispose() { for (const t of [this.tD, this.tL, this.tS, this.tM, this.tB]) t && t.dispose(); this.D = this.E = null; }
}
// ---- the walk through the clouds, in three passes: a small picture of them, a steadier one built up over a few frames, and the laying of it over the land
export class Sky {
  constructor(q, type) {
    this.q = q; this.type = type; this.f = 0; const M = (f, u, x = {}) => new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: TRI, fragmentShader: 'precision highp float;precision highp int;in vec2 vU;' + f, uniforms: u, depthTest: false, depthWrite: false, ...x }), V = () => new T.Vector3();
    const B = (this.B = { uR: { value: V() }, uU: { value: V() }, uF: { value: V() } }), C = (this.C = { tCD: { value: null }, tCL: { value: null }, tCN: { value: null }, tCM: { value: null }, tCB: { value: null }, uSpan: { value: new T.Vector4() }, uMood: { value: new T.Vector4(0, 1, 1, 0) }, uOff: { value: V() } }); this.u = { ...AIR, ...B, ...C, tS: { value: null }, uJ: { value: 0 }, uJit: { value: new T.Vector2() }, uPx: { value: new T.Vector2() }, lampP: LAMP.bp, lampC: LAMP.bc, uBolt: { value: new T.Vector4(0, 0, 0, 0) }, cBo: { value: V() } };
    this.mWalk = M(`layout(location=0) out highp vec4 o;layout(location=1) out highp vec4 z;uniform sampler2D tS;uniform vec3 uR,uU,uF,lampP,lampC,cBo;uniform vec4 uBolt;uniform float uJ;uniform vec2 uJit,uPx;${AIR_GLSL}${CLOUD}
      float hg(float c,float g){return (1.-g*g)/pow(1.+g*g-2.*g*c,1.5);}
      float far1(float a){return a>=1.?1e6:exp2(a*20.)-1.;}
      void main(){vec2 uv=vU+uJit;vec3 d=uF+(uv.x*2.-1.)*uR+(uv.y*2.-1.)*uU;d=normalize(d);d+=(1.-step(1e-5,abs(d)))*2e-5;
        float a0=max(max(textureLod(tS,uv+uPx*vec2(-1.,-.4),0.).a,textureLod(tS,uv+uPx*vec2(.4,-1.),0.).a),max(textureLod(tS,uv+uPx*vec2(1.,.4),0.).a,textureLod(tS,uv+uPx*vec2(-.4,1.),0.).a)),D=far1(a0);
        o=vec4(0.,0.,0.,1.);z=vec4(1.,min(a0,1.),1.,0.);
        float ta=(uSpan.x-uCam.y)/d.y,tb=(uSpan.y-uCam.y)/d.y,t=max(min(ta,tb),0.),t1=min(max(ta,tb),min(D,uSpan.z));if(t>=t1)return;
        vec3 cam=uCam+uOff,v=1./d;float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uJ),mu=dot(d,uSun),ph=mix(hg(mu,.80),hg(mu,-.22),.36);
        vec3 E=uSunC*.0796,up=sky9(vec3(0.,1.,0.)),dn=mix(cBo,vec3(dot(cBo,vec3(.3333))),.45)*(uSunC*uSun.y*.22+up),L=vec3(0.);float T=1.,Z=0.,Zw=0.,z0=0.,ds=0.;
        #ifdef COUNT
        float cnt=0.;
        #endif
        for(int i=0;i<STEPS;i++){
          #ifdef COUNT
          cnt+=1.;
          #endif
          if(t>=Be&&!seek(cam,d,v,t)){if(t>t1)break;ds=0.;continue;}
          vec3 w=cam+d*t,q=cell(w);float c=textureLod(tCD,q,0.).r,vs=B2.w;
          // clear air: as far as the cells say it is to the cloud
          if(c<.5){float s=1.-2.*c;t+=max(s*s*B0.w*.92,max(vs*.36,t*.0032));ds=0.;if(t>t1)break;continue;}
          bool first=ds==0.;float nf=smoothstep(50.,1000.,t);if(first)ds=max(vs*.5,t*.003);
          float rho=c*2.-1.,n=.5,mi=1.,fd=150.*vs;
          // close by the edge is torn finer than the cells can hold
          if(t<fd){float k=smoothstep(fd,fd*.35,t),l=log2(max(t*.09/vs*.12,1.));n=textureLod(tCN,w*B1.w,l).g;if(t<fd*.45){float e=smoothstep(fd*.45,fd*.2,t);n=mix(n,textureLod(tCN,w*B1.w*3.6+.21,l+1.8).g,.36*e);
            // and every small billow throws its own small shadow
            if(T>.2)mi=mix(1.,clamp(1.+(n-textureLod(tCN,w*B1.w+uSun*.10,l).g)*2.6,.35,1.6),e);}rho=clamp((rho-(1.-n)*.66*k*(1.-.72*rho))*(1.+.6*k),0.,1.);}
          if(rho>.004){
            // the cloud between here and the sun, close by; what has come in from far was worked out beforehand
            float r1=T>.25?max(textureLod(tCD,q+(uSun*vs*2.).xzy*B1.xyz,0.).r*2.-1.,0.):.5,r2=max(r1-(1.-n)*.5,0.),lit=exp(-r2*1.7-rho*.25)*mi;vec4 g=textureLod(tCL,q,0.);float S=g.g*g.g*4.,Ts=g.r*g.r;Ts*=Ts;
            float hb=(w.y-Bo.y)/B3.y,low=mix(uMood.y,1.,smoothstep(.02,.30,hb));
            S=S*1.35/(1.+.22*S);vec3 c1=(E*(S*(.40+.80*lit)+ph*Ts*(.12+.62*lit))+(up*g.b*(.66+.6*n)+dn*(1.-g.b)*.55)*(.60+.40*lit))*low*uMood.z*B3.w;
            // from inside, lighter and darker swathes rush by
            c1*=mix(.30+1.4*n,1.,smoothstep(120.,1500.,t));
            {vec3 y=lampP-(w-uOff);float r=dot(y,y);c1+=lampC*.55*exp(-sqrt(r)*.0035)/(1.+r*.00012);}
            if(uBolt.w>0.){vec3 y=uBolt.xyz-(w-uOff);float r=length(y);c1+=vec3(.62,.72,1.)*uBolt.w*exp(-r*.0017)/(1.+r*r*1.2e-6);}
            // thinner close by, so that inside a cloud there is still something to see and steer by
            float x=exp(-rho*uMood.w*.065*ds*mix(.11*clamp(4.6*n*n*n,.04,2.4),1.,nf)),k=T*(1.-x);L+=c1*k;Z+=k*t;Zw+=k;if(z0==0.)z0=t;T*=x;if(T<.02){T=0.;break;}}
          float s=first?ds*(.55+.9*j):ds;t+=s;ds=min(ds*1.45,max(max(vs*2.2,t*.011),(1.-nf)*t*.17));if(t>t1)break;}
        #ifdef COUNT
        o=vec4(vec3(cnt/float(STEPS)),0.);z=vec4(code(3000.),min(a0,1.),code(3000.),1.);return;
        #endif
        if(Zw<=0.)return;Z/=Zw;float fade=smoothstep(uSpan.z,uSpan.z*.72,Z);T=mix(1.,T,fade);L*=fade;float A=1.-T;vec3 rel=d*Z,qx=exp(-airTo(rel,Z)*uFogT);L=L*qx+inAir(rel,Z)*(1.-qx)*A;
        o=vec4(L,T);z=vec4(code(Z),min(a0,1.),code(z0),1.);}`, this.u, { defines: { STEPS: q.cloudSteps || 64, ...(q.cloudCount ? { COUNT: 1 } : {}) } });
    // steadier: this frame looked at one point in four; the rest comes from where it was one picture ago
    this.r = { ...B, tA: { value: null }, tB: { value: null }, tP: { value: null }, tQ: { value: null }, tS: { value: null }, uPrev: { value: new T.Matrix4() }, uMove: { value: V() }, uSize: { value: new T.Vector4() }, uPh: { value: new T.Vector2() }, uOk: { value: 0 } };
    this.mHold = M(`layout(location=0) out highp vec4 o;layout(location=1) out highp vec4 z;uniform sampler2D tA,tB,tP,tQ,tS;uniform vec3 uR,uU,uF,uMove;uniform mat4 uPrev;uniform vec4 uSize;uniform vec2 uPh;uniform float uOk;
      void main(){float a=min(textureLod(tS,vU,0.).a,1.);vec2 p=vU*uSize.xy-.5-uPh,uc=(p+.5)/uSize.xy,px=1./uSize.xy;vec4 C=textureLod(tA,uc,0.),Zc=textureLod(tB,uc,0.),lo,hi;
        if(abs(Zc.y-a)>.0025){vec2 b=floor(p),f=p-b;ivec2 i=ivec2(b),m=ivec2(uSize.xy)-1;C=Zc=vec4(0.);float W=0.;lo=vec4(1e9);hi=-lo;for(int y=0;y<2;y++)for(int x=0;x<2;x++){ivec2 q=clamp(i+ivec2(x,y),ivec2(0),m);vec4 g=texelFetch(tA,q,0),k=texelFetch(tB,q,0);float w=(x==0?1.-f.x:f.x)*(y==0?1.-f.y:f.y)+.002;w/=.004+abs(k.y-a);C+=g*w;Zc+=k*w;W+=w;lo=min(lo,g);hi=max(hi,g);}C/=W;Zc/=W;}
        else{vec4 g=textureLod(tA,uc+px*vec2(.9,.35),0.),h=textureLod(tA,uc+px*vec2(-.35,.9),0.),k=textureLod(tA,uc+px*vec2(-.9,-.35),0.),l=textureLod(tA,uc+px*vec2(.35,-.9),0.);lo=min(C,min(min(g,h),min(k,l)));hi=max(C,max(max(g,h),max(k,l)));}
        o=C;z=Zc;if(uOk<.5)return;float mine=max(abs(p.x-floor(p.x+.5)),abs(p.y-floor(p.y+.5)))<.26?1.:0.;
        vec3 d=normalize(uF+(vU.x*2.-1.)*uR+(vU.y*2.-1.)*uU);float D=min(exp2(Zc.x*20.)-1.,9e4);vec4 q=uPrev*vec4(d*D+uMove,1.);vec2 u=q.xy/q.w*.5+.5;if(q.w<=0.||u.x<0.||u.y<0.||u.x>1.||u.y>1.)return;
        vec4 H=textureLod(tP,u,0.),h=textureLod(tQ,u,0.),r=(hi-lo)*.45+.004;H=clamp(H,lo-r,hi+r);float ok=1.-smoothstep(.006,.03,abs(h.y-a)),k=mix(mix(.09,.44,mine),1.,1.-ok);o=mix(H,C,k);z=vec4(mix(h.xy,Zc.xy,k),mix(h.zw,Zc.zw,k));z.y=a;}`, this.r);
    // laid over the picture, each point taking the clouds that stand before its own ground
    this.m = { ...B, tS: { value: null }, tA: { value: null }, tB: { value: null }, uSize: { value: new T.Vector4() }, uNF: { value: new T.Vector2() }, uUp: { value: V() } };
    this.mLay = M(`layout(location=0) out highp vec4 o;uniform sampler2D tS,tA,tB;uniform vec3 uR,uU,uF;uniform vec4 uSize;uniform vec2 uNF;
      float away(float a){return a>=1.&&a<=1.0001?1e6:exp2(fract(min(a,2.9999))*20.)-1.;}
      void main(){ivec2 c=ivec2(gl_FragCoord.xy);vec4 s=texelFetch(tS,c,0);float a=s.a,A=a,B=a,share=1.;
        #if SOFT
        // on an edge a point is part one thing, part another: how much of each
        {float n0=texelFetch(tS,c+ivec2(1,0),0).a,n1=texelFetch(tS,c-ivec2(1,0),0).a,n2=texelFetch(tS,c+ivec2(0,1),0).a,n3=texelFetch(tS,c-ivec2(0,1),0).a,lo=min(a,min(min(n0,n1),min(n2,n3))),hi=max(a,max(max(n0,n1),max(n2,n3)));if(hi-lo>.004){float m=(a-lo)/(hi-lo);A=m>.5?hi:lo;B=m>.5?lo:hi;share=max(m,1.-m);}}
        #endif
        float D=away(A);vec3 d=uF+(vU.x*2.-1.)*uR+(vU.y*2.-1.)*uU;float zz=min(D/length(d),uNF.y*.999);gl_FragDepth=clamp((uNF.y*(zz-uNF.x))/(zz*(uNF.y-uNF.x)),0.,1.);
        #ifdef CLOUDS
        float DB=away(B),far=D>DB?A:B,g=far>1.0001?1.:far;vec4 C=textureLod(tA,vU,0.),K=textureLod(tB,vU,0.);
        if(far<=1.0001&&abs(K.y-g)>.003){vec2 p=vU*uSize.xy-.5,b=floor(p),f=p-b;ivec2 i=ivec2(b),mx=ivec2(uSize.xy)-1;C=K=vec4(0.);float W=0.;for(int y=0;y<2;y++)for(int x=0;x<2;x++){ivec2 q=clamp(i+ivec2(x,y),ivec2(0),mx);vec4 k=texelFetch(tB,q,0);float w=((x==0?1.-f.x:f.x)*(y==0?1.-f.y:f.y)+.001)/(.003+abs(k.y-g));C+=texelFetch(tA,q,0)*w;K+=k*w;W+=w;}C/=W;K/=W;}
        if(C.a<.998){float zc=exp2(K.x*20.)-1.,k=mix(smoothstep(zc*.5,zc*1.02,DB),smoothstep(zc*.5,zc*1.02,D),share);
          // your own jet never drowns in it, it only pales
          if(A>=2.&&A<3.)k=.34*smoothstep(6.,13.,D)*smoothstep(420.,60.,exp2(K.z*20.)-1.);s.rgb=s.rgb*mix(1.,C.a,k)+C.rgb*k;}
        #endif
        o=vec4(s.rgb,A);}`, this.m, { depthTest: true, depthWrite: true, depthFunc: T.AlwaysDepth, defines: { CLOUDS: 1, SOFT: q.msaa ? 1 : 0 } });
  }
  rt(w, h) { const t = new T.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), { count: 2, type: this.type, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, generateMipmaps: false, colorSpace: T.NoColorSpace }); return t; }
  size(W, H) { this.free(); const k = this.q.cloudRes || 4; this.a = this.rt(Math.ceil(W / k), Math.ceil(H / k)); this.h = [this.rt(Math.ceil(W / k * 2), Math.ceil(H / k * 2)), this.rt(Math.ceil(W / k * 2), Math.ceil(H / k * 2))]; this.ok = false; this.W = W; this.H = H; }
  free() { this.a && this.a.dispose(); if (this.h) for (const t of this.h) t.dispose(); }
  set(c) { this.c = c; if (c) for (const k in this.C) this.C[k].value = c.u[k].value; this.ok = false; }
  // pass: how gfx draws one full picture. o: camera axes and where everything was
  draw(gfx, scene, to, cam, o) {
    const c = this.c, B = this.B; B.uR.value.copy(o.R); B.uU.value.copy(o.U); B.uF.value.copy(o.F); const L = this.m; L.tS.value = scene.texture; L.uNF.value.set(cam.near, cam.far); const on = !!c; if (this.mLay.defines.CLOUDS !== (on ? 1 : undefined)) { if (on) this.mLay.defines.CLOUDS = 1; else delete this.mLay.defines.CLOUDS; this.mLay.needsUpdate = true; }
    if (on) {
      this.f = (this.f + 1) % 16; const a = this.a, P = [[-.25, -.25], [.25, .25], [.25, -.25], [-.25, .25]][this.f & 3], u = this.u; u.tS.value = scene.texture; u.uJ.value = o.J; u.uJit.value.set(P[0] / a.width, P[1] / a.height); u.uPx.value.set(1 / this.W, 1 / this.H); gfx.pass(this.mWalk, a);
      const h = this.h, r = this.r, n = h[0], old = h[1]; r.tA.value = a.textures[0]; r.tB.value = a.textures[1]; r.tP.value = old.textures[0]; r.tQ.value = old.textures[1]; r.tS.value = scene.texture; r.uPrev.value.copy(o.prev); r.uMove.value.copy(o.move); r.uSize.value.set(a.width, a.height, 0, 0); r.uPh.value.set(P[0], P[1]); r.uOk.value = this.ok && o.ok ? 1 : 0; gfx.pass(this.mHold, n); h.reverse(); this.ok = true; this.now = n; L.tA.value = n.textures[0]; L.tB.value = n.textures[1]; L.uSize.value.set(n.width, n.height, 0, 0);
    } gfx.pass(this.mLay, to);
  }
}
