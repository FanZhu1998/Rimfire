// What speed looks like: the fire an engine drags behind it in boost, the cloud that wraps a jet just short of the speed of sound, and what happens when it goes through
import * as T from '../lib/three.module.min.js';
import { AIR, AIR_GLSL, LAMP_GLSL } from './air.js';
import { sat, smooth, clamp, damp } from './util.js';
import { LIGHT, keepA, List } from './fx.js';
const V = () => new T.Vector3(), a = V(), b = V(), AGE = .36, HOPS = 24, JETS_AT_ONCE = 6;
export class Speed {
  constructor(fx) {
    this.fx = fx; const U = fx.U, M = (vs, fs, u = {}, o = {}) => new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: { ...U, ...u }, vertexShader: 'precision highp float;' + LIGHT + AIR_GLSL + vs, fragmentShader: 'precision highp float;layout(location=0) out highp vec4 o;' + LIGHT + AIR_GLSL + fs, ...keepA, ...o });
    // ---- burning gas stays where it was left while the jet runs on: a band from place to place, white at the nozzle, then the colour of the engine, then torn to threads
    this.band = new List(JETS_AT_ONCE * 2 * HOPS, { iA: 4, iB: 4, iTa: 4, iTb: 4, iW: 4, iC: 4 }, M(`in vec4 iA,iB,iTa,iTb,iW,iC;out vec4 vU;flat out vec4 fC;flat out float fS;uniform float uPix;uniform sampler2D tn;
      void main(){float e=position.x*.5+.5;vec4 P=mix(iA,iB,e),D=mix(iTa,iTb,e);vec3 p=P.xyz-uCam;float d=length(p),u=P.w;vec3 s=cross(normalize(D.xyz),p/max(d,1e-3));s/=max(length(s),1e-4);
        vec4 q=textureLod(tn,vec2(D.w*.0043+iW.w*.31,iW.w*.77),1.);p+=(vec3(q.x,q.y,textureLod(tn,vec2(iW.w*.53,D.w*.0043),1.).x)-.5)*iW.x*7.*smoothstep(.03,.8,u);d=length(p);float w=iW.x*(1.12+1.9*smoothstep(0.,.3,u))*pow(max(1.-u,0.),.45)*mix(1.,.45+1.2*q.y,smoothstep(.04,.3,u)),w1=max(w,d*uPix*.75);vec3 r=p+s*position.y*w1;gl_Position=uVP*vec4(r,1.);vU=vec4(u,position.y,D.w,smoothstep(3.,28.,d)*mix(iW.y,iW.z,e)*(w/w1)*veil(p)*exp(-airTo(p,d)*1.2));fC=iC;fS=iW.w;}`,
      `in vec4 vU;flat in vec4 fC;flat in float fS;uniform sampler2D tn;
      void main(){float u=vU.x,y=vU.y,y2=y*y,n=texture(tn,vec2(y*.17+fS,vU.z*.0085)).r*.6+texture(tn,vec2(y*.46+fS*1.7+.37,vU.z*.027)).g*.4,m=smoothstep(.30,.74,n),k=mix(1.,.22+1.7*smoothstep(.34,.70,texture(tn,vec2(y*.62+fS*2.1,vU.z*.0021)).r),smoothstep(.01,.16,u));
        float core=exp(-y2*18.)*exp(-u*17.)*3.4,mid=exp(-y2*4.)*exp(-u*8.)*(.10+1.7*m)*1.30*k,e=1.-y2,tail=e*e*smoothstep(u*.55+.18,u*.55+.44,n+.10*e)*pow(1.-u,2.)*.66*k;
        vec3 h=fC.rgb,g=h*h*mix(vec3(1.),h,.5);o=vec4((mix(h,vec3(1.,.95,.9),.65)*core+mix(h,vec3(1.,.9,.8),.12)*mid+g*tail)*vU.w*fC.w,0.);}`), 10);
    // ---- the cloud round a jet at the speed of sound: thin bells of mist, one inside the other, open to the back. where a look runs along the sheet it is dense, where it goes straight through there is little of it
    { const g = new T.InstancedBufferGeometry(), n = 56, m = 9, P = [], I = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) P.push(i / n, j / m, 0); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const p = i * (m + 1) + j; I.push(p, p + 1, p + m + 2, p, p + m + 2, p + m + 1); } g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); this.cA = {}; for (const k of ['iP', 'iQ', 'iR', 'iS']) { this.cA[k] = new T.InstancedBufferAttribute(new Float32Array(20 * 4), 4).setUsage(T.DynamicDrawUsage); g.setAttribute(k, this.cA[k]); }
      this.tD = { value: null }; this.cone = new T.Mesh(g, M(`in vec4 iP,iQ,iR,iS;out vec3 vU,vN,vR,vC,vF;out float vA;vec3 rot(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
        void main(){float a=position.x*6.2831853,s=position.y,b=pow(1.-s,2.3),r=mix(iR.z,iR.w,1.-b),dr=(iR.w-iR.z)*2.3*b/max(1.-s,.02)/(iR.y-iR.x);vec2 e=vec2(cos(a),sin(a));vec3 l=vec3(e*r+vec2(0.,iS.y),mix(iR.x,iR.y,s)),p=iP.xyz-uCam+rot(iQ,l);gl_Position=uVP*vec4(p,1.);float d=length(p);vR=p;vN=rot(iQ,normalize(vec3(e,-dr)));vU=vec3(position.x,s,iS.x);vA=iP.w*smoothstep(1.2,9.,d)*veil(p);
          vec3 q=exp(-airTo(p,d)*uFogT);vC=(uSunC/PI*iS.z*(.70+2.2*pow(max(dot(p/max(d,1e-3),uSun),0.),7.)))*q;vF=sky9(vec3(0.,1.,0.))*.9*q+inAir(p,d)*(1.-q);}`,
        `in vec3 vU,vN,vR,vC,vF;in float vA;uniform sampler2D tn,tD;
        void main(){vec3 v=normalize(vR),N=normalize(vN);float s=vU.y,c=abs(dot(N,v)),t=uTime*2.2,n=texture(tn,vec2(vU.x*2.,s*.20-t*.8+vU.z)).r*.62+texture(tn,vec2(vU.x*5.,s*.26-t*1.3+vU.z*3.1)).g*.38,g=texture(tn,vec2(vU.x,vU.z*1.7+uTime*.35)).g;
          float q=n*.65+g*.35,th=smoothstep(.0,.55,s)*(1.-smoothstep(.10+.70*q,.62+.52*q,s))*(.10+2.2*n*n)*(.30+1.5*smoothstep(.30,.72,g)),a=1.-exp(-vA*th*.20/(c+.24));if(a<.004)discard;
          float D=texelFetch(tD,ivec2(gl_FragCoord.xy),0).a;if(!(D>=1.&&D<1.0001))a*=smoothstep(0.,1.6,exp2(fract(min(D,2.9999))*20.)-1.-length(vR));
          float w=.5+.5*dot(N,uSun);o=vec4((vC*(.26+.52*w)*(.75+.4*n)+vF*.85)*a,a);}`, { tD: this.tD }, { side: T.DoubleSide }), 9); this.cone.frustumCulled = false; this.cone.matrixAutoUpdate = false; this.cone.renderOrder = 9; }
    // ---- the hoop of mist that bursts off when a jet goes through: five thin rings one behind the other, torn by noise. it opens, rides along for a moment, and then falls back over whoever flies behind
    { const h = new T.InstancedBufferGeometry(), n = 72, P = [], I = [], Y = [-1, -.4, .4, 1]; for (let i = 0; i <= n; i++) for (const y of Y) P.push(i / n, y, 0); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const p = i * 4 + j; I.push(p, p + 1, p + 5, p, p + 5, p + 4); } h.setAttribute('position', new T.Float32BufferAttribute(P, 3)); h.setIndex(I); this.hA = {}; for (const k of ['iP', 'iQ', 'iR']) { this.hA[k] = new T.InstancedBufferAttribute(new Float32Array(30 * 4), 4).setUsage(T.DynamicDrawUsage); h.setAttribute(k, this.hA[k]); }
      this.hoop = new T.Mesh(h, M(`in vec4 iP,iQ,iR;out vec3 vU,vC,vF;out float vA;flat out float fT;vec3 rot(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
        void main(){float a=position.x*6.2831853,y=position.y,r=iR.x+y*iR.y;vec3 p=iP.xyz-uCam+rot(iQ,vec3(cos(a)*r,sin(a)*r,iR.z-y*iR.y*.35));gl_Position=uVP*vec4(p,1.);float d=length(p),T=fract(iR.w)*2.;vec3 v=p/max(d,1e-3);vU=vec3(position.x,y,floor(iR.w)*.137);fT=T;vA=fract(iP.w)*smoothstep(3.,24.,d)*veil(p);
          vec3 q=exp(-airTo(p,d)*uFogT);vC=(uSunC/PI*(floor(iP.w)*.1)*(.75+2.*pow(max(dot(v,uSun),0.),7.))+sky9(vec3(0.,1.,0.))*.95)*q;vF=inAir(p,d)*(1.-q);}`,
        `in vec3 vU,vC,vF;in float vA;flat in float fT;uniform sampler2D tn;
        void main(){float y=vU.y,x=y*.5+.5,n=texture(tn,vec2(vU.x*4.,y*.07+vU.z+fT*.08)).r*.6+texture(tn,vec2(vU.x*13.,y*.14+vU.z*2.3-fT*.15)).g*.4,g=texture(tn,vec2(vU.x,vU.z*1.3+fT*.1)).g;
          float f=smoothstep(1.,.90,x)*(.34*smoothstep(.82,.95,x)*(.3+n)+pow(x,2.4)*smoothstep(.34+.24*fT,.82+.14*fT,n+.12*x)*1.1)*(.25+1.35*smoothstep(.28,.70,g)),a=min(vA*f*1.3,.9);if(a<.004)discard;o=vec4((vC*(.46+.6*n)+vF*.9)*a,a);}`, {}, { side: T.DoubleSide }), 9); this.hoop.frustumCulled = false; this.hoop.matrixAutoUpdate = false; this.hoop.renderOrder = 9; this.hoops = []; }
    // ---- spray: a sheet of torn water on either side of a jet that skims a river or a lake. it stands where it was thrown up while the jet runs on
    this.sheet = new List(64, { iA: 4, iB: 4, iN: 4, iC: 4, iS: 2 }, M(`in vec4 iA,iB,iN,iC;in vec2 iS;out vec4 vU;out vec3 vC,vF;out float vH;
      ${LAMP_GLSL}void main(){float e=position.x*.5+.5,v=position.y*.5+.5,H=mix(iN.z,iN.w,e);vH=v*H;vec3 p=mix(iA.xyz,iB.xyz,e)+vec3(iN.x*.7,1.,iN.y*.7)*(v*H-.25)-uCam;gl_Position=uVP*vec4(p,1.);float d=length(p);vU=vec4(mix(iC.z,iC.w,e),v,iS.x,mix(iC.x,iC.y,e)*smoothstep(2.,16.,d)*veil(p));
        vec3 q=exp(-airTo(p,d)*uFogT);vC=uSunC/PI*iS.y*(.55+2.4*pow(max(dot(p/max(d,1e-3),uSun),0.),6.))*q;vF=sky9(vec3(0.,1.,0.))*.95;for(int i=0;i<lampN;i++){vec3 g=lampP[i].xyz-uCam-p;float z=dot(g,g),f=1.-z*lampP[i].w;if(f>0.)vF+=lampC[i].rgb*(f*f/(z+lampC[i].w))*.17;}vF=vF*q+inAir(p,d)*(1.-q);}`, `in vec4 vU;in vec3 vC,vF;in float vH;uniform sampler2D tn;
      void main(){float x=vU.x,v=vU.y,n=texture(tn,vec2(x/84.,vU.z)).r*.6+texture(tn,vec2(x/24.,vU.z*3.1)).g*.4,w=v/(.24+1.15*smoothstep(.30,.68,n)),f=texture(tn,vec2(x+vH*.45,vH*.8)/48.+vU.z*1.7).r*.55+texture(tn,vec2(x+vH*.7,vH*.7)/12.+vU.z).g*.45,
        a=clamp(vU.w*smoothstep(.20+.34*w,.50+.40*w,f)*smoothstep(1.,.25,w)*smoothstep(0.,.16,v+.25*f*v)*1.35,0.,.96);if(a<.004)discard;o=vec4((vC*(.5+.8*f)+vF*.9)*a,a);}`, {}, { side: T.DoubleSide }), 9);
    fx.g.add(this.sheet.m); fx.mats.push(this.sheet.m.material);
    fx.g.add(this.band.m, this.cone, this.hoop); fx.mats.push(this.band.m.material, this.cone.material, this.hoop.material); this.begin();
  }
  // a jet goes through. R: how far across the hoop opens
  burst(k, R, ahead = 0) { this.hoops.push({ p: k.p.clone().addScaledVector(k.fly.vh, ahead), q: k.q.clone(), v: k.fly.b.v.clone(), f: k.fly.vh.clone(), R, t: 0, len: .95, s: Math.random() * 40 | 0 }); if (this.hoops.length > 6) this.hoops.shift(); }
  step(dt, lit) { this.lit = lit; for (let i = this.hoops.length - 1; i >= 0; i--) { const h = this.hoops[i]; h.t += dt; if (h.t > h.len) { this.hoops.splice(i, 1); continue; } const s = h.v.length(), slow = Math.exp(-6.5 * h.t * h.t * (1 + h.t)); h.p.addScaledVector(h.f, s * slow * dt); } }
  shift(dx, dz, all) { for (const h of this.hoops) { h.p.x += dx; h.p.z += dz; } for (const k of all || []) if (k.drag) for (const L of k.drag) for (const q of L) { q.x += dx; q.z += dz; } }
  clear() { this.hoops.length = 0; }
  begin() { this.band.begin(); this.sheet.begin(); this.nc = 0; this.nj = 0; }
  // remember where each nozzle has been. at: the nozzles, now. on: how hard the engine burns. now: the time
  drag(k, at, r, on, now, col, near) {
    const S = k.drag || (k.drag = []); let any = false; for (let i = 0; i < at.length; i++) {
      const L = S[i] || (S[i] = []), p = at[i]; while (L.length && now - L[L.length - 1].t > AGE) L.pop(); const h = L[0], gap = h ? Math.hypot(p.x - h.x, p.y - h.y, p.z - h.z) : 1e9; if (gap > 400) L.length = 0; if (on > .04 && gap > 5) { L.unshift({ x: p.x, y: p.y, z: p.z, t: now, s: h && gap < 400 ? h.s + gap : Math.random() * 90, b: on }); if (L.length > HOPS) L.pop(); } if (L.length) any = true; }
    if (!any || this.nj >= JETS_AT_ONCE) return; this.nj++; const A = this.band;
    for (let i = 0; i < at.length; i++) { const L = S[i], n = L.length; if (!n) continue; const p = at[i]; let x0 = p.x, y0 = p.y, z0 = p.z, s0 = L[0].s + Math.hypot(p.x - L[0].x, p.y - L[0].y, p.z - L[0].z), u0 = on > .04 ? 0 : sat((now - L[0].t) / AGE), b0 = on > .04 ? on : L[0].b; const dir = j => { const q = j > 0 ? L[j - 1] : p, w = L[Math.min(j + 1, n - 1)]; a.set(w.x - q.x, w.y - q.y, w.z - q.z); return a.lengthSq() > 1e-6 ? a.normalize() : a.copy(near); }; a.set(L[0].x - p.x, L[0].y - p.y, L[0].z - p.z); if (a.lengthSq() < .01) a.copy(near); a.normalize(); let tx = a.x, ty = a.y, tz = a.z;
      for (let j = on > .04 ? 0 : 1; j < n; j++) { const q = L[j], d = dir(j), u1 = sat((now - q.t) / AGE); A.put({ iA: [x0, y0, z0, u0], iB: [q.x, q.y, q.z, u1], iTa: [tx, ty, tz, s0], iTb: [d.x, d.y, d.z, q.s], iW: [r, b0 * b0, q.b * q.b, i * .37 + k.seed], iC: [col[0], col[1], col[2], 1] }); x0 = q.x; y0 = q.y; z0 = q.z; s0 = q.s; u0 = u1; b0 = q.b; tx = d.x; ty = d.y; tz = d.z; } }
  }
  // low over water. W: what the water has to know of this jet, land: how high the water stands, eye: you follow this jet with your eyes, from behind (1) or from its own seat (2). then the front runs out ahead of it, because the water right below is hidden from you
  skim(k, W, i, land, dt, eye) {
    const F = k.fly, S = k.skim || (k.skim = { k: 0, D: Math.random() * 999, c: 0, x: 0, z: 0 }), y = land.top(k.p.x, k.p.z), h = Math.max(1, k.p.y - y), wet = y > F.gnd + .5, l = Math.hypot(F.vh.x, F.vh.z) || 1, x = F.vh.x / l, z = F.vh.z / l;
    S.k = damp(S.k, wet ? smooth(95, 16, h) * sat((F.sp - 90) / 110) : 0, 7, dt); S.D = (S.D + F.sp * dt) % 4704; if (dt > 0) S.c = damp(S.c, (S.x * z - S.z * x) / dt / Math.max(F.sp, 60), 3, dt); S.x = x; S.z = z;
    const lead = eye > 1 ? clamp(7 * h, 40, 150) : eye ? clamp(3.5 * (h + 6.8) - 28, 12, 120) : h * .4; W[i * 2].set(x, z, lead, S.k); W[i * 2 + 1].set(S.c, h, S.D, F.boost); const up = S.k * smooth(52, 9, h) * (1 + .4 * F.boost) * (eye > 1 ? 1.3 : 1); if (up < .03 || k.dist > 2200) return;
    // the sheets follow the front that the water's shader draws
    const far = eye ? lead + 70 : 320, N = 15, sun = this.lit ? this.lit(b.set(k.p.x, y + 3, k.p.z)) : 1, at = u => { const q = u / (1 + u / 260); return .30 * Math.sqrt(q * q + 2 * q * (h * 1.3 + 10)); };
    for (const s of [1, -1]) { let u0 = 0, x0 = 0, z0 = 0, h0 = 0, a0 = 0; for (let j = 0; j <= N; j++) { const u = far * Math.pow(j / N, 1.5) + .5, q = lead - u, bk = Math.max(-q, 0), g = at(u) * s + S.c * bk * bk * .5, X = k.p.x + x * q - z * g, Z = k.p.z + z * q + x * g, H = up * (1.5 + 14 * (1 - Math.exp(-u / 55))), A = sat(up * 1.7) * Math.min(1, u / 9) * Math.exp(-u / (eye ? 190 : 130)) * (1 - j / N) ** .5 * (land.at(X, Z) < y ? 1 : 0);
        if (j) this.sheet.put({ iA: [x0, y, z0, u0], iB: [X, y, Z, u], iN: [-z * s, x * s, h0, H], iC: [a0, A, S.D + lead - u0, S.D + q], iS: [k.seed + s * .31, sun] }); u0 = u; x0 = X; z0 = Z; h0 = H; a0 = A; } }
  }
  // w: how thick the mist. M: the measurements of the jet. sun: how much sun it gets
  wrap(k, w, M, sun) {
    if (this.nc > 14 || w < .02) return; const A = this.cA, q = k.q, p = k.p, L = M.L, x = Math.max(M.tips[0][0], 5), g = 1 + .30 * (k.bang > 0 ? 1 - k.bang : 0), z0 = -L * .10, z1 = Math.min(M.tips[0][2] + 1.5, L * .36), put = (a, b, r0, r1, y, d, s) => { const i = this.nc++; A.iP.array.set([p.x, p.y, p.z, d * w], i * 4); A.iQ.array.set([q.x, q.y, q.z, q.w], i * 4); A.iR.array.set([a, b, r0, r1], i * 4); A.iS.array.set([k.seed * 7 + s, y, sun, 0], i * 4); };
    put(z0, z1, 1.0, x * 1.12 * g, 0, 1, 0); put(z0 + .5, z1 + .7, .9, x * .97 * g, 0, .8, .37); put(z0 + 1.1, z1 + 1.2, .8, x * .80 * g, 0, .6, .71); put(M.eye[2] - 1.5, M.eye[2] + 1.9, .35, 2.0, .15, .75, .19);
  }
  end(gfx) { this.sheet.end(); this.band.end(); const n = this.nc; this.cone.geometry.instanceCount = n; this.cone.visible = n > 0 && !!gfx; if (n && gfx) { this.tD.value = gfx.scene.texture; for (const k in this.cA) this.cA[k].needsUpdate = true; }
    let m = 0; const H = this.hA; for (const h of this.hoops) { const u = h.t / h.len, R = h.R * (.42 + .58 * (1 - Math.exp(-7 * h.t)) + .55 * h.t), w = h.R * (.16 + .34 * u), al = .46 * Math.min(1, h.t * 24) * Math.pow(1 - u, 1.3), sun = Math.floor(10 * (this.lit ? this.lit(h.p) : 1)); for (let j = 0; j < 3; j++) { const c = (j - 1) / 1.35, y = Math.sqrt(1 - c * c * .7); H.iP.array.set([h.p.x, h.p.y, h.p.z, sun + Math.min(.98, al * (.5 + .5 * y))], m * 4); H.iQ.array.set([h.q.x, h.q.y, h.q.z, h.q.w], m * 4); H.iR.array.set([R - w * (1 - y) * .5, w * y, c * w * .8, (h.s + j * 3) + Math.min(.49, u * .5)], m * 4); m++; } } this.hoop.geometry.instanceCount = m; this.hoop.visible = m > 0; if (m) for (const k in H) H[k].needsUpdate = true; }
  // how much the air mists over at this speed: from just below the speed of sound to just above it
  static mist(m) { return smooth(.93, .995, m) * (1 - smooth(1.02, 1.10, m)); }
}
