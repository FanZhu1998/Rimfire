// terra.hpp: tools for carving land on a torus (everything repeats, so the world never ends)
// The gully filter follows the published idea of erosion noise (Clay John 2018, Fewes 2023, Rune Skovbo Johansen 2026: stripes laid down the slope, cell by cell,
// each octave steered by the one before). This is an independent implementation working on whole grids.
#pragma once
#include <cstdio>
#include <cstdlib>
#include <cstdint>
#include <cmath>
#include <cstring>
#include <vector>
#include <queue>
#include <algorithm>
#include <functional>
#include <string>
using namespace std;
typedef float f32; typedef vector<f32> Grid;
static const double PI2=6.283185307179586;
static inline f32 clampf(f32 x,f32 a,f32 b){return x<a?a:x>b?b:x;}
static inline f32 sat(f32 x){return clampf(x,0,1);}
static inline f32 mixf(f32 a,f32 b,f32 t){return a+(b-a)*t;}
static inline f32 sstep(f32 a,f32 b,f32 x){f32 t=sat((x-a)/(b-a));return t*t*(3-2*t);}
static inline uint32_t hsh(uint32_t x){x^=x>>16;x*=0x7feb352dU;x^=x>>15;x*=0x846ca68bU;x^=x>>16;return x;}
static inline uint32_t h3(int i,int j,uint32_t s){return hsh((uint32_t)i*73856093u^hsh((uint32_t)j*19349663u+s*83492791u+0x9e3779b9u));}
static inline f32 u01(uint32_t h){return (h&0xffffff)/16777216.0f;}
static inline int wrap(int i,int n){i%=n;return i<0?i+n:i;}
// gradient noise with period n (u,v in cells)
static inline f32 gn(f32 u,f32 v,int n,uint32_t s,int nv=0){ if(!nv)nv=n; int i=(int)floorf(u),j=(int)floorf(v);f32 fx=u-i,fy=v-j;
  auto g=[&](int a,int b,f32 x,f32 y){uint32_t h=h3(wrap(a,n),wrap(b,nv),s);f32 an=u01(h)*(f32)PI2;return cosf(an)*x+sinf(an)*y;};
  f32 a=g(i,j,fx,fy),b=g(i+1,j,fx-1,fy),c=g(i,j+1,fx,fy-1),d=g(i+1,j+1,fx-1,fy-1);
  f32 wx=fx*fx*fx*(fx*(fx*6-15)+10),wy=fy*fy*fy*(fy*(fy*6-15)+10);return (mixf(mixf(a,b,wx),mixf(c,d,wx),wy))*1.5f;}
static inline f32 fbm(f32 x,f32 y,int n,int o,uint32_t s,f32 g=.5f){f32 a=1,t=0,w=0;for(int k=0;k<o;k++){t+=a*gn(x*n,y*n,n,s+k*17);w+=a;a*=g;n*=2;}return t/w;}
static inline f32 ridg(f32 x,f32 y,int n,int o,uint32_t s,f32 g=.5f){f32 a=1,t=0,w=0,p=1;for(int k=0;k<o;k++){f32 r=1-fabsf(gn(x*n,y*n,n,s+k*17));r*=r;t+=a*r*p;w+=a;p=sat(r*1.6f);a*=g;n*=2;}return t/w;}
// nearest point of a jittered lattice: F1, F2, id
static inline void worley(f32 u,f32 v,int n,uint32_t s,f32&F1,f32&F2,uint32_t&id,f32 jit=.9f,int nv=0){if(!nv)nv=n;int i=(int)floorf(u),j=(int)floorf(v);F1=F2=1e9;id=0;for(int b=-1;b<=1;b++)for(int a=-1;a<=1;a++){uint32_t h=h3(wrap(i+a,n),wrap(j+b,nv),s);f32 x=i+a+.5f+(u01(h)-.5f)*jit-u,y=j+b+.5f+(u01(hsh(h+7))-.5f)*jit-v,d=sqrtf(x*x+y*y);if(d<F1){F2=F1;F1=d;id=h;}else if(d<F2)F2=d;}}

