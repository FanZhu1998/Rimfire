// Trees and desert bushes. Each one's place, size and shape is worked out on the graphics chip from its number, so tens of thousands cost no memory and nothing has to be fetched while flying
import * as T from '../lib/three.module.min.js';
import { AIR, AIR_GLSL, LAMPU, LAMP_GLSL } from './air.js';
import { NOISE_GLSL, L, N } from './land.js';
const S = 12.8, C = 16, CH = S * C, LAPS = Math.round(L / CH);
// one plant as a stack of rings. each point knows two shapes: a tapering, ragged conifer and a round crown on a stem
function plant(rings, sides, near) {
  const P = [], Q = [], I = [], t = [], b = []; for (let k = 0; k < rings; k++) { const f = k / (rings - 1); let r, h; if (near) { const st = Math.floor(k / 2), up = k & 1, n = Math.floor((rings - 1) / 2); h = k === 0 ? .06 : .10 + .90 * (st + (up ? .10 : 0)) / n; r = k === rings - 1 ? 0 : (1 - (st / n) * .96) * (up ? .30 : 1) * .215; if (up) { h = .10 + .90 * (st + .92) / n; r = (1 - ((st + .85) / n)) * .215 * .45; } if (k === rings - 1) { h = 1; r = 0; } } else { h = [.05, .5, 1][k] ?? f; r = [.185, .115, 0][k] ?? 0; } t.push([r, h]); const a = f * Math.PI, e = .5 - Math.cos(a) * .5; b.push(near && k === 0 ? [.02, 0] : near ? [Math.sin(a) * .27 + (k === 0 ? .02 : 0), .22 + e * .78] : [[.175, .27], [.262, .63], [0, 1]][k]); }
  for (let k = 0; k < rings; k++) for (let s = 0; s < sides; s++) { const a = (s + (k & 1) * .5) / sides * 6.28318; P.push(a, t[k][0], t[k][1]); Q.push(b[k][0], b[k][1]); } for (let k = 0; k < rings - 1; k++) for (let s = 0; s < sides; s++) { const a = k * sides + s, c = k * sides + (s + 1) % sides, d = a + sides, e = c + sides; if (k & 1) I.push(a, d, c, c, d, e); else I.push(a, d, e, a, e, c); } return { P, Q, I, n: rings * sides };
}
export class Wood {
  constructor(land, q) {
    this.land = land; this.q = q; this.group = new T.Group(); this.kinds = []; const w = land.w, t = w.trees; this.far = q.woodFar; this.nearR = q.woodNear; if (!t || !this.far) return;
    this.u = { ...AIR, ...LAMPU, tH: { value: land.tH }, tM: { value: land.tM }, tN: { value: land.tN }, uVP: land.u.uVP, cA: land.u.cWood, cB: land.u.cWood2, uT: { value: new T.Vector4(t.h[0], t.h[1], this.far, t.near || 0) }, cBounce: land.u.cBounce, tNo: land.u.tNo };
    for (const near of [1, 0]) {
      const p = near ? plant(9, 7, true) : plant(3, 5, false), g = new T.InstancedBufferGeometry(), n = p.n, A = new Float32Array(C * C * n * 3), B = new Float32Array(C * C * n * 3), I = []; for (let k = 0; k < C * C; k++) { for (let i = 0; i < n; i++) { const o = (k * n + i) * 3; A[o] = p.P[i * 3]; A[o + 1] = p.P[i * 3 + 1]; A[o + 2] = p.P[i * 3 + 2]; B[o] = p.Q[i * 2]; B[o + 1] = p.Q[i * 2 + 1]; B[o + 2] = k + (near && Math.floor(i / 7) & 1 ? .25 : 0); } for (const i of p.I) I.push(k * n + i); }
      g.setAttribute('position', new T.BufferAttribute(A, 3)); g.setAttribute('aB', new T.BufferAttribute(B, 3)); g.setIndex(I); if (!near) this.cone = g; const max = near ? 60 : 420, iC = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute('iC', iC); g.instanceCount = 0;
      const m = new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: this.u, side: near ? T.DoubleSide : T.FrontSide, defines: { WORLD: land.mat.defines.WORLD, NEAR: near, BUSH: t.kind === 'juniper' ? 1 : 0 }, vertexShader: VS, fragmentShader: FS }), o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = near ? 0 : 1; o.matrixAutoUpdate = false; this.group.add(o); this.kinds.push({ g, iC, max, n: 0 });
    }
    // the woods round a lake stand in it upside down as well
    if (land.B && t.kind === 'fir') { const g = new T.InstancedBufferGeometry(), max = 260, iC = new T.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(T.DynamicDrawUsage); for (const k of ['position', 'aB']) g.setAttribute(k, this.cone.attributes[k]); g.setIndex(this.cone.index); g.setAttribute('iC', iC); g.instanceCount = 0; const m = new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: { ...this.u, uVP: land.B.u.uVP, uT: { value: new T.Vector4(t.h[0], t.h[1], this.far * .8, t.near || 0) } }, defines: { WORLD: land.mat.defines.WORLD, NEAR: 0, BUSH: 0 }, vertexShader: VS, fragmentShader: FS }), o = new T.Mesh(g, m); o.frustumCulled = false; o.matrixAutoUpdate = false; o.layers.set(1); this.group.add(o); this.twin = [{ g, iC, max, n: 0 }]; }
    // which patches have anything growing on them at all
    const M = land.mask, V = (this.any = new Uint8Array(LAPS * LAPS)); for (let z = 0; z < LAPS; z++) for (let x = 0; x < LAPS; x++) { let m = 0; const x0 = x * N / LAPS | 0, z0 = z * N / LAPS | 0; for (let j = 0; j < 11; j += 2) for (let i = 0; i < 11; i += 2) m = Math.max(m, M[((((z0 + j) & (N - 1)) * N) + ((x0 + i) & (N - 1))) * 4 + 1]); V[z * LAPS + x] = m > 14 ? 1 : 0; }
  }
  // twin: for the mirror in the water, which has no need of fine ones
  see(twin) {
    const K = twin ? this.twin : this.kinds; if (!K || !K.length) return; const c = AIR.uCam.value, land = this.land, R = twin ? this.far * .8 : this.far, pl = (twin ? land.B : land.A).pl, clip = twin ? land.B.clip - c.y : -1e9, a = K[0], b = K[1] || a; a.n = b.n = 0; const ground = land.at(c.x, c.z); if (Math.abs(c.y - ground) > R * 1.15) { a.g.instanceCount = b.g.instanceCount = 0; return; }
    const x0 = Math.floor((c.x - R) / CH), x1 = Math.floor((c.x + R) / CH), z0 = Math.floor((c.z - R) / CH), z1 = Math.floor((c.z + R) / CH), w = v => ((v % LAPS) + LAPS) % LAPS;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const wx = w(x), wz = w(z); if (!this.any[wz * LAPS + wx]) continue; const X = x * CH - c.x, Z = z * CH - c.z, h = land.at((x + .5) * CH, (z + .5) * CH) - c.y, lo = h - 130, hi = h + 170; if (hi < clip) continue; const dx = X > 0 ? X : X + CH < 0 ? -X - CH : 0, dz = Z > 0 ? Z : Z + CH < 0 ? -Z - CH : 0, d = Math.hypot(dx, dz, Math.max(0, Math.abs(h) - 150)); if (d > R) continue; let out = false; for (let i = 0; i < 5; i++) { const q = pl[i]; if (q[0] * (q[0] > 0 ? X + CH : X) + q[1] * (q[1] > 0 ? hi : lo) + q[2] * (q[2] > 0 ? Z + CH : Z) + q[3] < 0) { out = true; break; } } if (out) continue;
      const k = !twin && d < this.nearR && a.n < a.max ? a : b; if (k.n >= k.max) continue; const A = k.iC.array, i = k.n++ * 4; A[i] = X; A[i + 1] = Z; A[i + 2] = wx * C; A[i + 3] = wz * C; }
    for (const k of K) { k.g.instanceCount = k.n; if (k.n) { k.iC.clearUpdateRanges(); k.iC.addUpdateRange(0, k.n * 4); k.iC.needsUpdate = true; } }
  }
  dispose() { for (const o of this.group.children) { o.geometry.dispose(); o.material.dispose(); } }
}
const VS = /* glsl */`precision highp float;precision highp int;precision highp sampler2D;uniform sampler2D tH,tM,tN;uniform mat4 uVP;uniform vec4 uT;uniform vec3 cA,cB;in vec3 aB;in vec4 iC;out vec3 vR,vN,vC;out vec4 vO;out vec3 vS;out float vE;
${AIR_GLSL}${NOISE_GLSL}
float H(vec2 x){vec2 f=floor(x),t=x-f;ivec2 i=ivec2(f);return mix(mix(texelFetch(tH,i&2047,0).r,texelFetch(tH,(i+ivec2(1,0))&2047,0).r,t.x),mix(texelFetch(tH,(i+ivec2(0,1))&2047,0).r,texelFetch(tH,(i+ivec2(1,1))&2047,0).r,t.x),t.y);}
void main(){int id=int(aB.z+.25);ivec2 g=ivec2(id%16,id/16),c=ivec2(iC.zw+.5)+g;vec2 h=hash2(c),h2=hash2(c+7919);vec2 q=vec2(g)+.5+(h-.5)*.86;vec2 p=(vec2(ivec2(iC.zw+.5))+q)*12.8;vec2 tx=p/20.;vec4 M=textureLod(tM,(tx+.5)/2048.,0.);float y=H(tx);vec3 r=vec3(iC.x+q.x*12.8,y-uCam.y,iC.y+q.y*12.8);float d=length(r);
  float veg=M.g;float big=vnoise(p/410.),mid=vnoise(p/83.);
  #if BUSH==1
  float on=step(h2.x,smoothstep(.02,.75,veg)*.85);
  #else
  float on=step(h2.x*.75+.18,veg+mid*.10)*step(uT.w,y);
  #endif
  float s=mix(uT.x,uT.y,h2.y*h2.y*.7+.3*h.x)*on*(1.-smoothstep(uT.z*.80,uT.z,d));
  float ang=position.x+h.x*40.,rad=position.y,hh=position.z;vec3 col=mix(cA,cB,.25+.5*h2.y);float round=0.;
  #if WORLD==1
  float gold=smoothstep(.10,.55,big*.7+mid*.5+.22)*smoothstep(3270.,3120.,y+60.*mid)*smoothstep(2680.,2760.,y);if(h.y<gold){round=1.;col=mix(cB*1.25,cB*vec3(1.1,1.35,.9),h2.x);s*=.72;}else col=mix(cA*.8,cA*1.35,h2.y);
  #elif BUSH==1
  round=1.;col=mix(cA,cB,h2.y);
  #else
  round=step(.93,h.y);
  #endif
  if(round>.5){rad=aB.x;hh=aB.y;
    #if BUSH==1
    hh=(aB.y-.22)*1.02;rad*=1.75;
    #endif
  }
  #if NEAR==1
  rad*=1.+(round>.5?.30*sin(ang*3.+hh*13.+h.x*30.)+.16*sin(ang*7.-hh*23.+h.y*20.):.24*sin(ang*5.+hh*31.+h.x*20.))*step(.02,rad);hh+=round>.5?.05*sin(ang*4.+h.y*30.):0.;
  #endif
  vec3 n=normalize(vec3(cos(ang),round>.5?(hh-.55)*1.9:.55,sin(ang)));vec3 o=vec3(cos(ang)*rad,hh,sin(ang)*rad)*s;o.y-=.04*s;r+=o;vN=n;vC=col*(.72+.5*h2.x);vS=vec3(textureLod(tN,(tx+.5)/2048.,0.).b*cloudSun(uCam+r,1.),mix(.35,1.,smoothstep(.0,.85,hh))*(.4+.6*M.r),round);vO=vec4(o/max(s,.01),h.x*97.+h2.y*31.);vE=fract(aB.z)*4.;vR=r;gl_Position=uVP*vec4(r,1.);if(s<.01)gl_Position=vec4(2.,2.,2.,1.);}`;
