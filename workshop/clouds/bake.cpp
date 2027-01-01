// bake.cpp in.f32 nx ny nz h el az paths wrap out: lets sunlight and skylight wander about inside one cloud, and writes down how much gets where.
// in: how thick the cloud is, 0 to 1, layer by layer from the bottom. out: on cells twice as wide, the sun that comes straight in, the sun that has wandered, and the share of the sky
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <vector>
#include <string>
#include <algorithm>
#include <cstdint>
using namespace std;typedef float f32;static const f32 PI=3.14159265f;
struct Rng{uint32_t s;inline f32 operator()(){s^=s<<13;s^=s>>17;s^=s<<5;return (s>>8)*(1.f/16777216.f);}};
static inline uint32_t hsh(uint32_t x){x^=x>>16;x*=0x7feb352du;x^=x>>15;x*=0x846ca68bu;return x^(x>>16);}
int main(int c,char**v){int nx=atoi(v[2]),ny=atoi(v[3]),nz=atoi(v[4]);f32 h=atof(v[5]),el=atof(v[6])*PI/180,az=atof(v[7])*PI/180;int PATHS=atoi(v[8]);bool wrap=atoi(v[9]);string out=v[10];const f32 SIG=c>11?atof(v[11]):.065f,GE=.85f,K=1-GE,SM=SIG*K;
  size_t N=(size_t)nx*ny*nz;vector<f32>D(N),T(N);FILE*f=fopen(v[1],"rb");if(fread(D.data(),4,N,f)!=N)return 1;fclose(f);auto id=[&](int i,int j,int k){return ((size_t)j*nz+k)*nx+i;};
  auto wx=[&](int i){return wrap?((i%nx)+nx)%nx:i;};auto wz=[&](int k){return wrap?((k%nz)+nz)%nz:k;};auto in=[&](int i,int k){return i>=0&&k>=0&&i<nx&&k<nz;};
  f32 sx=cosf(el)*cosf(az),sy=sinf(el),sz=cosf(el)*sinf(az);f32 ds=h/sy;int n=max(2,(int)ceilf(ds/h*1.2f));
  for(int j=ny-1;j>=0;j--){
    #pragma omp parallel for
    for(int k=0;k<nz;k++)for(int i=0;i<nx;i++){f32 t=0;for(int m=0;m<n;m++){f32 q=(m+.5f)/n,X=i+.5f+sx*ds*q/h,Z=k+.5f+sz*ds*q/h,Y=j+.5f+q;int a=wx((int)floorf(X)),b=wz((int)floorf(Z)),jj=min(ny-1,(int)Y);if((int)Y>=ny||!in(a,b))continue;t+=D[id(a,jj,b)];}t*=ds/n*SIG;
      if(j+1<ny){f32 X=i+sx*ds/h,Z=k+sz*ds/h;int a=floorf(X),b=floorf(Z);f32 fx=X-a,fz=Z-b;auto g=[&](int p,int q){p=wx(p);q=wz(q);return in(p,q)?T[id(p,j+1,q)]:0.f;};t+=(g(a,b)*(1-fx)+g(a+1,b)*fx)*(1-fz)+(g(a,b+1)*(1-fx)+g(a+1,b+1)*fx)*fz;}T[id(i,j,k)]=t;}}
  int lx=nx/2,ly=ny/2,lz=nz/2;size_t M=(size_t)lx*ly*lz;vector<f32>Ls(M),Lm(M,-1),Lu(M,-1);auto ld=[&](int i,int j,int k){return ((size_t)j*lz+k)*lx+i;};size_t busy=0;
  auto den=[&](f32 x,f32 y,f32 z)->f32{int j=(int)floorf(y);if(j<0||j>=ny)return 0;int a=wx((int)floorf(x)),b=wz((int)floorf(z));return in(a,b)?D[id(a,j,b)]:0;};
  auto tau=[&](f32 x,f32 y,f32 z)->f32{int j=(int)floorf(y);if(j<0)j=0;if(j>=ny)return 0;int a=wx((int)floorf(x)),b=wz((int)floorf(z));return in(a,b)?T[id(a,j,b)]:0;};
  #pragma omp parallel for schedule(dynamic,1) reduction(+:busy)
  for(int k=0;k<lz;k++)for(int j=0;j<ly;j++)for(int i=0;i<lx;i++){Rng q{hsh((uint32_t)(k*lx+i)*131071u+j*8191u+7u)|1u};f32 m=0,ts=0;for(int b=0;b<2;b++)for(int e=0;e<2;e++)for(int a=0;a<2;a++)ts+=expf(-T[id(i*2+a,j*2+b,k*2+e)]*.25f);Ls[ld(i,j,k)]=ts/8;
    for(int b=-2;b<4;b++)for(int e=-2;e<4;e++)for(int a=-2;a<4;a++){int jj=j*2+b,x=wx(i*2+a),z=wz(k*2+e);if(jj<0||jj>=ny||!in(x,z))continue;m=max(m,D[id(x,jj,z)]);}if(m<=.02f)continue;busy++;
    double s=0,u=0;const f32 ih=1/h;for(int p=0;p<PATHS;p++){f32 x=0,y=0,z=0;bool ok=false;for(int t=0;t<12;t++){x=(i+q())*2;y=(j+q())*2;z=(k+q())*2;if(den(x,y,z)>.12f){ok=true;break;}}(void)ok;s+=expf(-tau(x,y,z)*K);f32 far=0;
      for(int b=0;b<70;b++){f32 cu=q()*2-1,ph=q()*2*PI,w=sqrtf(max(0.f,1-cu*cu)),dx=w*cosf(ph)*ih,dz=w*sinf(ph)*ih,dy=cu*ih;bool o=false;for(;;){f32 l=-logf(1-q()*.999999f)/SM;x+=dx*l;y+=dy*l;z+=dz*l;far+=l;if(y>=ny||(!wrap&&(x<0||z<0||x>=nx||z>=nz))){u+=cu>0;o=true;break;}if(y<0){o=true;break;}if(far>30000){u+=cu>0;o=true;break;}if(q()<den(x,y,z))break;}if(o)break;s+=expf(-tau(x,y,z)*K);if(b==69)u+=.5f;}}
    Lm[ld(i,j,k)]=s/PATHS;Lu[ld(i,j,k)]=u/PATHS;}
  // out into the air around, so that edges blend with something sensible
  for(int it=0;it<40;it++){vector<f32>a=Lm,b=Lu;bool any=false;
    #pragma omp parallel for reduction(||:any)
    for(int j=0;j<ly;j++)for(int k=0;k<lz;k++)for(int i=0;i<lx;i++){size_t o=ld(i,j,k);if(a[o]>=0)continue;f32 s=0,u=0;int n=0;for(int q=0;q<6;q++){int x=i+(q==0)-(q==1),y=j+(q==2)-(q==3),z=k+(q==4)-(q==5);if(y<0||y>=ly||x<0||z<0||x>=lx||z>=lz)continue;size_t e=ld(x,y,z);if(a[e]>=0){s+=a[e];u+=b[e];n++;}}if(n){Lm[o]=s/n;Lu[o]=u/n;any=true;}}if(!any)break;}
  double s=0,u=0;size_t cn=0;f32 mx=0;for(size_t i=0;i<M;i++)if(Lm[i]>=0){s+=Lm[i];u+=Lu[i];cn++;mx=max(mx,Lm[i]);}printf("light in %zu places, sun inside: mean %.2f max %.2f, sky %.2f\n",busy,s/max<size_t>(1,cn),mx,u/max<size_t>(1,cn));for(size_t i=0;i<M;i++)if(Lm[i]<0){Lm[i]=s/max<size_t>(1,cn);Lu[i]=u/max<size_t>(1,cn);}
  f=fopen(out.c_str(),"wb");fwrite(Ls.data(),4,M,f);fwrite(Lm.data(),4,M,f);fwrite(Lu.data(),4,M,f);fclose(f);}
