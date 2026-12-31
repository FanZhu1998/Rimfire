// What shiny things see: the sky of the battlefield above, its sunlit ground below, boiled down to a map of light from every side
import * as T from '../lib/three.module.min.js';
import { AIR, AIR_GLSL } from './air.js';
let gen = null, old = null;
export function envFrom(r, air, w) {
  gen = gen || new T.PMREMGenerator(r); const g = new T.SphereGeometry(50, 48, 32), c = new T.Color(w.col.bounce), m = new T.ShaderMaterial({ glslVersion: T.GLSL3, side: T.BackSide, depthWrite: false, uniforms: { ...air.u, cG: { value: new T.Vector3(c.r, c.g, c.b) } }, vertexShader: 'out vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `precision highp float;layout(location=0) out highp vec4 o;in vec3 vD;uniform sampler2D tDome;uniform vec4 uDome;uniform vec3 cG;${AIR_GLSL}
    void main(){vec3 d=normalize(vD);vec3 c=skyL(vec3(d.x,max(d.y,0.),d.z));if(uDome.x>0.&&d.y>0.){float el=asin(d.y)/1.5708;vec2 uv=vec2(atan(d.z,d.x)/6.2831853+uDome.y,clamp((el-uDome.z)/uDome.w,0.,1.));if(uv.y<1.){vec3 k=textureLod(tDome,vec2(uv.x,.5+uv.y*.499),0.).rgb;float da=textureLod(tDome,vec2(uv.x,uv.y*.499),0.).g;c=mix(c,k*k*4.,da*da*uDome.x*smoothstep(1.,.70,uv.y));}}
    vec3 gr=cG*.62*(uSunC*max(uSun.y,.06)/PI+sky9(vec3(0.,1.,0.)));gr=mix(gr,skyL(vec3(d.x,.01,d.z)),exp(-max(-d.y,0.)*7.));c=mix(gr,c,smoothstep(-.02,.03,d.y));float m=max(dot(d,uSun),0.);c+=uSunC*(pow(m,220.)*.9+pow(m,24.)*.06);o=vec4(min(c,vec3(60.)),1.);}` }), s = new T.Scene(); s.add(new T.Mesh(g, m)); const t = gen.fromScene(s, 0, .1, 100); g.dispose(); m.dispose(); if (old) old.dispose(); old = t; return t.texture;
}