const FS = /* glsl */`precision highp float;layout(location=0) out highp vec4 o;in vec3 vR,vN,vC;in vec4 vO;in vec3 vS;in float vE;uniform sampler2D tNo;uniform vec3 cBounce;
${AIR_GLSL}${LAMP_GLSL}
void main(){float d=length(vR);vec3 n=normalize(vN);float leaf=1.;
  #if NEAR==1
  // twigs: on a fir they hang down and outward in strands, on a round crown they gather in clumps
  float A=atan(vO.z,vO.x+1e-5)*.159155,R=length(vO.xz),rim=abs(dot(n,vR/d));vec2 u=vS.z>.5?vec2(A*26.,vO.y*21.):vec2(A*70.,vO.y*7.-R*26.);u=(u+vO.w)/256.;vec4 a=textureLod(tNo,u,0.),b=textureLod(tNo,u*2.7+.37,0.),e=(a*.52+b*.48);
  // no edge is cut clean: twigs stick out of it
  if(vS.z<.5?vE<e.b*1.25-.36||e.r>rim*2.4+.44:e.r>min(rim*1.3+.36,.63))discard;leaf=(.10+1.80*e.g)*(gl_FrontFacing?1.:.42);if(vS.z<.5)leaf*=mix(.42,1.12,clamp(R/(.20*(1.03-vO.y)+.012),0.,1.));n=normalize(n+(e.rgb-.5)*vec3(1.5,1.1,1.5));
  #else
  // farther off a tree is a plain cone; storeys and twigs are bitten out of its outline
  float near=smoothstep(1500.,600.,d);if(near>0.){float A=atan(vO.z,vO.x+1e-5)*.159155,rim=abs(dot(n,vR/d));vec4 e=textureLod(tNo,((vS.z>.5?vec2(A*13.,vO.y*11.):vec2(A*22.,vO.y*4.))+vO.w)/256.,0.);if(rim<near*(vS.z>.5?e.r*.78:(.10+.62*fract(vO.y*6.5+vO.w*.1))*(.45+1.1*e.r)))discard;leaf=mix(1.,.45+1.1*e.g,near);n=normalize(n+(e.rgb-.5)*near*.8);}
  #endif
float l=dot(n,uSun);float back=pow(max(dot(-vR/d,-uSun),0.),3.)*.5;vec3 c=vC*leaf*(uSunC*vS.x*(max(l*.72+.28,0.)*vS.y+back*vS.y)/PI+sky9(n)*vS.y+cBounce*uSunC*.05+lamps(vR,n,.35));o=vec4(fogged(c,vR,d),code(d));}`;
