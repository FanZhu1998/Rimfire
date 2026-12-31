// The film. How far things smear while the shutter is open, how the eye gets used to the light, and how the finished picture is graded
import * as T from '../lib/three.module.min.js';
import { AIR } from './air.js';
import { clamp } from './util.js';
const V2 = (x = 0, y = 0) => new T.Vector2(x, y), V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), V4 = (...a) => new T.Vector4(...a), HEAD = 'precision highp float;precision highp int;precision highp sampler2D;in vec2 vU;', TRI = 'out vec2 vU;void main(){vU=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (f, u, x = {}) => new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: TRI, fragmentShader: HEAD + f, uniforms: u, depthTest: false, depthWrite: false, ...x });
const IGN = 'float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}';

// ---- motion blur. Every point of the world leaves a streak as long as it moved while the shutter was open, and what is near sweeps over what lies behind it.
// First the world is cut free of the jets (they stay sharp, as if the camera flew along with them), then the longest streak around every spot is found, then colour is gathered along it in two goes
export class Smear {
  constructor(q, type) {
    this.type = type; this.on = q.blur > 0; if (!this.on) return; const N = q.blur;
    this.u = { t: { value: null }, tK: { value: null }, tZ: { value: null }, uClouds: { value: 0 }, uR: { value: V3() }, uU: { value: V3() }, uF: { value: V3() }, uMove: { value: V3() }, uPrev: { value: new T.Matrix4() }, uK: { value: V4(1, 1, .08, 1) }, uRush: { value: V3(.5, .5, 0) }, uRim: { value: 0 } };
    this.mCut = pass(`uniform sampler2D t,tK,tZ;uniform vec3 uR,uU,uF,uMove,uRush;uniform mat4 uPrev;uniform vec4 uK;uniform float uClouds,uRim;layout(location=0) out highp vec4 o;layout(location=1) out highp vec4 w;
      void main(){ivec2 p=ivec2(gl_FragCoord.xy)*2,m=textureSize(t,0)-1;vec4 a=texelFetch(t,min(p,m),0),b=texelFetch(t,min(p+ivec2(1,0),m),0),c=texelFetch(t,min(p+ivec2(0,1),m),0),d=texelFetch(t,min(p+1,m),0),g=vec4(a.a,b.a,c.a,d.a),k=step(g,vec4(1.0001));float n=dot(k,vec4(1.)),z=min(min(g.x+9.*(1.-k.x),g.y+9.*(1.-k.y)),min(g.z+9.*(1.-k.z),g.w+9.*(1.-k.w)));const vec3 M=vec3(50.);
        if(n<.5){o=vec4((min(a.rgb,M)+min(b.rgb,M)+min(c.rgb,M)+min(d.rgb,M))*.25,0.);w=vec4(0.,0.,2.,0.);return;}
        o=vec4((min(a.rgb,M)*k.x+min(b.rgb,M)*k.y+min(c.rgb,M)*k.z+min(d.rgb,M)*k.w)/n,n*.25);if(uClouds>0.&&textureLod(tK,vU,0.).a<.55)z=min(z,textureLod(tZ,vU,0.).x);
        vec3 D=normalize(uF+(vU.x*2.-1.)*uR+(vU.y*2.-1.)*uU);float s=z>=1.?1e6:exp2(z*20.)-1.;vec4 q=uPrev*vec4(D*s+uMove,1.),q0=uPrev*vec4(D,1.);vec2 v=vec2(0.),r=vU-uRush.xy;float l=length(r*vec2(uK.w,1.)),rim=smoothstep(.16,.96,l/(.5*length(vec2(uK.w,1.))));
        if(q.w>0.&&q0.w>0.){vec2 e=q0.xy/q0.w*.5+.5;v=(e-(q.xy/q.w*.5+.5))*uK.x+(vU-e)*uK.y*(1.+uRim*rim);}
        // on top of what truly moved, the rim of the picture rushes outwards the faster you go
        v+=r*uRush.z*rim;
        l=length(v*vec2(uK.w,1.));v*=min(1.,uK.z/max(l,1e-6));w=vec4(v,z,1.);}`, this.u);
    this.uT = { tW: { value: null }, uA: { value: 1 } }; this.mTile = pass(`uniform sampler2D tW;uniform float uA;layout(location=0) out highp vec4 o;void main(){ivec2 s=textureSize(tW,0),c=ivec2(gl_FragCoord.xy)*8+4;vec2 v=vec2(0.);float m=-1.;for(int y=-3;y<=3;y++)for(int x=-3;x<=3;x++){vec2 e=texelFetch(tW,clamp(c+ivec2(x,y)*7,ivec2(0),s-1),0).xy;float l=length(e*vec2(uA,1.));if(l>m){m=l;v=e;}}o=vec4(v,m,1.);}`, this.uT);
    this.uG = { tC: { value: null }, tW: { value: null }, tT: { value: null }, uJ: { value: 0 } };
    this.mPull = pass(`uniform sampler2D tC,tW,tT;uniform float uJ;layout(location=0) out highp vec4 o;${IGN}
      void main(){ivec2 c=ivec2(gl_FragCoord.xy),s=textureSize(tC,0);vec2 S=vec2(s);vec4 C=texelFetch(tC,c,0),W=texelFetch(tW,c,0);float n1=ign(gl_FragCoord.xy+uJ*5.588),n2=ign(gl_FragCoord.yx+uJ*3.77+17.);vec2 v=textureLod(tT,vU+(vec2(n1,n2)-.5)*7./S,0.).xy;float h=length(v*S)*.5;if(h<.45){o=vec4(C.rgb,0.);return;}
        float hx=max(length(W.xy*S)*.5,.001),w0=C.a/(1.+hx*1.6),w=w0;vec3 a=C.rgb*w0;
        for(int i=0;i<TAPS;i++){float t=((float(i)+n1)/float(TAPS)-.5);vec2 u=vU+v*t;ivec2 e=clamp(ivec2(u*S),ivec2(0),s-1);vec4 K=texelFetch(tC,e,0),k=texelFetch(tW,e,0);float d=abs(t)*2.*h,hy=max(length(k.xy*S)*.5,.001),near=clamp(1.-(k.z-W.z)*34.,0.,1.),far=clamp(1.-(W.z-k.z)*34.,0.,1.);
          float g=near*clamp(1.-d/hy,0.,1.)+far*clamp(1.-d/hx,0.,1.)+2.*(1.-smoothstep(.9,1.1,d/hy))*(1.-smoothstep(.9,1.1,d/hx));if(W.w<.5)g=1.;g*=K.a;a+=K.rgb*g;w+=g;}
        if(w<1e-3){o=vec4(C.rgb,0.);return;}o=vec4(a/w,W.w<.5?1.:smoothstep(.08,.5,1.-w0/w)*smoothstep(.45,1.3,h));}`, this.uG, { defines: { TAPS: N } });
    this.uE = { tA: { value: null }, tT: { value: null } };
    this.mEven = pass(`uniform sampler2D tA,tT;layout(location=0) out highp vec4 o;void main(){vec2 v=textureLod(tT,vU,0.).xy/float(TAPS);vec4 c=textureLod(tA,vU,0.)*1.2;c+=textureLod(tA,vU+v*.45,0.)+textureLod(tA,vU-v*.45,0.)+.8*(textureLod(tA,vU+v*.95,0.)+textureLod(tA,vU-v*.95,0.));o=c/4.8;}`, this.uE, { defines: { TAPS: N } });
  }
  all() { return this.on ? [this.mCut, this.mTile, this.mPull, this.mEven] : []; }
  size(W, H) { if (!this.on) return; this.free(); const w = Math.ceil(W / 2), h = Math.ceil(H / 2), rt = (a, b, n, f = T.LinearFilter) => new T.WebGLRenderTarget(Math.max(2, a), Math.max(2, b), { count: n, type: this.type, format: T.RGBAFormat, minFilter: f, magFilter: f, depthBuffer: false, generateMipmaps: false, colorSpace: T.NoColorSpace }); this.c = rt(w, h, 2); this.t = rt(Math.ceil(w / 8), Math.ceil(h / 8), 1); this.a = rt(w, h, 1); this.b = rt(w, h, 1); }
  free() { for (const k of ['c', 't', 'a', 'b']) this[k] && this[k].dispose(); }
  // o: camera axes, where everything was a picture ago, how long the shutter stays open
  draw(gfx, src, o) {
    const u = this.u; u.t.value = src; for (const k of ['uR', 'uU', 'uF', 'uMove', 'uPrev', 'uK', 'uRush']) u[k].value.copy(o[k]); u.uRim.value = o.rim || 0; const s = gfx.sky; u.uClouds.value = s.c && s.now ? 1 : 0; if (s.now) { u.tK.value = s.now.textures[0]; u.tZ.value = s.now.textures[1]; }
    gfx.pass(this.mCut, this.c); this.uT.tW.value = this.c.textures[1]; this.uT.uA.value = o.uK.w; gfx.pass(this.mTile, this.t); const g = this.uG; g.tC.value = this.c.textures[0]; g.tW.value = this.c.textures[1]; g.tT.value = this.t.texture; g.uJ.value = o.J; gfx.pass(this.mPull, this.a); this.uE.tA.value = this.a.texture; this.uE.tT.value = this.t.texture; gfx.pass(this.mEven, this.b); return this.b.texture;
  }
}

