// What shiny things see: a small picture all the way round your jet, of the land as it lies, the clouds as they stand and the sky behind them.
// A sixteenth of it is drawn afresh in every picture, so metal, glass and water always mirror the place they are in
import * as T from '../lib/three.module.min.js';
import { AIR, AIR_GLSL } from './air.js';
import { CLOUD } from './clouds.js';
export const EYE = { tPr: { value: null } };
export const EYE_GLSL = /* glsl */`uniform sampler2D tPr;
vec3 around(vec3 d,float l){return textureLod(tPr,vec2(atan(d.z,d.x)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.14159265+.5),l).rgb;}
`;
const W = 256, H = 128, PART = 16;
export class Mirror {
  constructor(q, type) {
    this.i = 0; this.full = true; this.rt = new T.WebGLRenderTarget(W, H, { type, format: T.RGBAFormat, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, depthBuffer: false, generateMipmaps: true, colorSpace: T.NoColorSpace, wrapS: T.RepeatWrapping, wrapT: T.ClampToEdgeWrapping }); EYE.tPr.value = this.rt.texture;
    const V = () => new T.Vector3(); this.u = { ...AIR, tDome: { value: null }, uDome: { value: new T.Vector4() }, tL: { value: null }, tN: { value: null }, tM: { value: null }, tSt: { value: null }, uSt: { value: new T.Vector2() }, uLo: { value: new T.Vector3() }, cWood: { value: V() }, cSoil: { value: V() }, cBounce: { value: V() }, cWet: { value: V() }, uEye: { value: V() }, tCD: { value: null }, tCL: { value: null }, tCN: { value: null }, tCM: { value: null }, tCB: { value: null }, uSpan: { value: new T.Vector4() }, uMood: { value: new T.Vector4() }, uOff: { value: V() }, uSnow: { value: 1e9 } };
    this.mat = new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: this.u, depthTest: false, depthWrite: false, defines: { CLOUDS: 1 }, vertexShader: 'out vec2 vU;void main(){vU=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `precision highp float;layout(location=0) out highp vec4 o;in vec2 vU;uniform sampler2D tDome,tL,tN,tM,tSt;uniform vec4 uDome;uniform vec2 uSt;uniform vec3 uLo,cWood,cSoil,cBounce,cWet,uEye;uniform float uSnow;${AIR_GLSL}
      #ifdef CLOUDS
      ${CLOUD}
      #endif
      float gr(vec2 p){return textureLod(tL,(p+10.)/40960.,0.).g+uLo.x;}
      void main(){float az=(vU.x-.5)*6.2831853,el=(vU.y-.5)*3.14159265;vec3 d=vec3(cos(el)*cos(az),sin(el),cos(el)*sin(az)),c;float k=16.,k0=0.;bool hit=false;for(int i=0;i<22;i++){vec3 q=uEye+d*k;if(q.y>uLo.y&&d.y>0.)break;if(q.y<max(gr(q.xz),uLo.z)){hit=true;break;}k0=k;k=k*1.28+12.;}
        if(!hit&&d.y<-.01){hit=true;k0=k;k=min((uEye.y-uLo.x)/-d.y,60000.);}
        if(hit){for(int i=0;i<5;i++){float m=(k+k0)*.5;vec3 q=uEye+d*m;if(q.y<max(gr(q.xz),uLo.z))k=m;else k0=m;}vec3 q=uEye+d*k;vec2 w=(q.xz+10.)/40960.;float g=gr(q.xz);vec4 a=textureLod(tN,w,1.);vec3 N;N.xz=a.rg*2.-1.;N.y=sqrt(max(.03,1.-dot(N.xz,N.xz)));vec3 M=textureLod(tM,w,2.).rgb;float s=length(N.xz)/N.y;
          vec3 al=textureLod(tSt,vec2((q.y-uSt.x)*uSt.y,.5),1.5).rgb*.72;al=mix(al,cSoil*.8,smoothstep(.7,.3,s)*.7);al=mix(al,cWood*.7,smoothstep(.3,.65,M.g));al=mix(al,vec3(.88,.9,.94),smoothstep(uSnow,uSnow+260.,q.y)*smoothstep(1.7,.8,s));
          c=al*(uSunC*max(dot(N,uSun),0.)*a.b*cloudSun(q,2.)/PI+sky9(N)*(.35+.65*M.r)+cBounce*uSunC*uSun.y*.5*(1.-M.r));if(g<uLo.z){vec3 r=reflect(d,vec3(0.,1.,0.));c=mix(cWet*(uSunC*uSun.y*.3+sky9(vec3(0.,1.,0.))),skyL(r),.03+.97*pow(1.-abs(d.y),5.));}
          vec3 rel=d*k,e=exp(-airTo(rel,k)*uFogT);c=c*e+inAir(rel,k)*(1.-e);}
        else{c=skyL(vec3(d.x,max(d.y,0.),d.z));if(uDome.x>0.&&d.y>0.){vec2 uv=vec2(atan(d.z,d.x)/6.2831853+uDome.y,clamp((asin(d.y)/1.5708-uDome.z)/uDome.w,0.,1.));if(uv.y<1.){vec3 e=textureLod(tDome,vec2(uv.x,.5+uv.y*.499),0.).rgb;float a=textureLod(tDome,vec2(uv.x,uv.y*.499),0.).g;c=mix(c,e*e*4.,a*a*uDome.x*smoothstep(1.,.70,uv.y));}}float m=max(dot(d,uSun),0.);c+=uSunC*(pow(m,220.)*.5+pow(m,24.)*.05);}
        #ifdef CLOUDS
        {vec3 e=d+(1.-step(1e-5,abs(d)))*2e-5,v=1./e,cam=uEye+uOff,L=vec3(0.),up=sky9(vec3(0.,1.,0.));float ta=(uSpan.x-uEye.y)*v.y,tb=(uSpan.y-uEye.y)*v.y,t=max(min(ta,tb),0.),t1=min(max(ta,tb),hit?k:32000.),T=1.,Z=0.;
          if(t<t1){for(int i=0;i<36;i++){if(t>=Be&&!seek(cam,e,v,t)){if(t>t1)break;continue;}vec3 w=cam+e*t,q=cell(w);float a=textureLod(tCD,q,0.).r,vs=B2.w;if(a<.5){float s=1.-2.*a;t+=max(s*s*B0.w*.92,max(vs,t*.008));if(t>t1)break;continue;}
            float ds=max(vs*2.5,t*.02),x=exp(-(a*2.-1.)*.06*ds);vec4 g=textureLod(tCL,q,0.);L+=T*(1.-x)*(uSunC*.0796*g.g*g.g*4.4+(up*g.b*.9+cBounce*uSunC*uSun.y*.1*(1.-g.b)))*mix(uMood.y,1.,smoothstep(.02,.30,(w.y-Bo.y)/B3.y))*uMood.z*B3.w;Z+=T*(1.-x)*t;T*=x;if(T<.03)break;t+=ds;if(t>t1)break;}
          if(T<.99){Z/=1.-T;vec3 rel=d*Z,e=exp(-airTo(rel,Z)*uFogT);c=c*T+L*e+inAir(rel,Z)*(1.-e)*(1.-T);}}}
        #endif
        o=vec4(min(c,vec3(40.)),1.);}` });
  }
  field(land, air, sky) {
    const u = this.u, w = land.w, L = land.u, C = sky && sky.c; u.tDome.value = air.u.tDome.value; u.uDome.value = air.u.uDome.value; u.tL.value = land.tL; u.tN.value = land.tN; u.tM.value = land.tM; u.tSt.value = land.tSt; u.uSt.value = L.uSt.value; u.uLo.value.set(land.lo, land.hi, w.water ?? -1e5); u.cWood.value = L.cWood.value; u.cSoil.value = L.cSoil.value; u.cBounce.value = L.cBounce.value; u.uSnow.value = w.snowLine || 1e9; if (w.wet) { const c = new T.Color(w.wet.deep); u.cWet.value.set(c.r, c.g, c.b); }
    for (const k of ['tCD', 'tCL', 'tCN', 'tCM', 'tCB', 'uSpan', 'uMood', 'uOff']) if (C) u[k].value = C.u[k].value; if (!!C !== !!this.mat.defines.CLOUDS) { if (C) this.mat.defines.CLOUDS = 1; else delete this.mat.defines.CLOUDS; this.mat.needsUpdate = true; } this.full = true;
  }
  // p: where the looker is
  draw(gfx, p) { this.u.uEye.value.copy(p); const rt = this.rt, w = W / PART; if (this.full) { rt.scissorTest = false; this.full = false; } else { rt.scissorTest = true; rt.scissor.set(this.i * w, 0, w, H); this.i = (this.i * 1 + 1) % PART; } gfx.pass(this.mat, rt); }
}
