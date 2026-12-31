#pragma once
#include "dist.hpp"
// blocks of caprock standing on a plain: a flat lid, a wall, and the apron of rubble it stands in
struct Block{f32 x,z,r,asp,rot,top,wall/*share of the height that is wall*/;uint32_t s;int kind;};
static inline f32 blockDist(const Block&b,f32 px,f32 pz,f32 L){f32 dx=px-b.x,dz=pz-b.z;dx-=L*roundf(dx/L);dz-=L*roundf(dz/L);f32 R=b.r*2.4f+1500;if(fabsf(dx)>R*b.asp||fabsf(dz)>R*b.asp)return -1e6f;f32 f=1.f/b.r;f32 u=px/L,v=pz/L;int n1=max(3,(int)(L/(b.r*1.5f))),n2=max(6,(int)(L/(b.r*.55f)));dx+=b.r*.42f*gn(u*n1,v*n1,n1,b.s)+b.r*.17f*gn(u*n2,v*n2,n2,b.s+5);dz+=b.r*.42f*gn(u*n1,v*n1,n1,b.s+9)+b.r*.17f*gn(u*n2,v*n2,n2,b.s+14);f32 cs=cosf(b.rot),sn=sinf(b.rot),a=(dx*cs+dz*sn)/b.asp,c=(-dx*sn+dz*cs);a=fabsf(a);c=fabsf(c);f32 p=3.2f;f32 d=powf(powf(a*f,p)+powf(c*f,p),1/p);return (1-d)*b.r;}
