// noise in a box, for clouds, smoke and fire
#pragma once
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <vector>
#include <string>
#include <cstring>
#include <cstdint>
#include <algorithm>
#include <functional>
using namespace std;typedef float f32;
static inline f32 clampf(f32 x,f32 a,f32 b){return x<a?a:x>b?b:x;}static inline f32 sat(f32 x){return clampf(x,0,1);}static inline f32 mixf(f32 a,f32 b,f32 t){return a+(b-a)*t;}static inline f32 sstep(f32 a,f32 b,f32 x){f32 t=sat((x-a)/(b-a));return t*t*(3-2*t);}
static inline uint32_t hsh(uint32_t x){x^=x>>16;x*=0x7feb352dU;x^=x>>15;x*=0x846ca68bU;x^=x>>16;return x;}static inline uint32_t h4(int i,int j,int k,uint32_t s){return hsh((uint32_t)i*73856093u^hsh((uint32_t)j*19349663u^hsh((uint32_t)k*83492791u+s)));}static inline f32 u01(uint32_t h){return (h&0xffffff)/16777216.f;}static inline int wr(int a,int n){a%=n;return a<0?a+n:a;}
static f32 perlin(f32 x,f32 y,f32 z,int n,uint32_t s){int i=floorf(x),j=floorf(y),k=floorf(z);f32 fx=x-i,fy=y-j,fz=z-k;auto g=[&](int a,int b,int c){uint32_t h=h4(wr(i+a,n),wr(j+b,n),wr(k+c,n),s);f32 u=u01(h)*2-1,p=u01(hsh(h+9))*6.2831853f,r=sqrtf(1-u*u);return (fx-a)*r*cosf(p)+(fy-b)*r*sinf(p)+(fz-c)*u;};auto q=[](f32 t){return t*t*t*(t*(t*6-15)+10);};f32 a=q(fx),b=q(fy),c=q(fz);return mixf(mixf(mixf(g(0,0,0),g(1,0,0),a),mixf(g(0,1,0),g(1,1,0),a),b),mixf(mixf(g(0,0,1),g(1,0,1),a),mixf(g(0,1,1),g(1,1,1),a),b),c)*1.6f;}
static f32 wor(f32 x,f32 y,f32 z,int n,uint32_t s){int i=floorf(x),j=floorf(y),k=floorf(z);f32 m=9;for(int c=-1;c<=1;c++)for(int b=-1;b<=1;b++)for(int a=-1;a<=1;a++){uint32_t h=h4(wr(i+a,n),wr(j+b,n),wr(k+c,n),s);f32 dx=i+a+u01(h)-x,dy=j+b+u01(hsh(h+5))-y,dz=k+c+u01(hsh(h+11))-z;m=min(m,dx*dx+dy*dy+dz*dz);}return 1-min(1.f,sqrtf(m));}
struct Box{int n;vector<f32>d;f32 at(f32 x,f32 y,f32 z)const{x=(x-floorf(x))*n;y=(y-floorf(y))*n;z=(z-floorf(z))*n;int i=x,j=y,k=z;f32 fx=x-i,fy=y-j,fz=z-k;if(i>=n)i=0;if(j>=n)j=0;if(k>=n)k=0;int i1=i+1==n?0:i+1,j1=j+1==n?0:j+1,k1=k+1==n?0:k+1;i%=n;j%=n;k%=n;auto g=[&](int a,int b,int c){return d[((size_t)c*n+b)*n+a];};return mixf(mixf(mixf(g(i,j,k),g(i1,j,k),fx),mixf(g(i,j1,k),g(i1,j1,k),fx),fy),mixf(mixf(g(i,j,k1),g(i1,j,k1),fx),mixf(g(i,j1,k1),g(i1,j1,k1),fx),fy),fz);}};
static Box make(int n,function<f32(f32,f32,f32)>f){Box b;b.n=n;b.d.resize((size_t)n*n*n);
  #pragma omp parallel for schedule(dynamic)
  for(int k=0;k<n;k++)for(int j=0;j<n;j++)for(int i=0;i<n;i++)b.d[((size_t)k*n+j)*n+i]=f((i+.5f)/n,(j+.5f)/n,(k+.5f)/n);return b;}
static f32 pf(f32 x,f32 y,f32 z,int c,int o,uint32_t s,f32 g=.5f){f32 a=1,t=0,w=0;for(int i=0;i<o;i++){t+=a*perlin(x*c,y*c,z*c,c,s+i);w+=a;a*=g;c*=2;}return t/w;}
static f32 wf(f32 x,f32 y,f32 z,int c,int o,uint32_t s,f32 g=.5f){f32 a=1,t=0,w=0;for(int i=0;i<o;i++){t+=a*wor(x*c,y*c,z*c,c,s+i);w+=a;a*=g;c*=2;}return t/w;}
