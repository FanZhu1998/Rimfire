// Smoke and fire with real depth. Every breath of it is a ball of gas: a look into it walks through the gas step by step, finds it thick here and torn there,
// lit by the sun as far as the gas in front lets it through, by the sky, by fires close by, and by the fire inside it. Worked out at half size and laid over the picture with regard to what stands in front
import * as T from '../lib/three.module.min.js';
import { AIR, AIR_GLSL, LAMPU, LAMP_GLSL } from './air.js';
import { noiseBox } from './clouds.js';
import { clamp, sat, mix, rnd } from './util.js';
const V = () => new T.Vector3(), over = { transparent: true, depthWrite: false, depthTest: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor };
const FAR = /* glsl */`float far(float a){return a>=1.&&a<1.0001?1e9:exp2(fract(min(a,2.9999))*20.)-1.;}`;
export class Smoke {
  constructor(fx, q) {
    this.fx = fx; this.q = q; this.max = q.volumes || 90; this.L = []; this.old = []; this.size = q.smokeRes || 2; this.any = false;
    const g = (this.geo = new T.InstancedBufferGeometry()), box = new T.BoxGeometry(2, 2, 2); g.index = box.index; g.setAttribute('position', box.attributes.position); this.at = {}; for (const k of ['iP', 'iN', 'iC', 'iE', 'iS']) { const a = (this.at[k] = new T.InstancedBufferAttribute(new Float32Array(this.max * 4), 4).setUsage(T.DynamicDrawUsage)); g.setAttribute(k, a); } g.instanceCount = 0;
    // iP: where, how big. iN: which bit of noise it is cut from, how finely. iC: colour, how thick. iE: how hot, how torn, sun on the near side and on the far side of it. iS: light from fires next to it, and how far it has faded
    this.u = { ...AIR, ...LAMPU, uVP: fx.U.uVP, tVa: fx.U.tVa, tVb: fx.U.tVb, tF: { value: null }, tN: { value: null }, uK: { value: this.size }, uJ: { value: 0 } };
    this.mat = new T.ShaderMaterial({
      glslVersion: T.GLSL3, uniforms: this.u, side: T.BackSide, ...over, defines: { STEPS: q.smokeSteps || 9, FINE: q.smokeFine ?? 1 },
      vertexShader: /* glsl */`precision highp float;in vec4 iP,iN,iC,iE,iS;uniform mat4 uVP;uniform sampler2D tVa,tVb;out vec3 vP;flat out vec4 fP,fN,fC,fE,fS;flat out vec3 fQ,fA,fU,fD,fL;${AIR_GLSL}${LAMP_GLSL}
        void main(){vec3 c=iP.xyz,p=c+position*iP.w*1.02;vP=p;gl_Position=uVP*vec4(p,1.);fP=iP;fN=iN;fC=iC;fE=iE;fS=iS;float d=length(c);fQ=exp(-airTo(c,d)*uFogT);fA=inAir(c,d)*(1.-fQ);fU=sky9(vec3(0.,1.,0.));fD=sky9(vec3(0.,-1.,0.));fL=lamps(c,vec3(0.,1.,0.),1.);
          vec4 q=uVP*vec4(c,1.);if(q.w>0.){vec2 u=clamp(q.xy/q.w*.5+.5,0.,1.);float a=textureLod(tVa,u,0.).a,z=exp2(textureLod(tVb,u,0.).x*20.)-1.;fS.w*=mix(1.,a,smoothstep(z*.55,z*1.05,d));}}`,
      fragmentShader: /* glsl */`precision highp float;precision highp int;precision highp sampler2D;precision mediump sampler3D;layout(location=0) out highp vec4 o;in vec3 vP;flat in vec4 fP,fN,fC,fE,fS;flat in vec3 fQ,fA,fU,fD,fL;uniform sampler2D tF;uniform sampler3D tN;uniform float uK,uJ;${AIR_GLSL}${FAR}
        // how thick the gas is at a point of the ball: solid at heart, billowing at the rim, and torn open as it ages
        float hull(vec3 q,vec3 bend,out float r0){r0=length(q);q+=bend;return 1.-dot(q,q)-fE.y;}
        vec3 flame(float t){return pow(t,1.9)*(1.+t*1.5)*8.*vec3(1.,mix(.13,.56,smoothstep(.05,1.0,t)),mix(.006,.24,smoothstep(.30,1.3,t)));}
        void main(){vec3 d=normalize(vP);float R=fP.w,b=dot(d,fP.xyz),h=b*b-dot(fP.xyz,fP.xyz)+R*R;if(h<=0.)discard;h=sqrt(h);float t0=max(b-h,.8),t1=min(b+h,far(texelFetch(tF,ivec2(gl_FragCoord.xy*uK),0).a));if(t1<=t0)discard;
          const float N=float(STEPS);float dt=(t1-t0)/N,j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uJ),k=fC.w/R,Tr=1.,mu=dot(d,uSun);vec3 L=vec3(0.);
          // big slow swells push the ball out of shape
          vec3 qa=(d*t0-fP.xyz)/R,qb=(d*t1-fP.xyz)/R,ba=(textureLod(tN,qa*.13+fN.zxy,1.).rgb-.5)*1.05,bb=(textureLod(tN,qb*.13+fN.zxy,1.).rgb-.5)*1.05;
          // smoke throws light on ahead, and a little of it back. the paler it is, the more light wanders through it before it is lost
          float alb=max(fC.r,max(fC.g,fC.b)),ph=mix(.62,1.,.5+.5*mu)+mix(.45,1.5,clamp(alb*1.6,0.,1.))*pow(max(mu,0.),8.),wander=(.10+.55*alb*alb)*.55;
          for(int i=0;i<STEPS;i++){float g=float(i)+j,t=t0+g*dt,r;vec3 q=(d*t-fP.xyz)/R,bend=mix(ba,bb,g/N),w=q*fN.w+fN.xyz;float H=hull(q,bend,r);if(H<-.95)continue;
            float n0=textureLod(tN,w,0.).r,n=n0*.62+textureLod(tN,w*2.63+.37,0.).g*.38;
            #if FINE
            n+=(textureLod(tN,w*6.1+.71,.3).g-.5)*.22;
            #endif
            float s=(H+(n-.50)*1.95)*smoothstep(1.,.74,r);if(s<=.01)continue;float e=smoothstep(0.,.55,s)*k*smoothstep(3.,26.,t)*dt,a=1.-exp(-e);
            // shade: what gas lies towards the sun, and which side of its own little billow this is
            float r2,n2=textureLod(tN,w+uSun*.38*fN.w,1.).r,s2=(hull(q+uSun*.38,bend,r2)+(n2-.50)*1.5),sh=exp(-max(s2,0.)*fC.w*.50),n3=textureLod(tN,w*2.63+.37+uSun*.055,0.).g,side=dot(q,uSun)*.5+.5;
            sh=mix(sh,1.,wander)*clamp(.80+(n-.5)*1.1+((n-n0*.62)/.38-n3)*1.4,.25,1.7);
            float nook=clamp(.35+1.15*(1.-s*.75)*(.45+n),0.,1.15);
            vec3 c=fC.rgb*(uSunC/PI*mix(fE.w,fE.z,side)*sh*ph*1.25+mix(fD*1.1,fU,q.y*.5+.5)*nook+fS.rgb*nook*(.4+n)+fL/(1.+max(fL.r,1e-3)*(.12+1.8*alb))*.11);
            // the fire inside shows where the soot is thin
            float heat=fE.x*1.62-r*.62-(1.-n)*1.62+min(fE.x,.35)*.25;if(heat>0.)c+=flame(min(heat,1.35));
            L+=Tr*a*c;Tr*=1.-a;if(Tr<.01)break;}
          float al=(1.-Tr)*fS.w;if(al<.002)discard;o=vec4((L*fQ+fA*(1.-Tr))*fS.w,al);}`
    });
    this.mesh = new T.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.scene = new T.Scene(); this.scene.matrixWorldAutoUpdate = false; this.scene.add(this.mesh); noiseBox().then(t => (this.u.tN.value = t));
    // laid over the picture: where the edge of something in front runs through, each point takes the half-size points that lie at its own distance
    this.lu = { tA: { value: null }, tF: this.u.tF, uK: this.u.uK, uB: { value: new T.Vector4(-1, -1, 1, 1) } }; const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3)); lg.setIndex([0, 1, 2, 0, 2, 3]);
    this.lay = new T.Mesh(lg, new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: this.lu, transparent: true, depthWrite: false, depthTest: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, vertexShader: 'uniform vec4 uB;void main(){gl_Position=vec4(mix(uB.xy,uB.zw,position.xy),0.,1.);}', fragmentShader: /* glsl */`precision highp float;precision highp int;precision highp sampler2D;layout(location=0) out highp vec4 o;uniform sampler2D tA,tF;uniform float uK;
      void main(){vec2 p=gl_FragCoord.xy/uK-.5;ivec2 i=ivec2(floor(p)),m=textureSize(tA,0)-1,M=textureSize(tF,0)-1;vec2 f=p-vec2(i);float z=min(fract(min(texelFetch(tF,ivec2(gl_FragCoord.xy),0).a,2.9999)),.9999);vec4 s=vec4(0.);float w=1e-5;
        for(int k=0;k<4;k++){ivec2 e=ivec2(k&1,k>>1),q=clamp(i+e,ivec2(0),m);float g=(e.x==1?f.x:1.-f.x)*(e.y==1?f.y:1.-f.y)+.02,y=fract(min(texelFetch(tF,min(ivec2((vec2(q)+.5)*uK),M),0).a,2.9999));float v=g/(.004+abs(y-z));s+=texelFetch(tA,q,0)*v;w+=v;}
        s/=w;if(s.a<.002)discard;o=s;}` })); this.lay.frustumCulled = false; this.lay.matrixAutoUpdate = false; this.lay.renderOrder = 8; this.lay.visible = false;
    // each point began its walk a little farther on than its neighbour. nine neighbours together know better than one, as long as they look at the same distance
    this.tu = { tA: { value: null }, tF: this.u.tF, uK: this.u.uK, uB: this.lu.uB, uT: { value: this.size > 2 ? 1 : .4 } }; const tm = new T.Mesh(lg, new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: this.tu, depthWrite: false, depthTest: false, blending: T.NoBlending, vertexShader: 'uniform vec4 uB;void main(){gl_Position=vec4(mix(uB.xy,uB.zw,position.xy),0.,1.);}', fragmentShader: /* glsl */`precision highp float;precision highp int;precision highp sampler2D;layout(location=0) out highp vec4 o;uniform sampler2D tA,tF;uniform float uK,uT;
      float D(ivec2 q){return fract(min(texelFetch(tF,min(ivec2((vec2(q)+.5)*uK),textureSize(tF,0)-1),0).a,2.9999));}
      void main(){ivec2 i=ivec2(gl_FragCoord.xy),m=textureSize(tA,0)-1;float z=D(i),w=0.;vec4 s=vec4(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec2 q=clamp(i+ivec2(x,y),ivec2(0),m);float v=(x==0&&y==0?1.:uT)/(.008+abs(D(q)-z));s+=texelFetch(tA,q,0)*v;w+=v;}o=s/w;}` })); tm.frustumCulled = false; tm.matrixAutoUpdate = false; this.tidy = new T.Scene(); this.tidy.matrixWorldAutoUpdate = false; this.tidy.add(tm);
  }
  // a new breath of gas. r0, r1: how big at first and at last. col: its colour. den: how thick. o.heat: fire inside, o.cool: how fast that dies, o.rise: how fast it climbs, o.wait: seconds until it shows, o.lean: how much more the wind takes hold of it as it climbs
  put(p, v, life, r0, r1, col, den, o = {}) {
    if (this.L.length >= this.max) { let w = -1, k = 0; for (let i = 0; i < this.L.length; i++) { const b = this.L[i], f = b.t / b.life; if (f > k) { k = f; w = i; } } if (k < .35 && !o.must) return null; this.old.push(this.L.splice(w, 1)[0]); }
    const b = this.old.pop() || { p: V(), v: V(), c: [0, 0, 0] }; b.p.copy(p); b.v.copy(v); b.life = life; b.r0 = r0; b.r1 = r1; b.c[0] = col[0]; b.c[1] = col[1]; b.c[2] = col[2]; b.den = den; b.t = -(o.wait || 0); b.heat = o.heat || 0; b.cool = o.cool ?? 1.6; b.drag = o.drag ?? 1.2; b.rise = o.rise ?? 1.2; b.ease = o.ease ?? 2.4; b.fine = o.fine ?? .30; b.tear = o.tear ?? .55; b.nx = Math.random(); b.ny = Math.random(); b.nz = Math.random(); b.sw = rnd(-1, 1); b.fade = o.fade ?? .22; b.sun = -1; b.at = Math.random() * .2; b.lean = o.lean || 0; b.s0 = b.s1 = 1; b.lit = 0; this.L.push(b); return b;
  }
  step(dt) {
    if (dt <= 0) return; const L = this.L; for (let i = L.length - 1; i >= 0; i--) {
      const b = L[i]; b.t += dt; if (b.t > b.life) { L[i] = L[L.length - 1]; L.pop(); this.old.push(b); continue; } if (b.t < 0) continue; const k = Math.exp(-b.drag * dt); b.v.x *= k; b.v.y *= k; b.v.z *= k; b.heat *= Math.exp(-b.cool * dt * (b.t < .12 ? .3 : 1)); b.p.x += (b.v.x + 1.6 + b.lean * b.t) * dt; b.p.y += (b.v.y + b.rise * (1 + b.heat * 5)) * dt; b.p.z += (b.v.z + .6 + b.lean * .45 * b.t) * dt;
    }
  }
  shift(dx, dz) { for (const b of this.L) { b.p.x += dx; b.p.z += dz; } }
  clear() { while (this.L.length) this.old.push(this.L.pop()); }
  // put them in order, the farthest first, and let them shade and light each other
  see(cam, dt) {
    const C = AIR.uCam.value, S = AIR.uSun.value, L = this.L, e = this.fx.U.uVP.value.elements, D = []; let x0 = 9, y0 = 9, x1 = -9, y1 = -9; for (const b of L) {
      if (b.t < 0) continue; b.x = b.p.x - C.x; b.y = b.p.y - C.y; b.z = b.p.z - C.z; const k = b.t / b.life, q = 1 - Math.pow(1 - k, b.ease); b.R = b.r0 + (b.r1 - b.r0) * q; b.D = Math.sqrt(b.x * b.x + b.y * b.y + b.z * b.z); b.k = k; const w = e[3] * b.x + e[7] * b.y + e[11] * b.z + e[15], r = b.R * 1.03; b.seen = w > -r; if (!b.seen) continue;
      // which part of the picture it touches
      if (w < r * 1.5) { x0 = y0 = -1; x1 = y1 = 1; } else { const X = (e[0] * b.x + e[4] * b.y + e[8] * b.z + e[12]) / w, Y = (e[1] * b.x + e[5] * b.y + e[9] * b.z + e[13]) / w, n = r / (w - r), rx = n * Math.hypot(e[0], e[4], e[8]), ry = n * Math.hypot(e[1], e[5], e[9]); if (X + rx < -1 || X - rx > 1 || Y + ry < -1 || Y - ry > 1) { b.seen = false; continue; } x0 = Math.min(x0, X - rx); x1 = Math.max(x1, X + rx); y0 = Math.min(y0, Y - ry); y1 = Math.max(y1, Y + ry); } D.push(b);
    }
    this.any = D.length > 0; this.lay.visible = this.any; this.geo.instanceCount = D.length; if (!this.any) return; this.lu.uB.value.set(clamp(x0, -1, 1), clamp(y0, -1, 1), clamp(x1, -1, 1), clamp(y1, -1, 1)); D.sort((a, b) => b.D - a.D);
    const A = this.at, n = D.length; for (let i = 0; i < n; i++) {
      const b = D[i]; let near = 0, far = 0, fr = 0; // gas between it and the sun, for the side that faces the sun and the one that does not; and fire next to it
      for (const c of L) { if (c === b || c.t < 0) continue; const dx = c.p.x - b.p.x, dy = c.p.y - b.p.y, dz = c.p.z - b.p.z, q = dx * dx + dy * dy + dz * dz, R = c.R || c.r0; if (c.heat > .28) fr += (c.heat - .28) * 1.35 * R * R / (q + R * R * .8); const al = dx * S.x + dy * S.y + dz * S.z; if (al < -b.R) continue; const m = q - al * al, R2 = R * R; if (m > R2) continue; const h = Math.sqrt(R2 - m), th = c.den / R * (1 - .75 * (c.k || 0)) * .52; near += th * Math.max(0, Math.min(2 * h, al + h - b.R * .6)); far += th * Math.max(0, Math.min(2 * h, al + h + b.R * .5)); }
      if (b.sun < 0 || (b.at -= dt) < 0) { b.at = .22 + Math.random() * .1; b.sun = this.fx.lit(b.p); if (b.t < .3) b.lit = b.sun; } b.lit += (b.sun - b.lit) * Math.min(1, dt * 5); const f = 1 - Math.exp(-dt * 9), s0 = Math.exp(-near) * b.lit, s1 = Math.exp(-far - b.den * .34) * b.lit; if (b.t < .1) { b.s0 = s0; b.s1 = s1; } else { b.s0 += (s0 - b.s0) * f; b.s1 += (s1 - b.s1) * f; }
      const o = i * 4, u = b.t * .045, k = b.k, age = b.tear * Math.pow(k, 1.35) * 1.75 - .16 + (b.t < .25 ? (.25 - b.t) * .8 : 0), fade = sat(b.t / .10) * sat((b.D / b.R - .30) * 1.5) * (1 - Math.pow(sat((k - (1 - b.fade)) / b.fade), 2)); fr = Math.min(fr, 2.2);
      A.iP.array.set([b.x, b.y, b.z, b.R], o); A.iN.array.set([b.nx + b.sw * u * .4, b.ny - u, b.nz + b.sw * u * .3, b.fine], o); A.iC.array.set([b.c[0], b.c[1], b.c[2], b.den * (1 - .5 * k)], o); A.iE.array.set([b.heat, age, b.s0, b.s1], o); A.iS.array.set([fr * 2.4, fr * .70, fr * .13, fade], o);
    }
    for (const k in A) { A[k].clearUpdateRanges(); A[k].addUpdateRange(0, n * 4); A[k].needsUpdate = true; }
  }
  // far: the picture that knows how far everything is
  draw(gfx, cam, far, J) {
    if (!this.any || !this.u.tN.value) { this.lay.visible = false; return; } const w = Math.max(8, Math.ceil(gfx.W / this.size)), h = Math.max(8, Math.ceil(gfx.H / this.size)); if (!this.rt || this.rt.width !== w || this.rt.height !== h) { if (this.rt) { this.rt.dispose(); this.rt2.dispose(); } const o = { minFilter: T.NearestFilter, magFilter: T.NearestFilter }; this.rt = gfx.rt(w, h, o); this.rt2 = gfx.rt(w, h, o); }
    const r = gfx.r; this.u.tF.value = far; this.u.uJ.value = J; this.tu.tA.value = this.rt.texture; this.lu.tA.value = this.rt2.texture; r.setRenderTarget(this.rt); r.setClearColor(0, 0); r.clear(true, false, false); r.render(this.scene, cam); r.setRenderTarget(this.rt2); r.clear(true, false, false); r.render(this.tidy, cam); r.setClearColor(0, 1);
  }
}