// ---- the eye. It opens in the shade of a canyon and narrows when you turn into the sun, quickly one way and slowly the other
export class Eye {
  constructor(q, type) {
    this.i = 0; this.fresh = true; this.on = type === T.HalfFloatType; const rt = () => new T.WebGLRenderTarget(1, 1, { type, format: T.RGBAFormat, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false, generateMipmaps: false, colorSpace: T.NoColorSpace }); this.r = [rt(), rt()];
    this.u = { t: { value: null }, tP: { value: null }, uK: { value: V4(1, 1, 1, 1) }, uE: { value: V4(.17, .7, 1.4, 1) }, uJ: { value: V2() } };
    this.m = pass(`uniform sampler2D t,tP;uniform vec4 uK,uE;uniform vec2 uJ;layout(location=0) out highp vec4 o;void main(){float s=0.,w=0.;for(int y=0;y<8;y++)for(int x=0;x<10;x++){vec2 u=(vec2(float(x),float(y))+fract(uJ+vec2(float(y)*.618,float(x)*.618)))/vec2(10.,8.),e=u-vec2(.5,.52);float k=.35+exp(-dot(e,e)*7.),l=dot(min(textureLod(t,u,0.).rgb,vec3(30.)),vec3(.2126,.7152,.0722))*uE.w;s+=log2(l+.004)*k;w+=k;}
      float g=clamp(pow(uE.x/exp2(s/w),.72),uE.y,uE.z),p=texelFetch(tP,ivec2(0),0).r;if(uK.z>.5||!(p>0.))p=g;o=vec4(mix(p,g,g<p?uK.x:uK.y),g,exp2(s/w),1.);}`, this.u);
  }
  // key: how bright the middle of the picture ought to be. lo, hi: how far the eye may go
  draw(gfx, src, dt, exp, o) { const u = this.u, a = this.r[this.i], b = this.r[(this.i ^= 1)]; if (!this.on) return null; u.t.value = src; u.tP.value = a.texture; u.uK.value.set(1 - Math.exp(-dt * 3.4), 1 - Math.exp(-dt * 1.5), this.fresh ? 1 : 0, 0); u.uE.value.set(o[0], o[1], o[2], exp); u.uJ.value.set(Math.random(), Math.random()); gfx.pass(this.m, b); this.fresh = false; return b.texture; }
}

