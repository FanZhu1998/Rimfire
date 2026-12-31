#include "cl.hpp"
// eight pieces of cloud, each looked at from the front, with the light that gets through from right, left, above, below and the front
int main(){const int PX=256,NZ=128;Box A=make(96,[](f32 x,f32 y,f32 z){return pf(x,y,z,4,5,1)*.5f+.5f;}),W=make(96,[](f32 x,f32 y,f32 z){return wf(x,y,z,5,4,50);}),D=make(64,[](f32 x,f32 y,f32 z){return wf(x,y,z,6,3,90);});vector<uint8_t>a(PX*4*PX*2*3),b(a.size());
  for(int s=0;s<8;s++){bool flat=s>=6;struct S{f32 x,y,z,r;};vector<S>B;uint32_t h=hsh(s*771+3);auto R=[&]{h=hsh(h+77);return u01(h);};int nb=flat?14:16;for(int i=0;i<nb;i++){f32 an=R()*6.283f,q=sqrtf(R());f32 rx=flat?.36f:.30f,ry=flat?.10f:.21f;f32 r=(flat?.13f+.10f*R():.13f+.12f*R());B.push_back({.5f+cosf(an)*q*rx,(flat?.5f:.46f)+sinf(an)*q*ry+(flat?0:.05f*(1-q)),.5f+(R()-.5f)*.34f,r});}
    size_t M=(size_t)PX*PX*NZ;vector<f32>d(M),l[5];auto I=[&](int i,int j,int k){return ((size_t)k*PX+j)*PX+i;};f32 of=s*.37f;
    #pragma omp parallel for
    for(int k=0;k<NZ;k++)for(int j=0;j<PX;j++)for(int i=0;i<PX;i++){f32 x=(i+.5f)/PX,y=1-(j+.5f)/PX,z=(k+.5f)/NZ;f32 wx=x+.05f*(A.at(x*1.1f+of,y*1.1f,z*1.1f)-.5f)*2,wy=y+.05f*(A.at(x*1.1f,y*1.1f+of,z*1.1f+.5f)-.5f)*2;f32 m=0;for(auto&q:B){f32 dx=wx-q.x,dy=(wy-q.y)*(flat?1.7f:1.05f),dz=z-q.z;f32 e=1-(dx*dx+dy*dy+dz*dz)/(q.r*q.r);if(e>0)m=1-(1-m)*(1-sat(e)*.9f);}
      if(!flat)m*=sstep(.20f,.30f,wy+.03f*A.at(x*2,of,z*2));f32 w1=W.at(x*.9f+of,y*.9f,z*.9f),w2=D.at(x*1.7f,y*1.7f+of,z*1.7f),w3=A.at(x*3.1f,y*3.1f,z*3.1f+of);f32 v=m*1.22f-(1-w1)*(flat?1.25f:1.02f)-(1-w2)*.42f-(1-w3)*.22f+(flat?.16f:.10f);f32 ed=sat(min(min(x,1-x),min(y,1-y))/.05f);d[I(i,j,k)]=sat(v*(flat?1.3f:2.1f))*ed*(flat?.42f:1.f);}
    for(auto&q:l)q.assign(M,0);const f32 K=.060f;
    #pragma omp parallel for
    for(int k=0;k<NZ;k++){for(int j=0;j<PX;j++){f32 t=0;for(int i=PX-1;i>=0;i--){l[0][I(i,j,k)]=t;t+=d[I(i,j,k)]*K;}t=0;for(int i=0;i<PX;i++){l[1][I(i,j,k)]=t;t+=d[I(i,j,k)]*K;}}for(int i=0;i<PX;i++){f32 t=0;for(int j=0;j<PX;j++){l[2][I(i,j,k)]=t;t+=d[I(i,j,k)]*K;}t=0;for(int j=PX-1;j>=0;j--){l[3][I(i,j,k)]=t;t+=d[I(i,j,k)]*K;}}}
    #pragma omp parallel for
    for(int j=0;j<PX;j++)for(int i=0;i<PX;i++){f32 t=0;for(int k=0;k<NZ;k++){l[4][I(i,j,k)]=t;t+=d[I(i,j,k)]*K*2;}}
    auto ms=[](f32 o){return .46f*expf(-o)+.30f*expf(-o*.33f)+.24f*expf(-o*.10f);};int ox=(s%4)*PX,oy=(s/4)*PX;
    #pragma omp parallel for
    for(int j=0;j<PX;j++)for(int i=0;i<PX;i++){f32 tr=1,L[5]={0,0,0,0,0};for(int k=0;k<NZ&&tr>.005f;k++){f32 q=1-expf(-d[I(i,j,k)]*K*2*1.1f);if(q<=0)continue;f32 pw=1-.5f*expf(-d[I(i,j,k)]*5);for(int o=0;o<5;o++)L[o]+=tr*q*ms(l[o][I(i,j,k)])*pw;tr*=1-q;}f32 al=1-tr,v=al>.003f?1/al:0;int m=((oy+j)*PX*4+ox+i)*3;a[m]=sat(al)*255+.5f;a[m+1]=sat(L[0]*v)*255+.5f;a[m+2]=sat(L[1]*v)*255+.5f;b[m]=sat(L[2]*v)*255+.5f;b[m+1]=sat(L[3]*v)*255+.5f;b[m+2]=sat(L[4]*v)*255+.5f;}}
  for(int z=0;z<2;z++){FILE*f=fopen(z?"out/puff.b.ppm":"out/puff.a.ppm","wb");fprintf(f,"P6\n%d %d\n255\n",PX*4,PX*2);auto&q=z?b:a;fwrite(q.data(),1,q.size(),f);fclose(f);}puts("puffs");}
