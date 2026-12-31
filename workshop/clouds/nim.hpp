// nim.hpp: noise shared with the game (js/clouds.js builds the very same box of numbers), grids that repeat sideways, distances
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
static const f32 PI=3.14159265f;
static inline f32 clampf(f32 x,f32 a,f32 b){return x<a?a:x>b?b:x;}static inline f32 sat(f32 x){return clampf(x,0,1);}static inline f32 mixf(f32 a,f32 b,f32 t){return a+(b-a)*t;}static inline f32 sstep(f32 a,f32 b,f32 x){f32 t=sat((x-a)/(b-a));return t*t*(3-2*t);}
static inline uint32_t hsh(uint32_t x){x^=x>>16;x*=0x7feb352dU;x^=x>>15;x*=0x846ca68bU;x^=x>>16;return x;}
static inline uint32_t h4(int i,int j,int k,uint32_t s){return hsh((uint32_t)i*73856093u^hsh((uint32_t)j*19349663u^hsh((uint32_t)k*83492791u+s)));}
static inline f32 u01(uint32_t h){return (h&0xffffff)/16777216.f;}static inline int wr(int a,int n){a%=n;return a<0?a+n:a;}
struct Rng{uint32_t s;f32 operator()(){s=s*1664525u+1013904223u;uint32_t v=s;v^=v>>16;v*=0x7feb352dU;v^=v>>15;return (v>>8)/16777216.f;}f32 operator()(f32 a,f32 b){return a+(b-a)*(*this)();}};
// ---- a box of noise, n cells a side, that repeats every way. Worley by splatting: each point visits only the cells it can reach
struct Box{int n;vector<f32>d;f32 at(f32 x,f32 y,f32 z)const{x=(x-floorf(x))*n-.5f;y=(y-floorf(y))*n-.5f;z=(z-floorf(z))*n-.5f;int i=floorf(x),j=floorf(y),k=floorf(z);f32 fx=x-i,fy=y-j,fz=z-k;int i0=wr(i,n),j0=wr(j,n),k0=wr(k,n),i1=wr(i+1,n),j1=wr(j+1,n),k1=wr(k+1,n);auto g=[&](int a,int b,int c){return d[((size_t)c*n+b)*n+a];};return mixf(mixf(mixf(g(i0,j0,k0),g(i1,j0,k0),fx),mixf(g(i0,j1,k0),g(i1,j1,k0),fx),fy),mixf(mixf(g(i0,j0,k1),g(i1,j0,k1),fx),mixf(g(i0,j1,k1),g(i1,j1,k1),fx),fy),fz);}};
static void worley(Box&b,int c,uint32_t seed){int n=b.n;f32 s=(f32)n/c;b.d.assign((size_t)n*n*n,1.f);int R=(int)ceilf(s*1.0f);for(int k=0;k<c;k++)for(int j=0;j<c;j++)for(int i=0;i<c;i++){uint32_t h=h4(i,j,k,seed);f32 px=(i+u01(h))*s,py=(j+u01(hsh(h+5)))*s,pz=(k+u01(hsh(h+11)))*s;int x0=floorf(px),y0=floorf(py),z0=floorf(pz);for(int z=z0-R;z<=z0+R;z++){f32 dz=(z+.5f-pz)/s;for(int y=y0-R;y<=y0+R;y++){f32 dy=(y+.5f-py)/s;f32 q=dz*dz+dy*dy;if(q>=1)continue;size_t o=((size_t)wr(z,n)*n+wr(y,n))*n;for(int x=x0-R;x<=x0+R;x++){f32 dx=(x+.5f-px)/s,e=q+dx*dx;f32&t=b.d[o+wr(x,n)];if(e<t)t=e;}}}}for(f32&t:b.d)t=1-sqrtf(t);}
static void perlin(Box&b,int c,uint32_t seed){int n=b.n;b.d.resize((size_t)n*n*n);vector<f32>G((size_t)c*c*c*3);for(int k=0;k<c;k++)for(int j=0;j<c;j++)for(int i=0;i<c;i++){uint32_t h=h4(i,j,k,seed);f32 u=u01(h)*2-1,p=u01(hsh(h+9))*2*PI,r=sqrtf(1-u*u);f32*g=&G[((size_t)(k*c+j)*c+i)*3];g[0]=r*cosf(p);g[1]=r*sinf(p);g[2]=u;}
  auto q=[](f32 t){return t*t*t*(t*(t*6-15)+10);};for(int z=0;z<n;z++)for(int y=0;y<n;y++)for(int x=0;x<n;x++){f32 X=(x+.5f)/n*c,Y=(y+.5f)/n*c,Z=(z+.5f)/n*c;int i=X,j=Y,k=Z;f32 fx=X-i,fy=Y-j,fz=Z-k;auto g=[&](int a,int b2,int e){const f32*p=&G[((size_t)(((k+e)%c)*c+(j+b2)%c)*c+(i+a)%c)*3];return (fx-a)*p[0]+(fy-b2)*p[1]+(fz-e)*p[2];};f32 a=q(fx),b3=q(fy),e=q(fz);b.d[((size_t)z*n+y)*n+x]=mixf(mixf(mixf(g(0,0,0),g(1,0,0),a),mixf(g(0,1,0),g(1,1,0),a),b3),mixf(mixf(g(0,0,1),g(1,0,1),a),mixf(g(0,1,1),g(1,1,1),a),b3),e)*1.6f;}}