// ---- the grade: for every colour the scene can send, the colour the screen shows. Worked out once per battlefield as a strip of 32 squares, 32 points a side, then looked up
export const FILM_GLSL = /* glsl */`uniform sampler2D tFilm;
vec3 film(vec3 c){vec3 x=clamp(log2(1.+max(c,vec3(0.))*150.)*.0846668,0.,1.)*31.;float z=floor(min(x.b,30.));vec2 p=vec2((x.r+.5+z*32.)/1024.,(x.g+.5)/32.);return mix(textureLod(tFilm,p,0.).rgb,textureLod(tFilm,p+vec2(.03125,0.),0.).rgb,x.b-z);}
`;
export class Grade {
  constructor(type) {
    this.rt = new T.WebGLRenderTarget(1024, 32, { type, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, generateMipmaps: false, colorSpace: T.NoColorSpace });
    this.u = { uGain: { value: V3(1, 1, 1) }, uA: { value: V4() }, uB: { value: V4() }, uSh: { value: V3() }, uMi: { value: V3() }, uHi: { value: V3() }, uHue: { value: Array.from({ length: 5 }, () => V4()) }, uHueL: { value: new Array(5).fill(0) } };
    this.m = pass(`uniform vec3 uGain,uSh,uMi,uHi;uniform vec4 uA,uB,uHue[5];uniform float uHueL[5];layout(location=0) out highp vec4 o;
      vec3 curve(vec3 x){const mat3 A=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=A*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);return clamp(B*x,0.,1.);}
      vec3 lab(vec3 c){vec3 l=vec3(dot(c,vec3(.4122214708,.5363325363,.0514459929)),dot(c,vec3(.2119034982,.6806995451,.1073969566)),dot(c,vec3(.0883024619,.2817188376,.6299787005)));l=pow(max(l,vec3(0.)),vec3(1./3.));return vec3(dot(l,vec3(.2104542553,.7936177850,-.0040720468)),dot(l,vec3(1.9779984951,-2.4285922050,.4505937099)),dot(l,vec3(.0259040371,.7827717662,-.8086757660)));}
      vec3 rgb(vec3 c){vec3 l=vec3(c.x+.3963377774*c.y+.2158037573*c.z,c.x-.1055613458*c.y-.0638541728*c.z,c.x-.0894841775*c.y-1.2914855480*c.z);l=l*l*l;return vec3(dot(l,vec3(4.0767416621,-3.3077115913,.2309699292)),dot(l,vec3(-1.2684380046,2.6097574011,-.3413193965)),dot(l,vec3(-.0041960863,-.7034186147,1.7076147010)));}
      void main(){vec2 f=floor(gl_FragCoord.xy);vec3 x=vec3(mod(f.x,32.),f.y,floor(f.x/32.))/31.;vec3 c=(exp2(x/.0846668)-1.)/150.*uGain;
        // film as it is: each layer of dye answers for itself, which drains bright colours. and the same with every colour held true. the grade lies between them
        vec3 a=lab(curve(c*uA.x));float n=max(max(c.r,c.g),max(c.b,1e-6)),k=curve(vec3(n*uA.x)).g;vec3 b=lab(c/n*k);float Ca=length(a.yz),Cb=length(b.yz),keep=uB.x*(1.-smoothstep(1.3,9.,n));vec2 h=Cb>1e-5?mix(a.yz/max(Ca,1e-5),b.yz/Cb,uB.y):vec2(0.);h=length(h)>1e-4?normalize(h):vec2(1.,0.);float C=mix(Ca,Cb,keep),L=mix(a.x,b.x,keep*.35);
        // contrast about the middle
        float q=clamp(L,0.,1.);L=mix(L,q<.5?2.*q*q:1.-2.*(1.-q)*(1.-q),uA.w);
        // single colours, pulled where the scene wants them
        float t=atan(h.y,h.x),dt=0.,ds=1.,dl=0.;for(int i=0;i<5;i++){vec4 H=uHue[i];if(H.y<=0.)continue;float e=t-H.x;e=abs(atan(sin(e),cos(e)))/H.y;float w=exp(-e*e)*smoothstep(.012,.05,C);dt+=w*H.z;ds*=1.+w*H.w;dl+=w*uHueL[i];}t+=dt;h=vec2(cos(t),sin(t));L*=1.+dl;
        C*=uA.y*ds;C*=1.+uB.z*exp(-C*C/.0049)*smoothstep(.0,.03,C);
        // rich colours print darker, as dye does
        L*=1.-uA.z*C;
        float sh=1.-smoothstep(.12,.58,L),hi=smoothstep(.52,.93,L)*(1.-.7*smoothstep(.95,1.,L)),mi=(1.-sh)*(1.-hi);vec2 ab=h*C+uSh.yz*sh*smoothstep(0.,.18,L+.05)+uMi.yz*mi+uHi.yz*hi;L+=uSh.x*sh+uMi.x*mi+uHi.x*hi;L=mix(L,1.,uB.w*(1.-L)*(1.-L));
        // whatever the screen cannot show gives up colour before it gives up light
        float s=1.;vec3 r=rgb(vec3(L,ab));for(int i=0;i<14;i++){if(min(r.r,min(r.g,r.b))<-.0015||max(r.r,max(r.g,r.b))>1.0015){s*=.9;r=rgb(vec3(L,ab*s));}}
        o=vec4(pow(clamp(r,0.,1.),vec3(1./2.2)),1.);}`, this.u);
  }
  set(gfx, g = {}) {
    const u = this.u, D = Math.PI / 180; u.uGain.value.set(...(g.gain || [1, 1, 1])); u.uA.value.set(g.push ?? 1.1, g.sat ?? 1.05, g.dens ?? .25, g.con ?? .15); u.uB.value.set(g.keep ?? .5, g.hue ?? .7, g.vib ?? .1, g.fade ?? .01); u.uSh.value.set(...(g.sh || [0, 0, 0])); u.uMi.value.set(...(g.mi || [0, 0, 0])); u.uHi.value.set(...(g.hi || [0, 0, 0]));
    for (let i = 0; i < 5; i++) { const h = (g.hues || [])[i]; u.uHue.value[i].set(h ? h[0] * D : 0, h ? h[1] * D : 0, h ? h[2] * D : 0, h ? h[3] : 0); u.uHueL.value[i] = h ? h[4] || 0 : 0; } gfx.pass(this.m, this.rt); gfx.r.setRenderTarget(null);
  }
}

