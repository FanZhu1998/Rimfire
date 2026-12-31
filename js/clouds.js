// Clouds with a real inside. Each battlefield's clouds were grown beforehand on a grid of cells, together with how far every cell is from a cloud and how much sun and sky finds its way into it.
// Here every line of sight walks through that grid: in great strides where the air is clear, in small steps inside a cloud, where noise tears its edge into billows.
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
// how thick, from how deep inside (pr) and the two noises. The cloud grower has the same lines
export const CLOUD = /* glsl */`
uniform highp sampler3D tCD,tCL,tCN;uniform vec4 uBox,uMood;uniform vec3 uOff;
float gap(float c){float q=1.-4.*c;return c>.25?(.5-c)*720.:180.+q*q*3820.;}
vec3 cell(vec3 w){return vec3((w.x+uOff.x)*uBox.x,(w.z+uOff.z)*uBox.x,(w.y-uBox.y)/uBox.z);}
`;
const TRI = 'out vec2 vU;void main(){vU=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
export class Clouds {
  // asked for early, kept until they are built
  static fetch(w) { const K = Clouds.got || (Clouds.got = new Map()), n = e => getImage(`cloud/${w.id}.${e}.webp`); let p = K.get(w.id); if (!p) { p = Promise.all([n('d'), n('l'), n('s')]); K.set(w.id, p); p.catch(() => K.delete(w.id)); } return p; }
  constructor(w, info, q) { this.w = w; this.I = info; this.q = q; this.off = new T.Vector3(); this.t = 0; }
  // unpack the pictures into boxes of cells
  async load() {
    const [d, l, s] = await Clouds.fetch(this.w); Clouds.got.delete(this.w.id);
    const { n, m, c, lc, L, y, h } = this.I, un = (img, k, cols, M, o, st, G) => { const p = pixels(img), N = img.naturalWidth; for (let g = 0; g < G; g++) for (let i = 0; i < M; i++) { const X = (g * cols + i % cols) * k, Y = Math.floor(i / cols) * k; for (let b = 0, e = i * k * k * st + g; b < k; b++) { let a = ((Y + b) * N + X) * 4; for (let x = 0; x < k; x++, a += 4, e += st) o[e] = p[a]; } } return o; };
    const k = n >> 1, j = m >> 1, D = (this.D = un(d, n, c, m, new Uint8Array(n * n * m), 1, 1)); await breathe(); const E = (this.E = un(l, k, lc, j, new Uint8Array(k * k * j * 4).fill(255), 4, 3)); await breathe();
    const V = (a, s, z, f) => Object.assign(new T.Data3DTexture(a, s, s, z), { format: f, type: T.UnsignedByteType, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, wrapR: T.ClampToEdgeWrapping, minFilter: T.LinearFilter, magFilter: T.LinearFilter, unpackAlignment: 1, needsUpdate: true });
    this.tD = V(D, n, m, T.RedFormat); this.tL = V(E, k, j, T.RGBAFormat); this.tS = Object.assign(new T.Texture(s), { colorSpace: T.NoColorSpace, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: 2, flipY: false, needsUpdate: true }); this.tN = await noiseBox();
    this.u = { tCD: { value: this.tD }, tCL: { value: this.tL }, tCN: { value: this.tN }, uBox: { value: new T.Vector4(1 / L, y, h, this.q.cloudFar || 60000) }, uMood: { value: new T.Vector4(...(this.w.mood || [.35, .85, .9, 0])) }, uOff: { value: this.off } }; return this;
  }
  // shade for everything below
  use() { const { L, y, h } = this.I, S = AIR.uSun.value; AIR.tCS.value = this.tS; AIR.uCS.value.set(1 / L, y, h, this.w.shade ?? .8); }
  tick(dt) { this.t += dt; const W = this.w.wind || [9, 3], L = this.I.L; const O = this.w.drift || [0, 0]; this.off.set((O[0] - this.t * W[0]) % L, 0, (O[1] - this.t * W[1]) % L); AIR.uCO.value.set(this.off.x, this.off.z); }
  look(A, s, m, x, y, z, st, ch) { const { L, y: y0, h } = this.I, u = ((x + this.off.x) / L) * s - .5, v = ((z + this.off.z) / L) * s - .5, w = clamp((y - y0) / h * m - .5, 0, m - 1.001), i = Math.floor(u), j = Math.floor(v), k = Math.floor(w), f = u - i, g = v - j, e = w - k, a = wr(i, s), b = wr(i + 1, s), c = wr(j, s) * s, d = wr(j + 1, s) * s, P = k * s * s, Q = P + s * s, G = (o, p) => A[(o + p) * st + ch], R = o => (G(o, a + c) * (1 - f) + G(o, b + c) * f) * (1 - g) + (G(o, a + d) * (1 - f) + G(o, b + d) * f) * g; return (R(P) * (1 - e) + R(Q) * e) / 255; }
  // how thick the cloud is at a point: 0 in clear air, 1 in the heart of it
  at(x, y, z) { const { y: y0, h, n, m } = this.I; if (!this.D || y < y0 || y > y0 + h) return 0; return sat(((this.look(this.D, n, m, x, y, z, 1, 0) - .5) * 2 - .22) * 2.4); }
  // how much sun comes through to a point
  sun(x, y, z) { const { y: y0, h, n, m } = this.I, S = AIR.uSun.value; if (!this.E || y > y0 + h) return 1; if (y < y0) { const k = (y0 - y) / S.y; x += S.x * k; z += S.z * k; y = y0; } const t = this.look(this.E, n >> 1, m >> 1, x, y, z, 4, 0); return Math.pow(t, 3); }
  dispose() { for (const t of [this.tD, this.tL, this.tS]) t && t.dispose(); this.D = this.E = null; }
}
// ---- the walk through the clouds, in three passes: a small picture of them, a steadier one built up over a few frames, and the laying of it over the land
export class Sky {
  constructor(q, type) {
    this.q = q; this.type = type; this.f = 0; const M = (f, u, x = {}) => new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: TRI, fragmentShader: 'precision highp float;precision highp int;in vec2 vU;' + f, uniforms: u, depthTest: false, depthWrite: false, ...x }), V = () => new T.Vector3();
    const B = (this.B = { uR: { value: V() }, uU: { value: V() }, uF: { value: V() } }), C = (this.C = { tCD: { value: null }, tCL: { value: null }, tCN: { value: null }, uBox: { value: new T.Vector4() }, uMood: { value: new T.Vector4(0, 1, 1, 0) }, uOff: { value: V() } }); this.u = { ...AIR, ...B, ...C, tS: { value: null }, uJ: { value: 0 }, uJit: { value: new T.Vector2() }, uPx: { value: new T.Vector2() }, lampP: LAMP.bp, lampC: LAMP.bc, uBolt: { value: new T.Vector4(0, 0, 0, 0) }, cBo: { value: V() } };
    this.mWalk = M(`layout(location=0) out highp vec4 o;layout(location=1) out highp vec4 z;uniform sampler2D tS;uniform vec3 uR,uU,uF,lampP,lampC,cBo;uniform vec4 uBolt;uniform float uJ;uniform vec2 uJit,uPx;${AIR_GLSL}${CLOUD}
      float hg(float c,float g){return (1.-g*g)/(12.566*pow(1.+g*g-2.*g*c,1.5));}
      float far1(float a){return a>=1.?1e6:exp2(a*20.)-1.;}
      void main(){vec2 uv=vU+uJit;vec3 d=uF+(uv.x*2.-1.)*uR+(uv.y*2.-1.)*uU;d=normalize(d);if(abs(d.y)<1e-5)d.y=1e-5;
        float a0=max(max(textureLod(tS,uv+uPx*vec2(-1.,-.4),0.).a,textureLod(tS,uv+uPx*vec2(.4,-1.),0.).a),max(textureLod(tS,uv+uPx*vec2(1.,.4),0.).a,textureLod(tS,uv+uPx*vec2(-.4,1.),0.).a)),D=far1(a0);
        o=vec4(0.,0.,0.,1.);z=vec4(1.,min(a0,1.),1.,0.);
        float ta=(uBox.y-uCam.y)/d.y,tb=(uBox.y+uBox.z-uCam.y)/d.y,t=max(min(ta,tb),0.),t1=min(max(ta,tb),min(D,uBox.w));if(t>=t1)return;
        float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uJ),mu=dot(d,uSun);float ph=mix(hg(mu,.78),hg(mu,-.25),.30)*12.566;
        vec3 E=uSunC*.0796,up=sky9(vec3(0.,1.,0.)),dn=mix(cBo,vec3(dot(cBo,vec3(.3333))),.45)*(uSunC*uSun.y*.22+up);float T=1.,Z=0.,Zw=0.,z0=0.;vec3 L=vec3(0.);bool was=false;
        for(int i=0;i<STEPS;i++){vec3 w=uCam+d*t,q=cell(w);float c=textureLod(tCD,q,0.).r,s=gap(c),ds=max(14.,t*.0125);
          if(s>0.){t+=max(s*.80,ds*.8);was=false;if(t>t1)break;continue;}
          if(!was){was=true;t+=ds*(j-.6);w=uCam+d*t;q=cell(w);c=textureLod(tCD,q,0.).r;}
          float pr=max((c-.5)*2.,0.),l1=log2(ds*.05),n1=textureLod(tCN,w/1280.,l1).r,sh=smoothstep(.02,.30,pr),e=(pr*1.45-(1.-n1)*.78)*sh;
          if(e>0.){float l2=log2(ds*.17);vec3 N2=textureLod(tCN,w/341.333,l2).rgb;float n2=mix(mix(N2.g,1.-N2.b,uMood.x*smoothstep(.55,.1,q.z)),.5,smoothstep(2.6,4.6,l2)),n3=.5;if(t<2600.)n3=mix(textureLod(tCN,w/93.0909+n2*.05,log2(ds*.60)).g,.5,smoothstep(1300.,2600.,t));float hard=mix(6.5,2.6,smoothstep(1500.,14000.,t));e=clamp((clamp(e,0.,1.)-(1.-n2)*.34-(1.-n3)*.10)*hard,0.,1.);
            if(e>0.){
              // what stands between here and the sun, close by
              vec3 v=w+uSun*62.;float m1=textureLod(tCN,v/1280.,l1+.6).r,m2=textureLod(tCN,(w+uSun*24.)/341.333,l2+.5).g,k=clamp(((pr*1.45-(1.-m1)*.78)*sh-(1.-m2)*.34-.05)*hard*.6,0.,1.);vec4 g=textureLod(tCL,q,0.);float S=g.g*g.g*4.,Ts=g.r*g.r;Ts*=Ts;
              float lit=exp(-k*1.05);float low=mix(uMood.y,1.,smoothstep(.0,.16,q.z));vec3 c1=(E*(S*(.26+1.10*lit)+ph*Ts*lit*.75)+(up*g.b*(.45+.55*n1+.3*n2)+dn*(1.-g.b)*.5))*low*uMood.z;
              {vec3 y=lampP-w;float r=dot(y,y);c1+=lampC*.55*exp(-sqrt(r)*.0035)/(1.+r*.00012);}
              if(uBolt.w>0.){vec3 y=uBolt.xyz-w;float r=length(y);c1+=vec3(.62,.72,1.)*uBolt.w*exp(-r*.0017)/(1.+r*r*1.2e-6);}
              // thinner close by, so that inside a cloud there is still something to see and steer by
              float nf=smoothstep(40.,700.,t),x=exp(-e*.040*mix(.10*clamp(.10+1.9*n2*n2+1.1*(n3-.45),.05,2.2),1.,nf)*ds),k1=T*(1.-x);c1*=mix(.52+.80*n2+.28*(n3-.5),1.,nf);L+=c1*k1;Z+=k1*t;Zw+=k1;if(z0==0.)z0=t;T*=x;if(T<.012){T=0.;break;}}
            t+=ds;}else t+=ds*clamp(1.-e*5.,1.,3.2);
          if(t>t1)break;}
        if(Zw<=0.)return;Z/=Zw;float fade=smoothstep(uBox.w,uBox.w*.72,Z);T=mix(1.,T,fade);L*=fade;float A=1.-T;vec3 rel=d*Z,qx=exp(-airTo(rel,Z)*uFogT);L=L*qx+inAir(rel,Z)*(1.-qx)*A;
        o=vec4(L,T);z=vec4(code(Z),min(a0,1.),code(z0),1.);}`, this.u, { defines: { STEPS: q.cloudSteps || 64 } });
    // steadier: this frame looked at one point in four; the rest comes from where it was one picture ago
    this.r = { ...B, tA: { value: null }, tB: { value: null }, tP: { value: null }, tQ: { value: null }, tS: { value: null }, uPrev: { value: new T.Matrix4() }, uMove: { value: V() }, uSize: { value: new T.Vector4() }, uPh: { value: new T.Vector2() }, uOk: { value: 0 } };
    this.mHold = M(`layout(location=0) out highp vec4 o;layout(location=1) out highp vec4 z;uniform sampler2D tA,tB,tP,tQ,tS;uniform vec3 uR,uU,uF,uMove;uniform mat4 uPrev;uniform vec4 uSize;uniform vec2 uPh;uniform float uOk;
      void main(){ivec2 c=ivec2(gl_FragCoord.xy);float a=min(textureLod(tS,vU,0.).a,1.);vec2 p=vU*uSize.xy-.5-uPh;vec2 b=floor(p),f=p-b;ivec2 i=ivec2(b),m=ivec2(uSize.xy)-1;
        vec4 C=vec4(0.),Zc=vec4(0.),lo=vec4(1e9),hi=vec4(-1e9);float W=0.;for(int y=0;y<2;y++)for(int x=0;x<2;x++){ivec2 q=clamp(i+ivec2(x,y),ivec2(0),m);vec4 g=texelFetch(tA,q,0),k=texelFetch(tB,q,0);float w=(x==0?1.-f.x:f.x)*(y==0?1.-f.y:f.y)+.002;w/=.004+abs(k.y-a);C+=g*w;Zc+=k*w;W+=w;lo=min(lo,g);hi=max(hi,g);}C/=W;Zc/=W;
        float mine=max(abs(p.x-floor(p.x+.5)),abs(p.y-floor(p.y+.5)))<.26?1.:0.;o=C;z=Zc;if(uOk<.5)return;
        for(int k=0;k<4;k++){ivec2 q=clamp(ivec2(floor(p+.5))+ivec2(k==0?-1:k==1?1:0,k==2?-1:k==3?1:0),ivec2(0),m);vec4 g=texelFetch(tA,q,0);lo=min(lo,g);hi=max(hi,g);}
        vec3 d=normalize(uF+(vU.x*2.-1.)*uR+(vU.y*2.-1.)*uU);float D=min(exp2(Zc.x*20.)-1.,9e4);vec4 q=uPrev*vec4(d*D+uMove,1.);vec2 u=q.xy/q.w*.5+.5;if(q.w<=0.||u.x<0.||u.y<0.||u.x>1.||u.y>1.)return;
        vec4 H=textureLod(tP,u,0.),h=textureLod(tQ,u,0.);vec4 r=(hi-lo)*.35+.004;H=clamp(H,lo-r,hi+r);float ok=1.-smoothstep(.006,.03,abs(h.y-a));float k=mix(mix(.10,.42,mine),1.,1.-ok);o=mix(H,C,k);z=vec4(mix(h.xy,Zc.xy,k),mix(h.zw,Zc.zw,k));z.y=a;}`, this.r);
    // laid over the picture, each point taking the clouds that stand before its own ground
    this.m = { ...B, tS: { value: null }, tA: { value: null }, tB: { value: null }, uSize: { value: new T.Vector4() }, uNF: { value: new T.Vector2() }, uUp: { value: V() } };
    this.mLay = M(`layout(location=0) out highp vec4 o;uniform sampler2D tS,tA,tB;uniform vec3 uR,uU,uF;uniform vec4 uSize;uniform vec2 uNF;
      float away(float a){return a>=1.&&a<=1.0001?1e6:exp2(fract(min(a,2.9999))*20.)-1.;}
      void main(){ivec2 c=ivec2(gl_FragCoord.xy);vec4 s=texelFetch(tS,c,0);float a=s.a,n0=texelFetch(tS,c+ivec2(1,0),0).a,n1=texelFetch(tS,c-ivec2(1,0),0).a,n2=texelFetch(tS,c+ivec2(0,1),0).a,n3=texelFetch(tS,c-ivec2(0,1),0).a,lo=min(a,min(min(n0,n1),min(n2,n3))),hi=max(a,max(max(n0,n1),max(n2,n3)));
        // on an edge a point is part one thing, part another: how much of each
        float mixd=hi-lo>.004?(a-lo)/(hi-lo):0.,A=hi-lo>.004?(mixd>.5?hi:lo):a,B=hi-lo>.004?(mixd>.5?lo:hi):a,share=max(mixd,1.-mixd);if(hi-lo<=.004)share=1.;
        float D=away(A);vec3 d=uF+(vU.x*2.-1.)*uR+(vU.y*2.-1.)*uU;float zz=min(D/length(d),uNF.y*.999);gl_FragDepth=clamp((uNF.y*(zz-uNF.x))/(zz*(uNF.y-uNF.x)),0.,1.);
        #ifdef CLOUDS
        float DB=away(B),far=D>DB?A:B,g=far>1.0001?1.:far;bool any=far>1.0001;
        vec2 p=vU*uSize.xy-.5,b=floor(p),f=p-b;ivec2 i=ivec2(b),mx=ivec2(uSize.xy)-1;vec4 C=vec4(0.);vec2 Z=vec2(0.);float W=0.;for(int y=0;y<2;y++)for(int x=0;x<2;x++){ivec2 q=clamp(i+ivec2(x,y),ivec2(0),mx);vec4 k=texelFetch(tB,q,0);float w=(x==0?1.-f.x:f.x)*(y==0?1.-f.y:f.y)+.001;if(!any)w/=.003+abs(k.y-g);C+=texelFetch(tA,q,0)*w;Z+=k.xz*w;W+=w;}C/=W;Z/=W;
        if(C.a<.998){float zc=exp2(Z.x*20.)-1.,k=mix(smoothstep(zc*.5,zc*1.02,DB),smoothstep(zc*.5,zc*1.02,D),share);
          // your own jet never drowns in it, it only pales
          if(A>=2.&&A<3.)k=.34*smoothstep(6.,13.,D)*smoothstep(420.,60.,exp2(Z.y*20.)-1.);s.rgb=s.rgb*mix(1.,C.a,k)+C.rgb*k;}
        #endif
        a=A;
        o=vec4(s.rgb,a);}`, this.m, { depthTest: true, depthWrite: true, depthFunc: T.AlwaysDepth, defines: { CLOUDS: 1 } });
    this.none = { tA: { value: null }, tB: { value: null } };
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