struct Land{ int n; f32 L,cell; Grid h;
  Land(int n_,f32 L_):n(n_),L(L_),cell(L_/n_),h((size_t)n_*n_){}
  inline size_t id(int i,int j)const{return (size_t)wrap(j,n)*n+wrap(i,n);}
  template<class F> void each(F f){
    #pragma omp parallel for schedule(dynamic,16)
    for(int j=0;j<n;j++)for(int i=0;i<n;i++)f(i,j,(size_t)j*n+i,(i+.5f)/n,(j+.5f)/n);}
};
// sample a periodic grid, smooth (Catmull-Rom)
static inline f32 samp(const Grid&g,int n,f32 u,f32 v){f32 x=u*n-.5f,y=v*n-.5f;int i=(int)floorf(x),j=(int)floorf(y);f32 fx=x-i,fy=y-j;auto w=[](f32 t,f32*o){f32 t2=t*t,t3=t2*t;o[0]=-.5f*t3+t2-.5f*t;o[1]=1.5f*t3-2.5f*t2+1;o[2]=-1.5f*t3+2*t2+.5f*t;o[3]=.5f*t3-.5f*t2;};f32 a[4],b[4];w(fx,a);w(fy,b);f32 r=0;for(int q=0;q<4;q++){f32 s=0;const f32*row=&g[(size_t)wrap(j-1+q,n)*n];for(int p=0;p<4;p++)s+=a[p]*row[wrap(i-1+p,n)];r+=b[q]*s;}return r;}
static Grid resize(const Grid&g,int n,int m){Grid o((size_t)m*m);
  #pragma omp parallel for
  for(int j=0;j<m;j++)for(int i=0;i<m;i++)o[(size_t)j*m+i]=samp(g,n,(i+.5f)/m,(j+.5f)/m);return o;}
// gaussian-like blur by three box passes, periodic
static Grid blur(const Grid&g,int n,f32 sig){int r=max(1,(int)lroundf(sqrtf(sig*sig*12/3+1)/2-.5f));if(sig<.6f)return g;Grid a=g,b(g.size());f32 k=1.f/(2*r+1);
  for(int it=0;it<3;it++){
    #pragma omp parallel for
    for(int j=0;j<n;j++){const f32*s=&a[(size_t)j*n];f32*d=&b[(size_t)j*n];double t=0;for(int i=-r;i<=r;i++)t+=s[wrap(i,n)];for(int i=0;i<n;i++){d[i]=t*k;t+=s[wrap(i+r+1,n)]-s[wrap(i-r,n)];}}
    #pragma omp parallel for
    for(int i=0;i<n;i++){double t=0;for(int j=-r;j<=r;j++)t+=b[(size_t)wrap(j,n)*n+i];for(int j=0;j<n;j++){a[(size_t)j*n+i]=t*k;t+=b[(size_t)wrap(j+r+1,n)*n+i]-b[(size_t)wrap(j-r,n)*n+i];}}}
  return a;}
// ---------------------------------------------------------------- erosion noise
// one octave of stripes. nc: cells across the world; dir: unit vector across the slope. gives cos and sin of the stripe phase, brought back to length one where it can be
static inline void stripes(f32 x,f32 y,int nc,f32 dx,f32 dy,uint32_t s,f32&c,f32&sn){int i=(int)floorf(x),j=(int)floorf(y);f32 C=0,S=0,W=0;for(int b=-2;b<=2;b++)for(int a=-2;a<=2;a++){uint32_t h=h3(wrap(i+a,nc),wrap(j+b,nc),s);f32 px=x-(i+a+u01(h)),py=y-(j+b+u01(hsh(h+31)));f32 w=expf(-2.f*(px*px+py*py))-.0112f;if(w<=0)continue;f32 ph=(f32)PI2*(px*dx+py*dy);C+=w*cosf(ph);S+=w*sinf(ph);W+=w;}c=C/W;sn=S/W;f32 l=sqrtf(c*c+s*0.f+sn*sn);f32 k=min(1.f,l*2.f)/max(l,1e-4f);c*=k;sn*=k;}
struct Gully{f32 lam;   // metres from ridge to ridge at the first octave
  int oct=5; f32 lac=.5f, amp=.16f/*height as a share of the wavelength*/, gain=1.f, slope=.45f/*slope at which gullies are fully grown*/, detail=1.4f, bias=-.35f/*<0: cut more than build*/, sharp=.35f; uint32_t seed=1; const Grid*mask=nullptr;};
