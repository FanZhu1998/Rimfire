// The picture: light gathered in high range, then shafts, motion blur, bloom, the lens and the grade, all brought together in one last pass
import * as T from '../lib/three.module.min.js';
import { AIR, AIR_GLSL } from './air.js';
import { clamp, mix } from './util.js';
import { Sky } from './clouds.js';
import { Mirror } from './mirror.js';
import { Smear, Eye, Grade, Streak, FILM_GLSL } from './film.js';
const V2 = (x = 0, y = 0) => new T.Vector2(x, y), V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const FS = 'out vec2 vU;void main(){vU=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
export class Gfx {
  constructor(canvas, q) {
    this.q = q; const r = this.r = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    r.autoClear = false; r.toneMapping = T.NoToneMapping; r.outputColorSpace = T.LinearSRGBColorSpace; r.info.autoReset = false; r.debug.checkShaderErrors = !!q.debug; r.shadowMap.enabled = q.shadows; r.shadowMap.type = T.PCFShadowMap; r.shadowMap.autoUpdate = false; r.sortObjects = true;
    const gl = r.getContext(); this.half = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')); this.type = this.half ? T.HalfFloatType : T.UnsignedByteType;
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this.tri = new T.Mesh(g, null); this.tri.frustumCulled = false; this.ps = new T.Scene(); this.ps.add(this.tri); this.ps.matrixAutoUpdate = false; this.pc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    if (!this.half) q.blur = 0; this.sky = new Sky(q, this.type); this.mirror = new Mirror(q, this.type); this.smear = new Smear(q, this.type); this.eye = new Eye(q, this.type); this.film = new Grade(this.type); this.streak = new Streak(q, this.type); this.one = Object.assign(new T.DataTexture(new Float32Array([1, 1, 1, 1]), 1, 1, T.RGBAFormat, T.FloatType), { needsUpdate: true }); this.none = Object.assign(new T.DataTexture(new Uint8Array(4), 1, 1), { needsUpdate: true }); this.scale = 1; this.W = this.H = 0; this.prev = { p: V3(), m: new T.Matrix4(), ok: false }; this.m1 = new T.Matrix4(); this.m2 = new T.Matrix4(); this.shock = Array.from({ length: 3 }, () => new T.Vector4(0, 0, 0, 0)); this.heat = [new T.Vector4(), new T.Vector4()];
    const M = (f, u, x = {}) => new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: FS, fragmentShader: 'precision highp float;in vec2 vU;layout(location=0) out highp vec4 o;' + f, uniforms: u, depthTest: false, depthWrite: false, ...x });
    // the first step down keeps only what outshines the picture
    this.mPre = M(`uniform sampler2D t,tE;uniform vec2 px;uniform vec3 k;vec3 g(vec2 a){vec3 c=min(textureLod(t,vU+a*px,0.).rgb,vec3(120.))*k.z*texelFetch(tE,ivec2(0),0).r;float l=max(c.r,max(c.g,c.b));float s=clamp(l-k.x+k.y,0.,2.*k.y);s=s*s/(4.*k.y+1e-4);return c*(max(s,l-k.x)/max(l,1e-4));}void main(){vec3 a=g(vec2(-1.,-1.)),b=g(vec2(1.,-1.)),c=g(vec2(-1.,1.)),d=g(vec2(1.,1.));vec4 w=1./(1.+vec4(max(a.r,max(a.g,a.b)),max(b.r,max(b.g,b.b)),max(c.r,max(c.g,c.b)),max(d.r,max(d.g,d.b))));o=vec4((a*w.x+b*w.y+c*w.z+d*w.w)/dot(w,vec4(1.)),1.);}`, { t: { value: null }, tE: { value: this.one }, px: { value: V2() }, k: { value: V3(1.15, .5, 1) } });
    this.mDown = M(`uniform sampler2D t;uniform vec2 px;void main(){vec3 c=textureLod(t,vU,0.).rgb*4.;c+=textureLod(t,vU+px*vec2(-1.,-1.),0.).rgb+textureLod(t,vU+px*vec2(1.,-1.),0.).rgb+textureLod(t,vU+px*vec2(-1.,1.),0.).rgb+textureLod(t,vU+px*vec2(1.,1.),0.).rgb;o=vec4(c/8.,1.);}`, { t: { value: null }, px: { value: V2() } });
    this.mUp = M(`uniform sampler2D t;uniform vec2 px;uniform float k;void main(){vec3 c=textureLod(t,vU+px*vec2(-2.,0.),0.).rgb+textureLod(t,vU+px*vec2(2.,0.),0.).rgb+textureLod(t,vU+px*vec2(0.,-2.),0.).rgb+textureLod(t,vU+px*vec2(0.,2.),0.).rgb;c+=2.*(textureLod(t,vU+px*vec2(-1.,1.),0.).rgb+textureLod(t,vU+px*vec2(1.,1.),0.).rgb+textureLod(t,vU+px*vec2(-1.,-1.),0.).rgb+textureLod(t,vU+px*vec2(1.,-1.),0.).rgb);o=vec4(c/12.*k,1.);}`, { t: { value: null }, px: { value: V2() }, k: { value: 1 } }, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, transparent: true });
    // shafts: walk the line of sight through the air and see how much of it stands in the shade of the land
    this.uV = { ...AIR, t: { value: null }, tL: { value: null }, uR: { value: V3() }, uU: { value: V3() }, uF: { value: V3() }, uL: { value: V3(40960, 0, 0) }, uJ: { value: 0 } };
    this.mShaft = M(`uniform sampler2D t,tL;uniform vec3 uR,uU,uF,uL;uniform float uJ;${AIR_GLSL}
      void main(){vec3 d=uF+(vU.x*2.-1.)*uR+(vU.y*2.-1.)*uU;float dl=length(d);d/=dl;float a=texelFetch(t,ivec2(vU*vec2(textureSize(t,0))),0).a;float dist=exp2(fract(min(a,2.9999))*20.)-1.;if(a>=1.&&a<1.0001)dist=1e5;dist=min(dist,16000.);float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uJ);
        float lit=0.,all=1e-5,p=0.;for(int i=0;i<STEPS;i++){float s=(float(i)+j)/float(STEPS);float x=s*s*dist;float dt=max(x-p,.01);p=x;vec3 q=uCam+d*x;float S=textureLod(tL,(q.xz+10.)/uL.x,0.).r+uL.y;float w=dt*airAt(q.y);lit+=w*smoothstep(-14.,14.,q.y-S)*cloudSun(q,1.);all+=w;}
        o=vec4(1.-lit/all,min(dist,16000.)/16000.,0.,1.);}`, this.uV, { defines: { STEPS: q.shafts || 14 } });
    this.mSoft = M(`uniform sampler2D t;void main(){ivec2 c=ivec2(gl_FragCoord.xy),m=textureSize(t,0)-1;vec2 a=texelFetch(t,c,0).rg;float s=0.,w=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 b=texelFetch(t,clamp(c+ivec2(x,y),ivec2(0),m),0).rg;float k=1./(.015+abs(b.y-a.y));s+=b.x*k;w+=k;}o=vec4(s/w,a.y,0.,1.);}`, { t: { value: null } });
    this.u = {
      ...AIR, tS: { value: null }, tB: { value: null }, tV: { value: null }, tM: { value: null }, tE: { value: this.one }, tFilm: { value: this.film.rt.texture }, tHa: { value: this.none }, tSk: { value: this.none }, uR: { value: V3() }, uU: { value: V3() }, uF: { value: V3() }, uPrev: { value: new T.Matrix4() }, uMove: { value: V3() }, uSmear: { value: 0 }, uJ: { value: 0 }, uPx: { value: V2() }, uVpx: { value: V2() }, uExp: { value: 1 }, uBloom: { value: .1 }, uShaft: { value: .6 }, uSunS: { value: V3(0, 0, 0) }, uLens: { value: new T.Vector4(.3, .02, .001, .5) }, cHalo: { value: V3() }, cStreak: { value: V3() }, uFlash: { value: V3() }, uHurt: { value: 0 }, uShock: { value: this.shock }, uHeat: { value: this.heat }, uAsp: { value: 1 }, uFade: { value: 1 }, uG: { value: V2(0, 1) }, uSpeed: { value: 0 }, uBars: { value: 0 }
    };
    // uLens: how dark the corners, how much grain, how far the colours part at the rim, how crisp
    this.mOut = M(`uniform sampler2D tS,tB,tV,tM,tE,tHa,tSk;uniform vec3 uR,uU,uF,uSunS,uFlash,cHalo,cStreak;uniform float uSmear,uJ,uExp,uBloom,uShaft,uHurt,uAsp,uFade,uSpeed,uBars;uniform vec2 uPx,uVpx,uG;uniform vec4 uLens,uShock[3],uHeat[2];${AIR_GLSL}${FILM_GLSL}
      float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      void main(){vec2 uv=vU;
        // blast waves bend the picture
        for(int i=0;i<3;i++){vec4 s=uShock[i];if(s.w>0.){vec2 d=(uv-s.xy)*vec2(uAsp,1.);float l=length(d),k=smoothstep(s.z*.34,0.,abs(l-s.z))*s.w;uv-=d/max(l,1e-3)*k*.035/vec2(uAsp,1.);}}
        for(int i=0;i<2;i++){vec4 s=uHeat[i];if(s.w>0.){vec2 d=(uv-s.xy)*vec2(uAsp,1.);float k=s.w*exp(-dot(d,d)/(s.z*s.z));if(k>.01)uv+=k*.0035*vec2(sin(uv.y*310.+uTime*41.)+sin(uv.y*170.-uTime*29.),cos(uv.x*260.+uTime*37.));}}
        vec3 ray=uF+(uv.x*2.-1.)*uR+(uv.y*2.-1.)*uU,dir=normalize(ray);ivec2 sz=textureSize(tS,0);float a=texelFetch(tS,clamp(ivec2(uv*vec2(sz)),ivec2(0),sz-1),0).a,dist=exp2(fract(min(a,2.9999))*20.)-1.;bool world=a<=1.0001;if(a>=1.&&world)dist=1e6;
        vec3 c=textureLod(tS,uv,0.).rgb;vec2 e=(vU-.5)*vec2(mix(1.,uAsp,.5),1.);float rim=dot(e,e);
        // under load the eye loses its rim first: uG says how hard the load is, and how far in it has come
        float dim=uG.x>.003?uG.x*smoothstep(uG.y,uG.y+.8,length(vU*2.-1.)):0.;
        #if CRISP
        {vec3 n=(textureLod(tS,uv+vec2(uPx.x,0.),0.).rgb+textureLod(tS,uv-vec2(uPx.x,0.),0.).rgb+textureLod(tS,uv+vec2(0.,uPx.y),0.).rgb+textureLod(tS,uv-vec2(0.,uPx.y),0.).rgb)*.25;c+=clamp((c-n)*uLens.w,-c*.16,c*.16);}
        #endif
        if(uSmear>0.&&world){vec2 ca=(uv-.5)*rim*uLens.z;vec4 b=textureLod(tM,uv,0.);vec3 q=vec3(textureLod(tM,uv+ca,0.).r,b.g,textureLod(tM,uv-ca,0.).b);c=mix(c,q,max(b.a,min(dim*1.2,.92)));}
        // shade standing in the air
        if(uShaft>0.){vec2 g=textureLod(tV,uv,0.).rg,b;float D=min(dist,16000.)/16000.;float t=g.x*(1./(.02+abs(g.y-D))),w=1./(.02+abs(g.y-D));b=textureLod(tV,uv+uVpx*vec2(1.5,.5),0.).rg;float k=1./(.02+abs(b.y-D));t+=b.x*k;w+=k;b=textureLod(tV,uv+uVpx*vec2(-1.5,-.5),0.).rg;k=1./(.02+abs(b.y-D));t+=b.x*k;w+=k;b=textureLod(tV,uv+uVpx*vec2(.5,-1.5),0.).rg;k=1./(.02+abs(b.y-D));t+=b.x*k;w+=k;b=textureLod(tV,uv+uVpx*vec2(-.5,1.5),0.).rg;k=1./(.02+abs(b.y-D));t+=b.x*k;w+=k;float D1=max(D*16000.,1.),sh=t/w*(1.-exp(-airTo(dir*D1,D1)*1.5));float m=dot(dir,uSun)*.5+.5;c=max(c-inAir(dir*D1,D1)*sh*uShaft*(.34+.60*m*m),c*.22);}
        float eye=texelFetch(tE,ivec2(0),0).r,own=a>=2.&&a<3.?.55:1.;c*=uExp*eye;
        // the lens: light spills round bright things, glows red where it has gone through the film and come back, and is drawn out sideways
        // it spills over your own jet too, but less, so that you never lose sight of it
        c+=textureLod(tB,uv,0.).rgb*uBloom*own;{vec3 h=textureLod(tHa,uv,0.).rgb;c+=cHalo*dot(h,vec3(.45,.4,.15))*own;}c+=textureLod(tSk,uv,0.).rgb*cStreak*own;
        if(uSunS.z>0.){vec2 p=(uv-.5)*vec2(uAsp,1.),s=(uSunS.xy-.5)*vec2(uAsp,1.),d=p-s;float l=length(d),an=atan(d.y,d.x);vec3 f=vec3(1.,.82,.6)*(.018/(l*l*14.+.05))*(.8+.2*sin(an*7.+1.)*sin(an*11.));vec2 g=p+s*.55;f+=vec3(.25,.42,.6)*smoothstep(.085,.075,length(g))*.045;g=p+s*1.15;f+=vec3(.6,.34,.2)*smoothstep(.15,.02,length(g))*.05;g=p+s*.25;f+=vec3(.3,.6,.4)*smoothstep(.03,.022,length(g))*.05;c+=f*uSunS.z*uSunC*.085*uExp*eye*own;}
        c+=uFlash;c*=mix(1.,1./pow(1.+rim*(1.5+uSpeed*.9),2.),clamp(uLens.x+uSpeed*.22,0.,1.));
        c=film(c);float l=dot(c,vec3(.25,.6,.15));c=mix(c,l*vec3(.93,.97,1.),dim*.6)*(1.-dim*.64);l*=1.-dim*.64;c=mix(c,c*vec3(1.03,.50,.42)+vec3(.12,0.,0.),uHurt*smoothstep(.05,.5,rim));
        // grain sits in the middle tones, finest where it is brightest
        float gr=h21(gl_FragCoord.xy+uJ*61.7)+h21(floor(gl_FragCoord.xy*.62)+uJ*31.3)-1.;c+=gr*uLens.y*(.35+2.6*l*(1.-l))*(1.-.45*l)+(h21(gl_FragCoord.yx+uJ*17.)-.5)/255.;c*=uFade;if(uBars>0.)c*=step(uBars,vU.y)*step(uBars,1.-vU.y);o=vec4(c,1.);}`, this.u, { defines: { CRISP: q.crisp ? 1 : 0 } });
    this.mPlain = M('uniform sampler2D t;void main(){o=vec4(pow(textureLod(t,vU,0.).rgb,vec3(1./2.2)),1.);}', { t: { value: null } });
  }
  rt(w, h, o = {}) { const t = new T.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), { type: this.type, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, generateMipmaps: false, colorSpace: T.NoColorSpace, ...o }); return t; }
  size(w, h, dpr, scale = this.scale) {
    this.scale = scale; const W = Math.round(w * dpr), H = Math.round(h * dpr); if (W !== this.cw || H !== this.ch) { this.r.setPixelRatio(1); this.r.setSize(W, H, false); this.cw = W; this.ch = H; }
    const a = Math.max(16, Math.round(W * scale)), b = Math.max(16, Math.round(H * scale)); if (a === this.W && b === this.H) return; this.W = a; this.H = b; for (const t of [this.scene, this.comp, this.shaft, this.shaft2, ...(this.bloom || [])]) t && t.dispose(); this.smear.size(a, b); this.streak.size(a / 8, b / 4);
    this.scene = this.rt(a, b, { depthBuffer: true, samples: this.q.msaa }); this.comp = this.rt(a, b, { depthBuffer: true }); this.sky.size(a, b); this.shaft = this.rt(a / 4, b / 4); this.shaft2 = this.rt(a / 4, b / 4); this.bloom = []; let x = a >> 1, y = b >> 1; for (let i = 0; i < this.q.bloom && x > 6 && y > 6; i++) { this.bloom.push(this.rt(x, y)); x >>= 1; y >>= 1; }
  }
  pass(m, to, clear) { this.tri.material = m; this.r.setRenderTarget(to || null); if (clear) this.r.clear(true, false, false); this.r.render(this.ps, this.pc); }
  // what still water shows: the world drawn again from under its surface, before anything else. cam: the eye below. fx: smoke and fire, if they are to be seen in it too
  reflect(scene, cam, fx) {
    const r = this.r, k = this.q.refl || .5, w = Math.max(16, Math.round(this.W * k)), h = Math.max(16, Math.round(this.H * k)); if (!this.re || this.re.width !== w || this.re.height !== h) { this.re && this.re.dispose(); this.re = this.rt(w, h, { depthBuffer: true, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); }
    const t = this.re; t.texture.generateMipmaps = !fx; r.setRenderTarget(t); r.setClearColor(0, 1); r.clear(true, true, false); r.shadowMap.needsUpdate = false; r.render(scene, cam); if (fx) { t.texture.generateMipmaps = true; r.setRenderTarget(t); r.render(fx, cam); } r.setRenderTarget(null); return t.texture;
  }
  cut() { this.prev.ok = false; this.sky.ok = false; this.eye.fresh = true; }
  // every full-picture step on a triangle of its own, so that they can all be made ready together
  all() { const s = new T.Scene(), S = this.sky; for (const m of [this.mPre, this.mDown, this.mUp, this.mShaft, this.mSoft, this.mOut, S.mWalk, S.mHold, S.mLay, this.mirror.mat, this.eye.m, this.streak.m, ...this.smear.all(), ...(this.extra || [])]) { const o = new T.Mesh(this.tri.geometry, m); o.frustumCulled = false; s.add(o); } return s; }
  // o: exposure and so on. blur: how long the shutter stands open, for travel and for turning. rush: where the picture rushes out from, and how hard
  render(scene, cam, dt, o = {}) {
    const r = this.r, u = this.u, e = cam.matrixWorld.elements, t = Math.tan(cam.fov * Math.PI / 360) / cam.zoom; r.info.reset(); this.f = (this.f | 0) + 1; const J = (this.f * .61803399) % 1;
    u.uR.value.set(e[0], e[1], e[2]).multiplyScalar(t * cam.aspect); u.uU.value.set(e[4], e[5], e[6]).multiplyScalar(t); u.uF.value.set(-e[8], -e[9], -e[10]); const P = AIR.uCam.value;
    if (this.q.shadows && o.shadow !== false) r.shadowMap.needsUpdate = true;
    // where every point was one picture ago
    const m = this.m1.copy(cam.matrixWorldInverse); m.elements[12] = m.elements[13] = m.elements[14] = 0; m.premultiply(cam.projectionMatrix); if (this.prev.ok) { u.uPrev.value.copy(this.prev.m); u.uMove.value.copy(P).sub(this.prev.p); } const known = this.prev.ok; this.prev.m.copy(m); this.prev.p.copy(P); this.prev.ok = true;
    if (o.eye) this.mirror.draw(this, o.eye);
    r.setRenderTarget(this.scene); r.setClearColor(0, 1); r.clear(true, true, false); r.render(scene, cam); this.tris = r.info.render.triangles; this.calls = r.info.render.calls;
    // clouds over the solid world, then everything that glows, smokes or streams over both
    this.sky.draw(this, this.scene, this.comp, cam, { R: u.uR.value, U: u.uU.value, F: u.uF.value, J, prev: u.uPrev.value, move: u.uMove.value, ok: known }); if (o.fx) { o.veil && o.veil(this.sky); if (o.smoke) o.smoke.draw(this, cam, this.scene.texture, J); r.setRenderTarget(this.comp); r.shadowMap.needsUpdate = false; r.render(o.fx, cam); if (o.efk) { r.setRenderTarget(this.comp); o.efk.draw(cam, r.properties.get(this.scene.texture).__webglTexture); } }
    if (this.q.shafts && o.shaft !== 0 && this.uV.tL.value) { const v = this.uV; v.t.value = this.comp.texture; v.uR.value.copy(u.uR.value); v.uU.value.copy(u.uU.value); v.uF.value.copy(u.uF.value); v.uJ.value = J; this.pass(this.mShaft, this.shaft); this.mSoft.uniforms.t.value = this.shaft.texture; this.pass(this.mSoft, this.shaft2); u.tV.value = this.shaft2.texture; u.uVpx.value.set(1 / this.shaft.width, 1 / this.shaft.height); u.uShaft.value = o.shaft ?? .8; } else u.uShaft.value = 0;
    // what moved leaves streaks
    const S = o.blur || [1, .6], k1 = clamp(.01667 / Math.max(dt, .002), .3, 1.6); u.uSmear.value = 0; if (this.smear.on && S[0] > 0 && known && dt > 0 && u.uMove.value.lengthSq() < 9e4) { const K = this.sk || (this.sk = new T.Vector4()); K.set(S[0] * k1, S[1] * k1, S[2] ?? .085, cam.aspect); u.tM.value = this.smear.draw(this, this.comp.texture, { uR: u.uR.value, uU: u.uU.value, uF: u.uF.value, uMove: u.uMove.value, uPrev: u.uPrev.value, uK: K, uRush: o.rush || this.still || (this.still = V3(.5, .5, 0)), rim: o.rim, J }); u.uSmear.value = 1; }
    this.finish(cam, dt, o, J);
  }
  // everything that happens between the light and the screen
  finish(cam, dt, o, J) {
    const u = this.u; const E = this.eye.draw(this, this.comp.texture, dt || 1 / 60, o.exp ?? 1, o.eyes || [.17, .7, 1.4]) || this.one; u.tE.value = this.mPre.uniforms.tE.value = E;
    const B = this.bloom; if (B.length > 2) {
      const set = (m, a) => { m.uniforms.t.value = a.texture; m.uniforms.px.value.set(1 / a.width, 1 / a.height); }; set(this.mPre, this.comp); this.mPre.uniforms.k.value.z = o.exp ?? 1; this.pass(this.mPre, B[0]); for (let i = 1; i < B.length; i++) { set(this.mDown, B[i - 1]); this.pass(this.mDown, B[i]); }
      u.tSk.value = this.streak.draw(this, B[1]); for (let i = B.length - 1; i > 0; i--) { set(this.mUp, B[i]); this.mUp.uniforms.k.value = .85; this.pass(this.mUp, B[i - 1]); } u.tB.value = B[0].texture; u.tHa.value = B[2].texture; u.uBloom.value = o.bloom ?? .15;
    } else u.uBloom.value = 0;
    u.tS.value = this.comp.texture; u.uPx.value.set(1 / this.W, 1 / this.H); u.uJ.value = J; u.uExp.value = o.exp ?? 1; u.uAsp.value = cam.aspect; this.pass(this.mOut, null);
  }
  grade(g = {}) { const u = this.u, H = g.halo || [1, .32, .10, .05], S = g.streak || [.5, .7, 1, .12]; this.film.set(this, g); this.eye.fresh = true; u.uLens.value.set(g.vig ?? .5, g.grain ?? .018, g.part ?? .006, g.crisp ?? .55); u.cHalo.value.set(H[0], H[1], H[2]).multiplyScalar(H[3]); u.cStreak.value.set(S[0], S[1], S[2]).multiplyScalar(S[3]); }
}
