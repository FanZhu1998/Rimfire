// distance (in cells) to a set of marked cells on the torus, by sweeping vectors to the nearest one
#pragma once
#include "terra.hpp"
static Grid distField(const vector<uint8_t>&on,int n,vector<int>*nearest=nullptr){struct P{short x,y;};const short B=20000;vector<P>g((size_t)n*n);for(size_t k=0;k<g.size();k++)g[k]=on[k]?P{0,0}:P{B,B};
  auto cmp=[&](int i,int j,int dx,int dy){P&p=g[(size_t)j*n+i];P o=g[(size_t)wrap(j+dy,n)*n+wrap(i+dx,n)];if(o.x==B)return;int x=o.x+dx,y=o.y+dy;if(p.x==B||x*x+y*y<p.x*p.x+p.y*p.y){p.x=x;p.y=y;}};
  for(int r=0;r<2;r++){for(int j=0;j<n;j++){for(int i=0;i<n;i++){cmp(i,j,-1,0);cmp(i,j,0,-1);cmp(i,j,-1,-1);cmp(i,j,1,-1);}for(int i=n-1;i>=0;i--)cmp(i,j,1,0);}
    for(int j=n-1;j>=0;j--){for(int i=n-1;i>=0;i--){cmp(i,j,1,0);cmp(i,j,0,1);cmp(i,j,-1,1);cmp(i,j,1,1);}for(int i=0;i<n;i++)cmp(i,j,-1,0);}}
  Grid d((size_t)n*n);if(nearest)nearest->resize(d.size());for(size_t k=0;k<d.size();k++){d[k]=sqrtf((f32)g[k].x*g[k].x+(f32)g[k].y*g[k].y);if(nearest)(*nearest)[k]=wrap((int)(k/n)+g[k].y,n)*n+wrap((int)(k%n)+g[k].x,n);}return d;}
// distance to a closed or world-crossing curve given as points in metres (sub-cell exact near the curve)
struct Curve{vector<f32>x,z;f32 L;};
static void mark(vector<uint8_t>&on,int n,const Curve&c){f32 cell=c.L/n;for(size_t k=0;k<c.x.size();k++)on[(size_t)wrap((int)floorf(c.z[k]/cell),n)*n+wrap((int)floorf(c.x[k]/cell),n)]=1;}
static Grid curveDist(const Curve&c,int n,Grid*along=nullptr){f32 cell=c.L/n;vector<uint8_t>on((size_t)n*n,0);vector<int>own((size_t)n*n,-1);for(size_t k=0;k<c.x.size();k++){size_t m=(size_t)wrap((int)floorf(c.z[k]/cell),n)*n+wrap((int)floorf(c.x[k]/cell),n);on[m]=1;own[m]=k;}vector<int>nr;Grid d=distField(on,n,&nr);if(along)along->resize(d.size());
  #pragma omp parallel for
  for(size_t k=0;k<d.size();k++){int o=own[nr[k]];if(o<0)continue;f32 px=(k%n+.5f)*cell,pz=(k/n+.5f)*cell;f32 b=1e18;int bo=o;int N=c.x.size();for(int q=o-14;q<=o+14;q++){int w=wrap(q,N);f32 dx=px-c.x[w],dz=pz-c.z[w];dx-=c.L*roundf(dx/c.L);dz-=c.L*roundf(dz/c.L);f32 e=dx*dx+dz*dz;if(e<b){b=e;bo=w;}}d[k]=sqrtf(b);if(along)(*along)[k]=bo;}
  return d;}