static void erode(Land&T,Gully g,Grid*ridge=nullptr){int n=T.n;Grid fade((size_t)n*n,0),m((size_t)n*n,1.f);
  {Grid b=blur(T.h,n,g.lam*.8f/T.cell);
    #pragma omp parallel for
    for(size_t k=0;k<b.size();k++)fade[k]=clampf((T.h[k]-b[k])/(g.lam*.22f),-1,1);}
  f32 lam=g.lam,amp=g.amp;for(int o=0;o<g.oct;o++){int nc=max(4,(int)lroundf(T.L/lam));Grid s=blur(T.h,n,lam*.22f/T.cell);Grid nh=T.h;
    #pragma omp parallel for schedule(dynamic,16)
    for(int j=0;j<n;j++)for(int i=0;i<n;i++){size_t k=(size_t)j*n+i;f32 gx=(s[T.id(i+1,j)]-s[T.id(i-1,j)])/(2*T.cell),gy=(s[T.id(i,j+1)]-s[T.id(i,j-1)])/(2*T.cell),sl=sqrtf(gx*gx+gy*gy)+1e-6f;
      f32 v=1-sat(sl/g.slope),on=1-v*v;f32 c,sn;stripes((i+.5f)/n*nc,(j+.5f)/n*nc,nc,-gy/sl,gx/sl,g.seed+o*101,c,sn);
      // sharpen the bottoms: water cuts a V, not a U
      f32 q=mixf(c,1-2*fabsf(1-sqrtf(max(0.f,(1+c)*.5f))),g.sharp);
      f32 M=on*(1-powf(1-sat(m[k]),g.detail));if(g.mask)M*=(*g.mask)[k];f32 f=mixf(fade[k],q,M);
      nh[k]+=lam*amp*(f-fade[k]*(1-0.f)*0.f+g.bias*M)*(M*.999f+.001f);fade[k]=f;m[k]=M*sat(fabsf(sn)*1.3f+.12f)+0.f;}
    T.h.swap(nh);lam*=g.lac;amp*=g.gain;}
  if(ridge)*ridge=fade;}
// ---------------------------------------------------------------- rivers: drainage from the lowest places up, then the stream-power law
struct Rivers{int n;f32 cell;vector<int>rec,ord;Grid area;Grid fill;
  void route(const Grid&h,const vector<uint8_t>&base,uint32_t seed,int it){size_t N=h.size();rec.assign(N,-1);ord.clear();ord.reserve(N);fill=h;vector<uint8_t>seen(N,0);typedef pair<f32,int>P;priority_queue<P,vector<P>,greater<P>>q;for(size_t k=0;k<N;k++)if(base[k]){q.push({h[k],(int)k});seen[k]=1;rec[k]=k;}
    static const int DX[8]={1,-1,0,0,1,1,-1,-1},DY[8]={0,0,1,-1,1,-1,1,-1};
    while(!q.empty()){auto[z,k]=q.top();q.pop();ord.push_back(k);int i=k%n,j=k/n;int r0=h3(i,j,seed+it)&7;for(int d0=0;d0<8;d0++){int d=(d0+r0)&7;int a=wrap(i+DX[d],n),b=wrap(j+DY[d],n);size_t m=(size_t)b*n+a;if(seen[m])continue;seen[m]=1;f32 zz=max(fill[m],z+.002f);fill[m]=zz;rec[m]=k;q.push({zz,(int)m});}}
    // where a lower way down exists, take the steepest one
    #pragma omp parallel for
    for(size_t k=0;k<N;k++){if(base[k])continue;int i=k%n,j=k/n;f32 best=0;int r=rec[k];for(int d=0;d<8;d++){size_t m=(size_t)wrap(j+DY[d],n)*n+wrap(i+DX[d],n);f32 s=(fill[k]-fill[m])/(d<4?1.f:1.41421356f);if(s>best){best=s;r=m;}}rec[k]=r;}
    // order again from the filled heights (a receiver is always lower)
    sort(ord.begin(),ord.end(),[&](int a,int b){return fill[a]<fill[b];});
    area.assign(N,cell*cell);for(size_t q2=N;q2-->0;){int k=ord[q2];if(rec[k]!=k)area[rec[k]]+=area[k];}}
};
// K: how easily the ground gives, per cell. up: uplift a year. runs `steps` steps of dt
static void rivers(Grid&h,int n,f32 cell,const vector<uint8_t>&base,const Grid*K,f32 k0,const Grid*up,f32 dt,int steps,f32 mexp,f32 crit,Rivers&R,uint32_t seed=5,function<void(int)>each=nullptr,f32 Ac=0,const Grid*crg=nullptr){R.n=n;f32 am=Ac>0?powf(Ac,mexp):0;R.cell=cell;size_t N=h.size();for(int s=0;s<steps;s++){R.route(h,base,seed,s);
    if(up)for(size_t k=0;k<N;k++)if(!base[k])h[k]+=(*up)[k]*dt;
    for(size_t q=0;q<N;q++){int k=R.ord[q],r=R.rec[k];if(r==k)continue;f32 d=(k%n==r%n||k/n==r/n)?cell:cell*1.41421356f;f32 f=(K?(*K)[k]:1.f)*k0*max(0.f,powf(R.area[k],mexp)-am)*dt/d;f32 z=(h[k]+f*h[r])/(1+f);h[k]=min(h[k],max(z,h[r]));}
    // nothing stands steeper than the rock allows: slides
    if(crit>0){for(size_t q=0;q<N;q++){int k=R.ord[q],r=R.rec[k];if(r==k)continue;f32 d=(k%n==r%n||k/n==r/n)?cell:cell*1.41421356f;f32 mx=h[r]+crit*(crg?(*crg)[k]:1.f)*d;if(h[k]>mx)h[k]=mixf(h[k],mx,.8f);}}
    if(each)each(s);}
  R.route(h,base,seed,steps);}