// ---- what bright things do to a wide lens: a thin line of light drawn out sideways
export class Streak {
  constructor(q, type) { this.type = type; this.u = { t: { value: null }, px: { value: V2() }, k: { value: V3() } }; this.m = pass(`uniform sampler2D t;uniform vec2 px;uniform vec3 k;layout(location=0) out highp vec4 o;void main(){vec3 c=vec3(0.);float w=0.;for(int i=-4;i<=4;i++){float a=float(i),g=exp(-abs(a)*k.y);vec3 s=textureLod(t,vU+vec2(px.x*a,0.),0.).rgb;if(k.x>0.)s=max(s-k.x,0.);c+=s*g;w+=g;}o=vec4(c/w,1.);}`, this.u); }
  size(w, h) { this.free(); const rt = () => new T.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), { type: this.type, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, generateMipmaps: false, colorSpace: T.NoColorSpace }); this.a = rt(); this.b = rt(); }
  free() { this.a && this.a.dispose(); this.b && this.b.dispose(); }
  draw(gfx, src) { const u = this.u; let from = src; for (const [to, d, cut, fall] of [[this.a, 1, 5, .30], [this.b, 3.2, 0, .30], [this.a, 9.5, 0, .34]]) { u.t.value = from.texture; u.px.value.set(d / this.a.width, 0); u.k.value.set(cut, fall, 0); gfx.pass(this.m, to); from = to; } return this.a.texture; }
}