// what the game keeps in its small box: r billows on billows, g finer ones, b torn threads
static const int BN=64;struct Noise{Box r,g,b;};
static Noise makeNoise(){Noise N;Box t;t.n=N.r.n=N.g.n=N.b.n=BN;size_t m=(size_t)BN*BN*BN;auto sum=[&](Box&o,int c,int oct,uint32_t s,f32 gain,bool wor){o.d.assign(m,0);f32 a=1,w=0;for(int k=0;k<oct;k++){if(wor)worley(t,c,s+k);else perlin(t,c,s+k);for(size_t i=0;i<m;i++)o.d[i]+=a*t.d[i];w+=a;a*=gain;c*=2;}for(f32&x:o.d)x/=w;};
  // spread the values out: two in a hundred fall off either end
  auto spread=[&](Box&o){vector<int>H(1024,0);for(f32 x:o.d)H[(int)clampf((x+1)*512,0,1023)]++;int n=0,lo=0,hi=1023;while(n<m*.02)n+=H[lo++];n=0;while(n<m*.02)n+=H[hi--];f32 A=lo/512.f-1,B=(hi+1)/512.f-1;for(f32&x:o.d)x=roundf(sat((x-A)/(B-A))*255)/255;printf("noise %.3f..%.3f\n",A,B);};
  Box p;p.n=BN;sum(p,3,3,1,.5f,false);sum(N.r,4,3,50,.45f,true);for(size_t i=0;i<m;i++)N.r.d[i]+=p.d[i]*.38f;sum(N.g,4,3,90,.5f,true);sum(N.b,5,3,7,.55f,false);spread(N.r);spread(N.g);spread(N.b);return N;}
// ---- exact distances to a set of cells, on a grid that repeats in x and z. (Felzenszwalb and Huttenlocher, one axis at a time)
static void edt1(const f32*f,f32*d,int n,f32 w2,vector<int>&v,vector<f32>&z){int k=0;v[0]=0;z[0]=-1e20f;z[1]=1e20f;for(int q=1;q<n;q++){f32 s;for(;;){int p=v[k];s=((f[q]+w2*q*q)-(f[p]+w2*p*p))/(2*w2*(q-p));if(s<=z[k]&&k>0)k--;else break;}if(s<=z[k]){v[0]=q;z[0]=-1e20f;z[1]=1e20f;k=0;}else{k++;v[k]=q;z[k]=s;z[k+1]=1e20f;}}k=0;for(int q=0;q<n;q++){while(z[k+1]<q)k++;f32 e=q-v[k];d[q]=w2*e*e+f[v[k]];}}
struct Vol{int nx,ny,nz;vector<f32>d;size_t id(int i,int j,int k)const{return ((size_t)j*nz+k)*nx+i;}// j: up
  void set(int x,int y,int z,f32 v=0){nx=x;ny=y;nz=z;d.assign((size_t)x*y*z,v);}
  f32 at(f32 x,f32 y,f32 z)const{// x z in laps, y in shares of the height
    x=(x-floorf(x))*nx-.5f;z=(z-floorf(z))*nz-.5f;y=clampf(y*ny-.5f,0,ny-1.001f);int i=floorf(x),k=floorf(z),j=y;f32 fx=x-i,fz=z-k,fy=y-j;int i0=wr(i,nx),i1=wr(i+1,nx),k0=wr(k,nz),k1=wr(k+1,nz);const f32*A=&d[(size_t)j*nz*nx],*B=A+(size_t)nz*nx;auto g=[&](const f32*P){return mixf(mixf(P[(size_t)k0*nx+i0],P[(size_t)k0*nx+i1],fx),mixf(P[(size_t)k1*nx+i0],P[(size_t)k1*nx+i1],fx),fz);};return mixf(g(A),g(B),fy);}};
static void edt(Vol&V,f32 hx,f32 hy){int nx=V.nx,ny=V.ny,nz=V.nz;
  #pragma omp parallel
  {vector<f32>f(max(max(nx,nz)*3,ny)),d(f.size()),z(f.size()+2);vector<int>v(f.size()+1);
    #pragma omp for
    for(int j=0;j<ny;j++){for(int k=0;k<nz;k++){f32*r=&V.d[V.id(0,j,k)];for(int i=0;i<nx*3;i++)f[i]=r[i%nx];edt1(f.data(),d.data(),nx*3,hx*hx,v,z);for(int i=0;i<nx;i++)r[i]=d[i+nx];}
      for(int i=0;i<nx;i++){for(int k=0;k<nz*3;k++)f[k]=V.d[V.id(i,j,k%nz)];edt1(f.data(),d.data(),nz*3,hx*hx,v,z);for(int k=0;k<nz;k++)V.d[V.id(i,j,k)]=d[k+nz];}}
    #pragma omp for
    for(int k=0;k<nz;k++)for(int i=0;i<nx;i++){for(int j=0;j<ny;j++)f[j]=V.d[V.id(i,j,k)];edt1(f.data(),d.data(),ny,hy*hy,v,z);for(int j=0;j<ny;j++)V.d[V.id(i,j,k)]=d[j];}}}