// loose stuff rolls down until it lies at its angle. dep gets what lands
static void talus(Land&T,f32 angle,int it,f32 rate,Grid*dep,const Grid*hard=nullptr){int n=T.n;f32 tn=tanf(angle*(f32)PI2/360)*T.cell;Grid d((size_t)n*n);for(int s=0;s<it;s++){
    #pragma omp parallel for
    for(int j=0;j<n;j++)for(int i=0;i<n;i++){size_t k=(size_t)j*n+i;f32 h=T.h[k],o=0;for(int q=0;q<4;q++){size_t m=T.id(i+(q==0)-(q==1),j+(q==2)-(q==3));f32 e=h-T.h[m];f32 H=hard?(*hard)[k]:0,Hm=hard?(*hard)[m]:0;if(e>tn)o-=(e-tn)*rate*(1-H);else if(e<-tn)o+=(-e-tn)*rate*(1-Hm);}d[k]=o*.25f;}
    #pragma omp parallel for
    for(size_t k=0;k<d.size();k++){T.h[k]+=d[k];if(dep)(*dep)[k]+=d[k];}}}
// how much sky each place sees (0..1): horizon angles in 16 directions
static Grid skyview(const Land&T,f32 reach){int n=T.n;Grid o((size_t)n*n);const int D=16;f32 dx[D],dy[D];for(int d=0;d<D;d++){dx[d]=cosf(d*(f32)PI2/D+.13f);dy[d]=sinf(d*(f32)PI2/D+.13f);}
  #pragma omp parallel for schedule(dynamic,8)
  for(int j=0;j<n;j++)for(int i=0;i<n;i++){f32 h=T.h[(size_t)j*n+i],t=0;for(int d=0;d<D;d++){f32 mx=0,r=1.2f;while(r*T.cell<reach){int a=i+(int)lroundf(dx[d]*r),b=j+(int)lroundf(dy[d]*r);f32 e=(T.h[T.id(a,b)]-h)/(r*T.cell);if(e>mx)mx=e;r*=1.32f;}t+=1-mx*mx/(1+mx*mx);}o[(size_t)j*n+i]=t/D;}return o;}
// ---------------------------------------------------------------- files
static void savePGM16(const char*f,const Grid&g,int n,f32 lo,f32 hi){FILE*o=fopen(f,"wb");fprintf(o,"P5\n%d %d\n65535\n",n,n);vector<uint8_t>r(n*2);for(int j=0;j<n;j++){for(int i=0;i<n;i++){int v=(int)lroundf(clampf((g[(size_t)j*n+i]-lo)/(hi-lo),0,1)*65535);r[i*2]=v>>8;r[i*2+1]=v&255;}fwrite(r.data(),1,n*2,o);}fclose(o);}
static void saveF32(const char*f,const Grid&g){FILE*o=fopen(f,"wb");fwrite(g.data(),4,g.size(),o);fclose(o);}
static void range(const char*s,const Grid&g){f32 a=1e9,b=-1e9;double t=0;for(f32 x:g){a=min(a,x);b=max(b,x);t+=x;}printf("%s: %.1f .. %.1f mean %.1f\n",s,a,b,t/g.size());}
