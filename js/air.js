// The air. Sunlight is scattered on its way through it by the gas itself (which is what makes the sky blue and the low sun red), by dust (which makes the glow around the sun) and thinned by ozone.
// All of it is worked out here on the graphics chip, after Hillaire 2020, and worked out again as you climb: the sky overhead deepens and the haze sinks below you
import * as T from '../lib/three.module.min.js';
import { EYE, EYE_GLSL } from './mirror.js';
export const E0 = 10; // how bright the sun is before the air takes its share
const v3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), NA = 96, NE = 128;
export const AIR = { uLut: { value: null }, uSun: { value: v3(0, 1, 0) }, uSunC: { value: v3(1, 1, 1) }, uSH: { value: Array.from({ length: 9 }, () => v3()) }, uFog: { value: new T.Vector4(1e-5, 2600, 1000, 1) }, uFogT: { value: v3(1, 1.3, 2) }, uMist: { value: new T.Vector4(0, 30, 0, 0) }, uCam: { value: v3() }, uTime: { value: 0 }, uHaze: { value: v3(1, 1, 1) }, tCS: { value: null }, uCS: { value: new T.Vector4(1, 0, 1, 0) }, uCO: { value: new T.Vector2() } };
AIR.tCS.value = Object.assign(new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1), { needsUpdate: true });
// fire and engines light what is near them. p: where, and one over how far it reaches, squared. c: how bright, and how big the fire is, squared. n: how many there are. big: the strongest flash, which the clouds see too
export const LAMPS = 8, LAMP = { p: { value: Array.from({ length: LAMPS }, () => new T.Vector4(0, -1e6, 0, 1)) }, c: { value: Array.from({ length: LAMPS }, () => new T.Vector4()) }, n: { value: 0 }, bp: { value: v3(0, -1e6, 0) }, bc: { value: v3() } };
export const LAMP_GLSL = /* glsl */`uniform vec4 lampP[${LAMPS}],lampC[${LAMPS}];uniform int lampN;
// rel: a place, seen from the eye. n: the way it faces. w: how much of the light still comes round to its far side
vec3 lamps(vec3 rel,vec3 n,float w){vec3 s=vec3(0.);for(int i=0;i<lampN;i++){vec3 e=lampP[i].xyz-uCam-rel;float q=dot(e,e),f=1.-q*lampP[i].w;if(f<=0.)continue;s+=lampC[i].rgb*(f*f/(q+lampC[i].w))*max(dot(n,e)/sqrt(q+1.)*(1.-w)+w,0.);}return s;}
`, LAMPU = { lampP: LAMP.p, lampC: LAMP.c, lampN: LAMP.n };
export const AIR_GLSL = /* glsl */`
#ifndef PI
#define PI 3.14159265
#endif
uniform sampler2D uLut; uniform vec3 uSun,uSunC,uSH[9],uCam,uFogT,uHaze; uniform vec4 uFog,uMist; uniform float uTime; uniform sampler2D tCS; uniform vec4 uCS; uniform vec2 uCO;
// how much sun the clouds let through to a place. below them it is a picture cast along the light; inside and above them it gives way
float cloudSun(vec3 w,float l){vec2 p=w.xz+uSun.xz/uSun.y*(uCS.y-w.y)+uCO;return mix(1.,textureLod(tCS,p*uCS.x,l).r,uCS.w*(1.-smoothstep(uCS.y+uCS.z*.10,uCS.y+uCS.z*.55,w.y)));}
// the sky in one direction: its light, and how much of what lies beyond it has been swallowed on the way
vec4 skyA(vec3 d){float t=sqrt(max(asin(clamp(d.y,-1.,1.))+.02,0.)/1.5907963);vec2 a=d.xz,s=uSun.xz;float az=sqrt(acos(clamp(dot(a,s)/max(length(a)*length(s),1e-5),-1.,1.))/PI);return textureLod(uLut,vec2((az*${NA - 1}.+.5)/${NA}.,(t*${NE - 1}.+.5)/${NE}.),0.);}
vec3 skyL(vec3 d){return skyA(d).rgb*uHaze;}
vec3 sky9(vec3 n){return max(uSH[0]*.282095+uSH[1]*(.488603*n.y)+uSH[2]*(.488603*n.z)+uSH[3]*(.488603*n.x)+uSH[4]*(1.092548*n.x*n.y)+uSH[5]*(1.092548*n.y*n.z)+uSH[6]*(.315392*(3.*n.z*n.z-1.))+uSH[7]*(1.092548*n.x*n.z)+uSH[8]*(.546274*(n.x*n.x-n.y*n.y)),vec3(0.));}
// how much air lies between here and there
// two layers of it: the haze of the whole valley, and thin mist that lies close over water and low ground
float airTo(vec3 rel,float d){vec2 h=max(vec2(uFog.y,uMist.y),1.),a=(uCam.y-vec2(uFog.z,uMist.z))/h,b=a+rel.y/h;a.y=max(a.y,0.);b.y=max(b.y,0.);vec2 k=b-a,e=exp(-a);e.x=abs(k.x)<1e-3?e.x:(e.x-exp(-b.x))/k.x;e.y=abs(k.y)<1e-3?e.y:(e.y-exp(-b.y))/k.y;return dot(e,vec2(uFog.x,uMist.x))*d;}
float airAt(float y){return exp(-(y-uFog.z)/uFog.y)+uMist.x/uFog.x*exp(-max(y-uMist.z,0.)/uMist.y);}
// the light that air sends you once there is enough of it to hide what is behind: brightest and warmest towards the sun
vec3 inAir(vec3 rel,float d){vec4 s=skyA(normalize(vec3(rel.x,max(rel.y,0.)+.025*d,rel.z)));return s.rgb/max(s.a,.3)*uHaze;}
vec3 fogged(vec3 c,vec3 rel,float d){vec3 q=exp(-airTo(rel,d)*uFogT);return c*q+inAir(rel,d)*(1.-q);}
float code(float d){return log2(1.+d)/20.;}
`;
// ---- the sums behind the sky. lengths in kilometres
const SUMS = /* glsl */`precision highp float;in vec2 vU;layout(location=0) out highp vec4 o;const float R0=6360.,R1=6460.,PI=3.14159265;uniform vec4 uAt;uniform vec3 uTint;uniform sampler2D tT,tM;
void med(float h,out vec3 g,out vec3 m,out vec3 ex){float r=exp(-h/8.),k=exp(-h/uAt.y)*uAt.x;g=vec3(5.802e-3,13.558e-3,33.1e-3)*r;m=3.996e-3*k*uTint;ex=g+m+.44e-3*k+vec3(.650e-3,1.881e-3,.085e-3)*max(0.,1.-abs(h-25.)/15.);}
float hit(vec3 p,vec3 d,float R){float b=dot(p,d),c=dot(p,p)-R*R,q=b*b-c;if(q<0.)return -1.;q=sqrt(q);float a=-b-q,e=-b+q;return a>0.?a:e>0.?e:-1.;}
// what is left of the sun at a height, for how high it stands there
vec3 left(float r,float mu){float H=sqrt(R1*R1-R0*R0),q=sqrt(max(r*r-R0*R0,0.)),dn=R1-r,dx=q+H,d=max(-r*mu+sqrt(max(r*r*(mu*mu-1.)+R1*R1,0.)),0.);float lo=-sqrt(max(1.-R0*R0/(r*r),0.));return texture(tT,vec2(((d-dn)/(dx-dn)*255.+.5)/256.,(q/H*63.+.5)/64.)).rgb*smoothstep(lo-.0055,lo+.0045,mu);}
vec3 many(float h,float mu){return texture(tM,vec2(((mu*.5+.5)*31.+.5)/32.,(sqrt(clamp(h/100.,0.,1.))*31.+.5)/32.)).rgb;}
`;
const half = T.DataUtils.fromHalfFloat;
export class Air {
  constructor(gfx) {
    this.gfx = gfx; const rt = (w, h) => new T.WebGLRenderTarget(w, h, { type: gfx.type, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, generateMipmaps: false, colorSpace: T.NoColorSpace }), U = { uAt: { value: new T.Vector4(1, 1.2, .8, .3) }, uTint: { value: v3(1, 1, 1) } };
    this.tT = rt(256, 64); this.tM = rt(32, 32); this.tV = rt(NA, NE); AIR.uLut.value = this.tV.texture; const M = (f, u) => new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: { ...U, ...u }, depthTest: false, depthWrite: false, vertexShader: 'out vec2 vU;void main(){vU=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: SUMS + f }); this.at = U;
    this.mT = M(`void main(){float H=sqrt(R1*R1-R0*R0),q=H*(vU.y*64.-.5)/63.,r=sqrt(q*q+R0*R0),dn=R1-r,dx=q+H,d=dn+(vU.x*256.-.5)/255.*(dx-dn),mu=d<=0.?1.:clamp((H*H-q*q-d*d)/(2.*r*d),-1.,1.);vec3 s=vec3(0.),g,m,e;float dt=d/40.;for(int i=0;i<40;i++){float t=(float(i)+.5)*dt;med(sqrt(r*r+t*t+2.*r*mu*t)-R0,g,m,e);s+=e*dt;}o=vec4(exp(-s),1.);}`, {});
    // everything after the first scattering, as if it came evenly from all sides
    this.mM = M(`void main(){float mu=clamp((vU.x*32.-.5)/31.*2.-1.,-1.,1.),h=(vU.y*32.-.5)/31.;h=clamp(h*h*100.,.01,99.);vec3 p=vec3(0.,R0+h,0.),s=vec3(sqrt(1.-mu*mu),mu,0.),L=vec3(0.),F=vec3(0.),g,m,e;
      for(int a=0;a<8;a++)for(int b=0;b<8;b++){float ct=1.-2.*(float(a)+.5)/8.,st=sqrt(1.-ct*ct),ph=2.*PI*(float(b)+.5)/8.;vec3 d=vec3(st*cos(ph),ct,st*sin(ph));float w=hit(p,d,R0),E=hit(p,d,R1);bool gr=w>0.;float dt=(gr?w:E)/16.;vec3 th=vec3(1.);for(int i=0;i<16;i++){vec3 x=p+d*((float(i)+.5)*dt);float r=length(x);med(r-R0,g,m,e);vec3 tr=exp(-e*dt),in1=(1.-tr)/e;L+=th*(g+m)*in1*left(r,dot(x,s)/r)/(4.*PI);F+=th*(g+m)*in1;th*=tr;}
        if(gr){vec3 x=normalize(p+d*w);float c=max(dot(x,s),0.);L+=th*left(R0+.001,c)*c*uAt.w/PI;}}
      L/=64.;F/=64.;o=vec4(L/(1.-F),1.);}`, { tT: { value: this.tT.texture } });
    // the sky as it looks from one height: across, how far from the sun; upwards, how high above the horizon
    this.mV = M(`uniform vec2 uS;uniform float uH;void main(){float a=(vU.x*${NA}.-.5)/${NA - 1}.,k=(vU.y*${NE}.-.5)/${NE - 1}.;a=clamp(a,0.,1.);k=clamp(k,0.,1.);a=a*a*PI;float el=-.02+1.5907963*k*k;vec3 d=vec3(cos(el)*cos(a),sin(el),cos(el)*sin(a)),s=vec3(uS.x,uS.y,0.),p=vec3(0.,R0+uH,0.),L=vec3(0.),th=vec3(1.),g,m,e;float T=hit(p,d,R1),w=hit(p,d,R0);if(w>0.)T=min(T,w);
      float c=dot(d,s),G=uAt.z,pr=3./(16.*PI)*(1.+c*c),pm=3./(8.*PI)*(1.-G*G)/(2.+G*G)*(1.+c*c)/pow(1.+G*G-2.*G*c,1.5),t0=0.;for(int i=0;i<40;i++){float q=(float(i)+1.)/40.,t1=T*q*q,dt=t1-t0;vec3 x=p+d*(t0+dt*.5);t0=t1;float r=length(x),mu=dot(x,s)/r;med(r-R0,g,m,e);vec3 tr=exp(-e*dt);L+=th*((g*pr+m*pm)*left(r,mu)+(g+m)*many(r-R0,mu))*(1.-tr)/e;th*=tr;}o=vec4(L,1.-dot(th,vec3(.3,.5,.2)));}`, { tT: { value: this.tT.texture }, tM: { value: this.tM.texture }, uS: { value: new T.Vector2(1, 0) }, uH: { value: 1 } });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); g.boundingSphere = new T.Sphere(v3(), 1e9);
    this.u = { ...AIR, uR: { value: v3() }, uU: { value: v3() }, uF: { value: v3() }, tDome: { value: null }, uDome: { value: new T.Vector4(0, 0, 0, 0) }, uStars: { value: 0 }, uDisc: { value: 1 } };
    this.mat = new T.ShaderMaterial({
      glslVersion: T.GLSL3, uniforms: this.u, depthWrite: false, depthFunc: T.LessEqualDepth, vertexShader: 'uniform vec3 uR,uU,uF;out vec3 vD;void main(){vD=uF+position.x*uR+position.y*uU;gl_Position=vec4(position.xy,1.,1.);}',
      fragmentShader: /* glsl */`precision highp float;layout(location=0) out highp vec4 o;in vec3 vD;uniform sampler2D tDome;uniform vec4 uDome;uniform float uStars,uDisc;${AIR_GLSL}
      float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      void main(){vec3 d=normalize(vD);vec3 q=vec3(d.x,max(d.y,-.004),d.z);vec4 k=skyA(q);vec3 c=k.rgb*uHaze;float m=dot(d,uSun);
        if(uStars>0.){vec3 a=abs(d);vec2 p=a.x>a.y&&a.x>a.z?d.yz/a.x:a.y>a.z?d.xz/a.y+7.:d.xy/a.z+13.;p*=190.;vec2 i=floor(p),f=fract(p)-.5;float r=h21(i);if(r>.965){vec2 w=(vec2(h21(i+3.),h21(i+9.))-.5)*.6;float s=smoothstep(.16,.0,length(f-w))*pow((r-.965)/.035,4.);c+=s*uStars*vec3(.8,.9,1.)*smoothstep(.05,.5,d.y);}}
        // the sun: a disc that darkens towards its rim, and the dust close around it alight
        float x=clamp((1.-m)/5.2e-5,0.,1.),disc=smoothstep(1.,.86,x)*(.45+.55*sqrt(max(1.-x,0.)));
        if(uDome.x>0.){float el=asin(clamp(d.y,-1.,1.))/1.5708;float az=atan(d.z,d.x)/6.2831853+uDome.y;vec2 uv=vec2(az,clamp((el-uDome.z)/uDome.w,0.,1.));if(uv.y>0.&&uv.y<1.){vec4 C=vec4(textureLod(tDome,vec2(uv.x,.5+uv.y*.499),0.).rgb,textureLod(tDome,vec2(uv.x,uv.y*.499),0.).g);vec3 cl=C.rgb*C.rgb*4.;float A=C.a*C.a*mix(smoothstep(.0,.85,C.a),1.,uDome.x)*uDome.x*smoothstep(1.,.70,uv.y);c=mix(c,cl,A);disc*=1.-A;}}
        float mm=max(m,0.);c+=uSunC*disc*70.*uDisc+uSunC*(pow(mm,2600.)*.9+pow(mm,420.)*.22+pow(mm,60.)*.035)*uDisc;o=vec4(c,1.);}` });
    this.mesh = new T.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.matrixAutoUpdate = false;
    // the sky as the water sees it: clouds and all, out of the picture that is kept of everything around you
    this.twin = new T.Mesh(g, new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: { uR: this.u.uR, uU: this.u.uU, uF: this.u.uF, ...EYE }, depthWrite: false, depthFunc: T.LessEqualDepth, vertexShader: this.mat.vertexShader, fragmentShader: `precision highp float;layout(location=0) out highp vec4 o;in vec3 vD;${EYE_GLSL}void main(){vec3 d=normalize(vD);d.y=max(d.y,.004);o=vec4(around(normalize(d),0.),1.);}` })); this.twin.frustumCulled = false; this.twin.renderOrder = 5; this.twin.matrixAutoUpdate = false; this.twin.layers.set(1);
  }
  // what the air leaves of the sun at a height, worked out the plain way
  left(alt, mu) { const A = this.at.uAt.value, r = 6360 + alt, b = r * mu, t = -b + Math.sqrt(b * b - (r * r - 6460 * 6460)), n = 60, dt = t / n, s = [0, 0, 0], tn = this.at.uTint.value.toArray(); for (let i = 0; i < n; i++) { const x = (i + .5) * dt, h = Math.sqrt(r * r + x * x + 2 * r * mu * x) - 6360, g = Math.exp(-h / 8), k = Math.exp(-h / A.y) * A.x, z = Math.max(0, 1 - Math.abs(h - 25) / 15); [5.802e-3, 13.558e-3, 33.1e-3].forEach((q, c) => { s[c] += (q * g + (3.996e-3 * tn[c] + .44e-3) * k + [.650e-3, 1.881e-3, .085e-3][c] * z) * dt; }); } return s.map(x => Math.exp(-x)); }
  look(km) { this.mV.uniforms.uH.value = this.km = km; this.gfx.pass(this.mV, this.tV); this.gfx.r.setRenderTarget(null); }
  // the sky follows you up and down
  rise(y) { const km = Math.max(.25, y / 1000); if (Math.abs(km - this.km) > .02) this.look(km); }
  // w: the battlefield
  use(w) {
    const A = w.air, el = A.el * Math.PI / 180, r = this.gfx.r; this.w = w; { const H = A.deep ?? 1.6; this.at.uAt.value.set(A.dust / (4.436e-3 * H * Math.exp(-A.km / H)), H, A.fwd ?? .8, .3); } this.at.uTint.value.set(...(A.tint || [1, 1, 1])); this.gfx.pass(this.mT, this.tT); this.gfx.pass(this.mM, this.tM); this.mV.uniforms.uS.value.set(Math.cos(el), Math.sin(el)); this.look(A.km);
    const a = w.az * Math.PI / 180, kk = v3(...(w.skyK || [1, 1, 1])), sun = this.left(A.km, Math.sin(el)); AIR.uSun.value.set(Math.cos(el) * Math.cos(a), Math.sin(el), Math.cos(el) * Math.sin(a)); AIR.uSunC.value.fromArray(sun).multiplyScalar(E0 * (w.sunK || 1)); AIR.uHaze.value.set(E0, E0, E0).multiply(kk);
    // read the sky back and boil it down to nine numbers: the light that falls on a surface from every side, sunlit ground below included
    const H = this.gfx.half, B = H ? new Uint16Array(NA * NE * 4) : new Uint8Array(NA * NE * 4); r.readRenderTargetPixels(this.tV, 0, 0, NA, NE, B); const at = (e, i, c) => { const v = B[(e * NA + i) * 4 + c]; return H ? half(v) : v / 255; }, S = Array.from({ length: 9 }, () => [0, 0, 0]), W = [1, 2 / 3, 2 / 3, 2 / 3, .25, .25, .25, .25, .25], EL = k => -.02 + 1.5907963 * (k / (NE - 1)) ** 2, AZ = k => Math.PI * (k / (NA - 1)) ** 2, up = [0, 0, 0];
    const put = (x, y, z, c, q) => { const Y = [.282095, .488603 * y, .488603 * z, .488603 * x, 1.092548 * x * y, 1.092548 * y * z, .315392 * (3 * z * z - 1), 1.092548 * x * z, .546274 * (x * x - y * y)]; for (let k = 0; k < 9; k++) for (let i = 0; i < 3; i++) S[k][i] += Y[k] * W[k] * c[i] * q; };
    for (let e = 0; e < NE - 1; e++) { const a0 = EL(e), a1 = EL(e + 1), m = (a0 + a1) / 2; if (m < 0) continue; for (let i = 0; i < NA - 1; i++) { const z0 = AZ(i), z1 = AZ(i + 1), z = (z0 + z1) / 2, q = Math.cos(m) * (a1 - a0) * (z1 - z0), c = [0, 1, 2].map(k => (at(e, i, k) + at(e + 1, i, k) + at(e, i + 1, k) + at(e + 1, i + 1, k)) / 4); for (const s of [1, -1]) put(Math.cos(m) * Math.cos(z), Math.sin(m), s * Math.cos(m) * Math.sin(z), c, q); for (let k = 0; k < 3; k++) up[k] += 2 * c[k] * Math.sin(m) * q; } }
    const G = (A.ground || [.4, .3, .2]).map((g, k) => g * (sun[k] * Math.sin(el) + up[k]) / Math.PI); for (let i = 0; i < 16; i++) for (let j = 0; j < 32; j++) { const mu = (i + .5) / 16, ph = (j + .5) / 32 * 6.28318, q = Math.sqrt(1 - mu * mu); put(q * Math.cos(ph), -mu, q * Math.sin(ph), G, 2 * Math.PI / 512); }
    // the table has the sun along x: turn the nine numbers to where it really is
    const c = Math.cos(a), q = Math.sin(a), U = AIR.uSH.value, K = E0 * (w.ambK || 1), set = (i, f) => U[i].set(f(0), f(1), f(2)).multiplyScalar(K).multiply(kk);
    set(0, i => S[0][i]); set(1, i => S[1][i]); set(3, i => S[3][i] * c - S[2][i] * q); set(2, i => S[3][i] * q + S[2][i] * c); set(4, i => S[4][i] * c - S[5][i] * q); set(5, i => S[4][i] * q + S[5][i] * c); set(6, i => S[6][i]); set(7, i => S[7][i]); set(8, i => S[8][i]);
    AIR.uFog.value.set(w.fog[0], w.fog[1], w.fog[2], w.fog[3] ?? 1); AIR.uFogT.value.set(...(w.fogT || [1, 1.35, 2.1])); AIR.uMist.value.set(...(w.mist || [0, 30, 0]), 0); this.u.uStars.value = w.stars || 0; this.sum = { sun, up, S };
  }
  dome(tex, o) { this.u.tDome.value = tex; this.u.uDome.value.set(tex ? o[0] : 0, o ? o[1] : 0, o ? o[2] : 0, o ? o[3] : 1); }
  see(cam) { const e = cam.matrixWorld.elements, t = Math.tan(cam.fov * Math.PI / 360) / cam.zoom, u = this.u; u.uR.value.set(e[0], e[1], e[2]).multiplyScalar(t * cam.aspect); u.uU.value.set(e[4], e[5], e[6]).multiplyScalar(t); u.uF.value.set(-e[8], -e[9], -e[10]); AIR.uCam.value.setFromMatrixPosition(cam.matrixWorld); }
}
