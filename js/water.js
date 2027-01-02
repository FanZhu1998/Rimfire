// Water. Its waves are worked out afresh for every picture: sixty-odd trains of them, each running at the speed that waves of its length really have.
// What it mirrors is drawn a second time from below, as a camera under the surface would see it (planar reflection), and every wave then bends its own piece of that picture
import * as T from '../lib/three.module.min.js';
import { AIR, AIR_GLSL, LAMPU, LAMP_GLSL } from './air.js';
import { L, N, CELL, RAND_GLSL, NOISE_GLSL } from './land.js';
import { EYE, EYE_GLSL } from './mirror.js';
import { rand, clamp, sat, smooth } from './util.js';
const lin = h => { const c = new T.Color(h); return new T.Vector3(c.r, c.g, c.b); }, wrap = v => v - L * Math.round(v / L);
// ---- the waves. Two square tiles, one of long waves and one of short; each keeps the slope of the water, its height, and how steep it is on average, so that waves too small to see still blur what is mirrored
const LONG = 173, SHORT = 31;
class Waves {
  constructor(gfx, q) {
    this.gfx = gfx; const n = (this.n = q.waves || 256), M = (this.M = q.trains || 32), rt = () => new T.WebGLRenderTarget(n, n, { type: gfx.type, format: T.RGBAFormat, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, depthBuffer: false, colorSpace: T.NoColorSpace, anisotropy: q.aniso ?? 4 });
    this.a = rt(); this.b = rt(); this.u = { uW: { value: Array.from({ length: M }, () => new T.Vector4()) } };
    this.m = new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: this.u, depthTest: false, depthWrite: false, defines: { TRAINS: M }, vertexShader: 'out vec2 vU;void main(){vU=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `precision highp float;in vec2 vU;layout(location=0) out highp vec4 o;uniform vec4 uW[TRAINS];
      // crests are sharper than troughs. xy: how many waves fit the tile, z: where the wave stands now, w: how steep
      void main(){vec3 s=vec3(0.);for(int i=0;i<TRAINS;i++){vec4 w=uW[i];float a=6.2831853*dot(w.xy,vU)+w.z,S=sin(a),e=exp(.8*S-.35)*w.w;s+=vec3(w.xy*(cos(a)*e),e/length(w.xy));}o=vec4(s,dot(s.xy,s.xy));}` });
    this.sets = [[LONG, 3, 25, 11, .9], [SHORT, 3, 23, 5, .55]].map(([size, lo, hi, seed, aim]) => { const R = rand(seed), W = [], seen = new Set(); for (let t = 0; W.length < M && t < 4000; t++) { const k = lo * Math.pow(hi / lo, (W.length + R()) / M), an = (R() + R() + R() - 1.5) * 1.5 * (1.7 - aim), x = Math.round(Math.cos(an) * k), y = Math.round(Math.sin(an) * k), id = x + ',' + y, l = Math.hypot(x, y); if (l < lo * .8 || seen.has(id)) continue; seen.add(id); const kk = 6.2831853 * l / size; W.push({ x, y, k: l, f: R() * 6.2831853, w: Math.sqrt(9.81 * kk * (1 + (kk / 370) ** 2)), s: Math.pow(l, -.18) / l * (.6 + .8 * R()) }); }
      // brought to a steepness of one all told: how rough the water is gets decided on the spot
      let q = 0; for (const w of W) q += (w.s * w.k) ** 2 * .5; q = 1 / Math.sqrt(q); for (const w of W) w.s *= q; return W; });
  }
  run(t) { [[this.a, 0], [this.b, 1]].forEach(([to, i]) => { const U = this.u.uW.value, W = this.sets[i]; for (let k = 0; k < this.M; k++) { const w = W[k % W.length]; U[k].set(w.x, w.y, (w.f - w.w * t) % 6.2831853, k < W.length ? w.s : 0); } this.gfx.pass(this.m, to); }); this.gfx.r.setRenderTarget(null); }
}
let waves = null;
export class Water {
  constructor(land, q, gfx) {
    this.land = land; this.q = q; this.gfx = gfx; this.group = new T.Group(); this.list = []; this.eye = new T.PerspectiveCamera(); this.eye.matrixAutoUpdate = this.eye.matrixWorldAutoUpdate = false; this.eye.layers.set(1); this.seen = -99; this.tick = 0; this.hits = []; const w = land.w, W = w.wet; if (!W || !land.B) return; waves = waves || new Waves(gfx, q); this.waves = waves; gfx.extra = [waves.m];
    this.u = { ...AIR, ...LAMPU, ...EYE, tH: { value: land.tH }, tL: { value: land.tL }, tNo: land.u.tNo, tWa: { value: waves.a.texture }, tWb: { value: waves.b.texture }, tRe: { value: null }, tFl: { value: null }, uRVP: { value: new T.Matrix4() }, uRe: { value: new T.Vector4(1, 1, 0, .001) }, uPix: { value: .001 }, uJ: { value: 0 }, uLo: { value: new T.Vector2(land.lo, land.hi) }, cDeep: { value: lin(W.deep) }, cShal: { value: lin(W.shal) }, cBed: { value: lin(W.bed) }, uSoak: { value: new T.Vector3(...W.soak) }, uRough: { value: new T.Vector4(W.calm, W.gust, W.foam ?? .5, W.haze ?? .3) }, uWind: { value: new T.Vector2(Math.cos(W.wind * Math.PI / 180), Math.sin(W.wind * Math.PI / 180)) }, uVP: land.u.uVP, uJet: land.u.uJet, uJetA: land.u.uJetA, uWake: { value: Array.from({ length: 4 }, () => new T.Vector4()) } };
    if (W.river) this.u.tFl.value = this.flow = this.river(w.water);
    if (w.water !== null && w.water !== undefined) { // one sheet at the level of the river, wide enough for the horizon
      const P = [0, 0, 0], I = [], S = 40, R = [30, 90, 220, 500, 1100, 2400, 5200, 11000, 24000, 60000]; for (const r of R) for (let i = 0; i < S; i++) P.push(Math.cos(i / S * 6.28318) * r, 0, Math.sin(i / S * 6.28318) * r); for (let i = 0; i < S; i++) I.push(0, 1 + (i + 1) % S, 1 + i); for (let k = 0; k < R.length - 1; k++) for (let i = 0; i < S; i++) { const a = 1 + k * S + i, b = 1 + k * S + (i + 1) % S; I.push(a, b, a + S, b, b + S, a + S); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); this.add(g, w.water, null);
    }
    for (const l of w.lakes || []) { const g = new T.BufferGeometry(), r = l.r; g.setAttribute('position', new T.Float32BufferAttribute([-r, 0, -r, r, 0, -r, -r, 0, r, r, 0, r], 3)); g.setIndex([0, 2, 1, 1, 2, 3]); this.add(g, l.y, l); }
  }
  add(g, level, lake) {
    const u = { ...this.u, uLevel: { value: level }, uAt: { value: new T.Vector3() }, uRim: { value: lake && lake.c ? lake.r : 1e9 }, uOn: { value: 0 } }, m = new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: u, side: T.DoubleSide, defines: { TABLE: 1, TAPS: this.q.reflTaps || 4, RIVER: this.flow ? 1 : 0 }, vertexShader: 'precision highp float;uniform vec3 uAt,uCam;uniform mat4 uVP;out vec3 vR;void main(){vec3 r=position+uAt;vR=r;float d=length(r.xz);r.y+=min(d*.00035,14.);gl_Position=uVP*vec4(r,1.);}', fragmentShader: FS }); const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 2; o.matrixAutoUpdate = false; this.group.add(o); this.list.push({ o, u, level, lake });
  }
  // which way a river runs, and where it is squeezed into rapids: walk it cell by cell from one end to the other
  river(level) {
    const h = this.land.h, n = N, k = n - 1, D = new Float32Array(n * n).fill(-1), Q = []; for (let y = 0; y < n; y++) if (h[y * n] < level) { D[y * n] = 0; Q.push(y * n); }
    for (let i = 0; i < Q.length; i++) { const p = Q[i], y = p / n | 0, x = p & k; for (let j = -1; j < 2; j++) for (let e = -1; e < 2; e++) { const b = x + e, q = ((y + j) & k) * n + b; if (b < 0 || b > k || D[q] >= 0 || h[q] >= level) continue; D[q] = D[p] + (j && e ? 1.414 : 1); Q.push(q); } }
    const far = Q.length ? D[Q[Q.length - 1]] : 0, B = Math.ceil(far / 6) + 1, W = new Float32Array(B); for (const p of Q) W[D[p] / 6 | 0] += 400 / 120; const avg = (i, r) => { let s = 0, c = 0; for (let j = Math.max(1, i - r); j <= Math.min(B - 2, i + r); j++) { s += W[j]; c++; } return c ? s / c : 270; }, tight = Array.from({ length: B }, (_, i) => smooth(.88, .69, avg(i, 1) / avg(i, 16))), wild = tight.map((_, i) => { let m = 0; for (let j = 0; j < 4; j++) m = Math.max(m, (tight[i - j] || 0) * (1 - j * .22)); return m; });
    const m = n >> 2, S = new Float32Array(m * m), C = new Float32Array(m * m), R = new Float32Array(m * m); for (const p of Q) { const q = ((p / n | 0) >> 2) * m + ((p & k) >> 2); S[q] += D[p]; C[q]++; R[q] += wild[D[p] / 6 | 0]; } for (let i = 0; i < m * m; i++) if (C[i]) { S[i] /= C[i]; R[i] /= C[i]; C[i] = 1; }
    const at = (x, y) => (((y % m) + m) % m) * m + (((x % m) + m) % m); let X = new Float32Array(m * m), Y = new Float32Array(m * m), K = C.slice(); const cells = []; for (let i = 0; i < m * m; i++) if (C[i]) cells.push(i);
    for (const i of cells) { const y = i / m | 0, x = i % m; let a = 0, b = 0; for (let j = -2; j <= 2; j++) for (let e = -2; e <= 2; e++) { const q = at(x + e, y + j); if (!C[q] || q === i) continue; const d = S[q] - S[i]; if (Math.abs(d) > 24) continue; a += e * d; b += j * d; } const l = Math.hypot(a, b) || 1; X[i] = a / l; Y[i] = b / l; }
    for (let it = 0; it < 6; it++) { const A = new Float32Array(m * m), E = new Float32Array(m * m), G = new Float32Array(m * m), J = new Float32Array(m * m), next = new Set(); for (let i = 0; i < m * m; i++) if (K[i]) { const y = i / m | 0, x = i % m; for (let j = -1; j < 2; j++) for (let e = -1; e < 2; e++) next.add(at(x + e, y + j)); } for (const i of next) { const y = i / m | 0, x = i % m; let a = 0, b = 0, r = 0, c = 0; for (let j = -1; j < 2; j++) for (let e = -1; e < 2; e++) { const q = at(x + e, y + j); if (!K[q]) continue; a += X[q]; b += Y[q]; r += R[q]; c++; } const l = Math.hypot(a, b) || 1; A[i] = a / l; E[i] = b / l; G[i] = K[i] ? R[i] : r / c; J[i] = 1; } X = A; Y = E; R.set(G); K = J; }
    const d = new Uint8Array(m * m * 4); for (let i = 0; i < m * m; i++) { d[i * 4] = 127.5 + X[i] * 127; d[i * 4 + 1] = 127.5 + Y[i] * 127; d[i * 4 + 2] = sat(R[i]) * 255; d[i * 4 + 3] = 255; } return Object.assign(new T.DataTexture(d, m, m), { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, minFilter: T.LinearFilter, magFilter: T.LinearFilter, needsUpdate: true });
  }
  // is there water in the picture, and which? a few lines of sight a time, spread a little past the rim; what was found is remembered for a moment
  look(cam) {
    const c = cam.position, e = cam.matrixWorld.elements, t = Math.tan(cam.fov * Math.PI / 360), land = this.land, near = this.list.filter(w => w.o.visible && c.y > w.level + .3); this.tick++; if (!near.length) return null;
    for (let i = 0; i < 9; i++) { const s = this.tick * 9 + i, X = ((s * .75487767) % 1 * 2 - 1) * 1.2 * t * cam.aspect, Y = ((s * .56984029) % 1 * 2 - 1) * 1.2 * t, dx = e[0] * X + e[4] * Y - e[8], dy = e[1] * X + e[5] * Y - e[9], dz = e[2] * X + e[6] * Y - e[10]; if (dy >= -1e-4) continue;
      for (const w of near) { const f = (w.level - c.y) / dy, x = c.x + dx * f, z = c.z + dz * f; if (f * Math.hypot(dx, dy, dz) > 30000) continue; if (w.lake) { const a = wrap(x - w.lake.x), b = wrap(z - w.lake.z); if (Math.abs(a) > w.lake.r || Math.abs(b) > w.lake.r || (w.lake.c && a * a + b * b > w.lake.r ** 2)) continue; } if (land.at(x, z) > w.level) continue; let open = true; for (let k = 1; k < 22 && open; k++) { const g = f * (k / 22); open = c.y + dy * g > land.at(c.x + dx * g, c.z + dz * g) - 6; } if (open) { w.hit = this.tick; w.score = (w.score || 0) * .98 + 1; } } }
    let best = null; for (const w of near) { if (this.tick - (w.hit ?? -999) > 100) { w.score = 0; continue; } if (!best || w.score * (w === this.main ? 1.5 : 1) > best.score * (best === this.main ? 1.5 : 1)) best = w; } this.main = best; return best;
  }
  see(H, cam) { const c = AIR.uCam.value, u = this.u; if (!u) return; u.uPix.value = 2 * Math.tan(cam.fov * Math.PI / 360) / H; for (const w of this.list) { if (w.lake) { const x = wrap(w.lake.x - c.x), z = wrap(w.lake.z - c.z); w.o.visible = Math.hypot(x, z) < 26000; w.u.uAt.value.set(x, w.level - c.y, z); } else { w.o.visible = c.y > w.level; w.u.uAt.value.set(0, w.level - c.y, 0); } } }
  // the eye below the water: the same distance under the surface as yours is above it, looking up where you look down
  under(cam, level) {
    const E = this.eye, m = cam.matrixWorld.elements, o = E.matrixWorld.elements; o[0] = -m[0]; o[1] = m[1]; o[2] = -m[2]; o[4] = m[4]; o[5] = -m[5]; o[6] = m[6]; o[8] = m[8]; o[9] = -m[9]; o[10] = m[10]; o[12] = m[12]; o[13] = 2 * level - m[13]; o[14] = m[14]; o[3] = o[7] = o[11] = 0; o[15] = 1; E.position.set(o[12], o[13], o[14]); E.fov = cam.fov; E.aspect = cam.aspect; E.zoom = cam.zoom / 1.06; E.near = cam.near; E.far = cam.far; E.updateProjectionMatrix(); E.matrixWorldInverse.copy(E.matrixWorld).invert();
    const v = this.u.uRVP.value.copy(E.matrixWorldInverse); v.elements[12] = v.elements[13] = v.elements[14] = 0; v.premultiply(E.projectionMatrix); return E;
  }
  dispose() { for (const w of this.list) { w.o.geometry.dispose(); w.o.material.dispose(); } this.flow && this.flow.dispose(); }
}
const FS = /* glsl */`precision highp float;precision highp int;precision highp sampler2D;layout(location=0) out highp vec4 o;in vec3 vR;uniform sampler2D tH,tL,tWa,tWb,tRe,tFl;uniform mat4 uRVP;uniform vec2 uLo,uWind;uniform float uLevel,uRim,uOn,uPix,uJ;uniform vec4 uRough,uRe,uJet[2],uJetA[2],uWake[4];uniform vec3 uAt,cDeep,cShal,cBed,uSoak;
${AIR_GLSL}${LAMP_GLSL}${EYE_GLSL}${NOISE_GLSL}${RAND_GLSL}
const float LL=40960.;
float bed(vec2 p,float d){if(d>2400.)return textureLod(tL,(p+10.)/LL,0.).g+uLo.x;vec2 x=p/20.,f=floor(x),t=x-f;ivec2 i=ivec2(f);return mix(mix(texelFetch(tH,i&2047,0).r,texelFetch(tH,(i+ivec2(1,0))&2047,0).r,t.x),mix(texelFetch(tH,(i+ivec2(0,1))&2047,0).r,texelFetch(tH,(i+ivec2(1,1))&2047,0).r,t.x),t.y);}
float away(float a){return a>=1.&&a<=1.0001?1e6:exp2(fract(min(a,2.9999))*20.)-1.;}
void main(){if(length(vR.xz-uAt.xz)>uRim)discard;float d=length(vR);vec3 v=-vR/d;vec2 p=uCam.xz+vR.xz;float dep=max(uLevel-bed(p,d),0.),t=uTime;
  // the wind comes in gusts: patches of ruffled water between patches as smooth as glass, long in the direction it blows
  vec2 w=uWind,q=vec2(dot(p,w)-t*7.,dot(p,vec2(-w.y,w.x)));float g=smoothstep(-.42,.50,vnoise(q/vec2(1250.,330.))*.62+vnoise(q/vec2(410.,120.)+7.)*.40+vnoise(q/vec2(130.,52.)+3.)*.20);float rough=mix(uRough.x,uRough.y,g),wild=0.,white=0.;
  #if RIVER==1
  // the river: smooth tongues and boils, and white water where the canyon squeezes it
  vec4 fl=textureLod(tFl,(p+10.)/LL,0.);vec2 f=fl.xy*2.-1.;f/=max(length(f),.05);wild=smoothstep(.12,.75,fl.b);float st=0.;if(wild>.004&&d<6000.){float T1=fract(t/9.),T2=fract(t/9.+.5),st1=0.,st2=0.,run=2.5+4.*wild;vec2 e1=p-f*(T1-.5)*9.*run,e2=p-f*(T2-.5)*9.*run+31.;for(int i=-2;i<=2;i++){vec2 k=f*float(i)*6.5;st1+=vnoise((e1+k)/5.3)+.6*vnoise((e1+k*.5)/2.1);st2+=vnoise((e2+k)/5.3)+.6*vnoise((e2+k*.5)/2.1);}st=mix(st1,st2,abs(T1*2.-1.))/5.;}rough+=wild*.16+.03*smoothstep(.1,.5,st);white=smoothstep(.62-.80*wild,1.05-.62*wild,st*1.5+.42)*wild*smoothstep(6000.,1500.,d);
  #endif
  float shore=smoothstep(.0,3.2,dep);rough*=mix(.45,1.,shore);
  vec2 r1=mat2(w.x,w.y,-w.y,w.x)*p,r2=mat2(.8,.6,-.6,.8)*p;vec4 A=texture(tWa,vec2(dot(p,w),dot(p,vec2(-w.y,w.x)))/${LONG}.),B=texture(tWb,vec2(dot(p,w),dot(p,vec2(-w.y,w.x)))/${SHORT}.),C=texture(tWb,r2/9.7+t*.02);
  // slopes along and across the wind, turned to where they point in the world. what is too small to see goes into the blur
  const vec3 K=vec3(.62,.64,.36);vec2 sA=A.xy*K.x+B.xy*K.y,s=(sA.x*w+sA.y*vec2(-w.y,w.x)+(C.xy*mat2(.8,.6,-.6,.8))*K.z)*rough;float var=((A.w-dot(A.xy,A.xy))*K.x*K.x+(B.w-dot(B.xy,B.xy))*K.y*K.y+(C.w-dot(C.xy,C.xy))*K.z*K.z)*rough*rough;var=max(var*.5,0.)+rough*rough*.012+.00002;
  // the air under a low jet strikes the water. a front runs out to both sides, rounded ahead and straight further back; behind it follow ripples, one after the other, and where the jet has gone over the water is torn up
  float wake=0.,shade=1.;for(int i=0;i<2;i++){vec4 J=uJet[i],W=uWake[i*2],X=uWake[i*2+1];if(J.w<=0.)continue;vec3 e=vR-J.xyz;float R=uJetA[i].w;
    if(W.w>.004){vec2 F=W.xy,S=vec2(-F.y,F.x);float x=dot(e.xz,F),y=dot(e.xz,S),b=W.z-x,bk=max(-x,0.);y-=X.x*bk*bk*.5;float u=max(b,.01),z=u/(1.+u/260.),a=X.y*1.3+10.,r=sqrt(z*z+2.*z*a);if(b>-14.&&b<950.&&abs(y)<.30*r+4.+z*.06){
      float fade=exp(-u/330.)*smoothstep(-14.,8.,b)*W.w,n1=vnoise(p/8.3)*.6+vnoise(p/3.1)*.35,n2=vnoise(p/19.+3.),in1=.30*r+n1*(.9+z*.016)+n2*z*.035-abs(y),L=3.3+X.y*.05+z*.02,ph=in1/L;
      float env=smoothstep(-.45,.2,ph)*exp(-max(ph,0.)*.27)*fade*(.45+1.1*n2);vec2 g=-(min(.30*(z+a)/max(r,.1),3.)*F+sign(y)*S);g/=length(g);s+=g*env*.26*cos(6.2831853*ph);
      float q=y/(4.+X.y*.30+z*.05),core=exp(-q*q),hit=smoothstep(.45,1.,W.w),fn=vnoise(p/1.3+vec2(0.,t*.7))*.5+vnoise(p/.47)*.35,st=vnoise(vec2((X.z+x)/10.,y/.85))*.6+vnoise(vec2((X.z+x)/23.,y/2.3)+9.)*.5;
      var+=fade*(.010*core+.003*smoothstep(-.3,.6,ph));q=in1/((in1>0.?2.2:1.)*(1.1+z*.016));wake+=env*pow(.5+.5*sin(6.2831853*ph+.6),5.)*max(.30+fn+.8*n1,0.)*.42+fade*hit*(exp(-q*q)*max(.30+1.5*fn+n1,0.)*.9*exp(-z/130.)+core*exp(-u/210.)*max(.05+1.25*st+.5*fn,0.)*.6);}}
    if(dot(e,uSun)<0.){vec3 q=e-uSun*dot(e,uSun);vec3 f=uJetA[i].xyz;f=f-uSun*dot(f,uSun);float l=max(length(f),.2);f/=l;float x=dot(q,f),z=length(q-f*x),bl=.10+min(1.,-dot(e,uSun)/900.);shade*=1.-max(1.-smoothstep(1.-bl*.5,1.+bl,length(vec2(x/(R*l),z/(R*.24)))),1.-smoothstep(1.-bl*.5,1.+bl,length(vec2((x+R*.25)/(R*.34*l),z/(R*.70)))))*J.w*.8/(1.+bl*1.5);}}
  var+=wake*.02;
  vec3 n=normalize(vec3(-s.x,1.,-s.y));float sg=sqrt(var),nv=clamp(dot(n,v),.004,1.),F=.02+.98*pow(1.-nv,5.*exp(-2.69*sg))/(1.+22.7*pow(sg,1.5));
  // ---- the mirror. each look follows a line up from the surface to what it meets; steep little waves draw it out towards you
  vec3 R=vec3(0.);vec3 up=vec3(v.x,-v.y,v.z);float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uJ),got=0.;vec2 az=v.xz/max(length(v.xz),1e-4);
  if(uOn>.5){vec3 m=vec3(vR.x,-vR.y,vR.z);vec4 h=uRVP*vec4(m,1.);vec3 r=reflect(-v,n);r.y=max(r.y,.012);float D=clamp(away(textureLod(tRe,h.xy/h.w*.5+.5,1.5).a)-d,3.,6e4);h=uRVP*vec4(m+r*D,1.);if(h.w>0.)D=clamp(min(D*2.5,away(textureLod(tRe,clamp(h.xy/h.w*.5+.5,.002,.998),.5).a)-d),2.,6e4);
    float side=2.*sg*max(v.y,.05)*D/(D+d)*uRe.w,gap=2.7*sg/float(TAPS)*2.*D/(D+d)*uRe.w,l=clamp(log2(max(max(side,gap*.30),1.)),0.,5.),ww=0.;for(int i=0;i<TAPS;i++){float k=((float(i)+j)/float(TAPS)*2.-1.)*1.35;vec2 a=s+az*sg*k;vec3 c=reflect(-v,normalize(vec3(-a.x,1.,-a.y)));c.y=max(abs(c.y),.006);vec4 u=uRVP*vec4(m+c*D,1.);vec2 x=u.xy/max(u.w,1e-3)*.5+.5;float in1=u.w>0.?smoothstep(0.,.035,min(min(x.x,1.-x.x),min(x.y,1.-x.y))):0.,g=exp(-k*k*.9);vec3 y=in1<1.?around(normalize(c),1.+sg*9.):vec3(0.);if(in1>0.)y=mix(y,min(textureLod(tRe,x,l).rgb,vec3(30.)),in1);R+=y*g;ww+=g;}R/=ww;}
  else{float ww=0.;for(int i=0;i<3;i++){float k=((float(i)+j)/3.*2.-1.)*1.3,g=exp(-k*k*.9);vec2 a=s+az*sg*k;vec3 c=reflect(-v,normalize(vec3(-a.x,1.,-a.y)));c.y=max(abs(c.y),.006);R+=around(normalize(c),sg*9.)*g;ww+=g;}R/=ww;}
  // ---- the sun, in as many pieces as there are waves
  vec3 at=vec3(p.x,uLevel,p.y);float S=textureLod(tL,(p+10.)/LL,0.).r+uLo.x,lit=smoothstep(-14.,14.,uLevel-S)*cloudSun(at,1.)*shade;vec3 H=normalize(uSun+v);vec2 z=-H.xz/H.y,dz=z-s;float v2=var+.00022,P=exp(-.5*dot(dz,dz)/v2)/(6.2831853*v2),Fh=.02+.98*pow(1.-max(dot(v,H),0.),5.);vec3 spec=uSunC*lit*min(P*Fh/(4.*pow(H.y,4.)*max(v.y,.06)),7.);
  // ---- what comes up from below: the bed where it is shallow, then the colour of the water itself
  vec3 sky=sky9(vec3(0.,1.,0.)),E=uSunC*lit*uSun.y*.92/PI+sky;float cy=sqrt(1.-(1.-v.y*v.y)*.5653);vec3 thru=exp(-dep*uSoak*(1.+1./cy));float ca=1.;if(dep<9.&&d<900.){vec4 c=textureLod(tWb,(p+s*dep*3.)/11.+t*.03,clamp(log2(d*uPix*23.),0.,6.));ca=mix(1.,.55+1.5*pow(clamp(.5+c.z*2.2,0.,1.),3.),smoothstep(0.,.8,dep)*(1.-smoothstep(4.,9.,dep))*lit);}
  float gr=vnoise(p/6.1)*.5+vnoise(p/1.7)*.3;vec3 body=mix(cDeep,cShal,exp(-dep*uRough.w))*E+cBed*(1.+.25*gr)*ca*E*thru;
  // light that has passed through the thin tops of the waves
  body+=cShal*uSunC*lit*pow(max(dot(-v.xz,uSun.xz),0.),3.)*max(A.z*rough,0.)*.8;
  vec3 c=mix(body,R,F)+spec;
  // ---- foam: along the shore, in the rapids, behind low jets, on the steepest waves
  float ff=vnoise(p/3.1+vec2(t*.12,0.))*.5+vnoise(p/1.13-vec2(0.,t*.2))*.35+vnoise(p/.41)*.2,line=smoothstep(1.15,.10,dep+.35*sin(t*.7+vnoise(p/31.)*5.))*smoothstep(-.25,.5,ff)*smoothstep(2600.,500.,d);white=max(white*(.75+.5*ff),max(line*uRough.z*.75,clamp(wake*(1.+.6*ff)-.06,0.,1.)));white=max(white,smoothstep(.13,.25,rough*(A.z+B.z*.6)*.8+ff*.05)*.7*smoothstep(1800.,300.,d));
  c=mix(c,vec3(.80,.84,.86)*(uSunC*lit*(uSun.y*.75+.12)/PI+sky*1.05),clamp(white,0.,.94));
  // ---- fire and engines glint on it
  for(int i=0;i<lampN;i++){vec3 e=lampP[i].xyz-uCam-vR;float q=dot(e,e),f=1.-q*lampP[i].w;if(f<=0.)continue;vec3 H=normalize(e/sqrt(q)+v);if(H.y<.08)continue;vec2 dz=-H.xz/H.y-s;float v2=var+.0011,P=exp(-.5*dot(dz,dz)/v2)/(6.2831853*v2);c+=lampC[i].rgb*(f*f/(q+lampC[i].w))*(min(P*(.02+.98*pow(1.-max(dot(v,H),0.),5.))/(4.*pow(H.y,4.)*max(v.y,.06)),5.)+max(e.y/sqrt(q),0.)*(cShal*.35+white*.6));}
  o=vec4(fogged(c,vR,d),code(d));}`;
