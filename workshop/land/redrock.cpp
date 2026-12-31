#include "mesa.hpp"
// Arizona: buttes and spires on a red plain, and along the north a high rim of red and cream rock cut into by its own creeks
struct Knot{f32 a,b;};static f32 stairs(f32 h,const vector<Knot>&k){if(h<=k[0].a)return k[0].b+(h-k[0].a);for(size_t i=1;i<k.size();i++)if(h<k[i].a)return mixf(k[i-1].b,k[i].b,(h-k[i-1].a)/(k[i].a-k[i-1].a));return k.back().b+(h-k.back().a);}
int main(int c,char**v){const int N=2048;const f32 L=40960,F0=1500;const int M=1024;
  // the rim country
  Land A(M,L);vector<uint8_t>base((size_t)M*M,0);Grid K((size_t)M*M),cr((size_t)M*M);
  A.each([&](int i,int j,size_t k,f32 x,f32 y){f32 e=.185f+.034f*sinf((f32)PI2*x+1.f)+.022f*sinf((f32)PI2*2*x+2.2f)+.030f*fbm(x,y,7,4,3);f32 e2=.055f*sinf((f32)PI2*x*1+4.f)+.03f*fbm(x,y,6,4,5);f32 yy=y;f32 a=yy>.6f?yy-1:yy;f32 in=min(e-a,a+.15f+e2);bool plat=in>0;A.h[k]=plat?2190+50*fbm(x,y,6,4,7)+200*in:F0-20;if(!plat)base[k]=1;K[k]=.6f+.9f*sstep(-.3f,.5f,fbm(x,y,11,4,21));cr[k]=.80f+.35f*fbm(x,y,24,3,29);});
  Rivers W;rivers(A.h,M,A.cell,base,&K,c>1?atof(v[1]):7e-6f,nullptr,20000,c>2?atoi(v[2]):60,.46f,1.f,W,3,nullptr,0,&cr);range("rim",A.h);
  Grid flow=W.area;for(f32&a:flow)a=log2f(a/(A.cell*A.cell)+1);flow=resize(flow,M,N);Land T(N,L);T.h=resize(A.h,M,N);T.each([&](int i,int j,size_t k,f32 x,f32 y){T.h[k]+=22*fbm(x,y,16,4,41)+6*fbm(x,y,130,3,43);});
  Gully g;g.lam=900;g.oct=4;g.amp=.13f;g.slope=.45f;g.bias=-.1f;g.sharp=.4f;g.detail=1.7f;g.seed=71;Grid pm((size_t)N*N);for(size_t k=0;k<pm.size();k++)pm[k]=sstep(1540,1640,T.h[k]);g.mask=&pm;erode(T,g);
  vector<Knot>col={{1480,1480},{1560,1540},{1600,1575},{1604,1604},{1640,1622},{1645,1664},{1690,1690},{1700,1800},{1745,1822},{1750,1862},{1800,1886},{1812,2016},{1880,2052},{1884,2086},{1960,2120},{1972,2210},{2040,2232},{2046,2262},{2100,2274},{2400,2330}};
  T.each([&](int i,int j,size_t k,f32 x,f32 y){f32 w=15*fbm(x,y,20,3,51)+8*fbm(x,y,90,2,52)+8*fbm(x,y,230,2,53)+4*gn(x*560,y*560,560,54);f32 s=stairs(T.h[k]+w,col);T.h[k]=mixf(T.h[k],s-w*.3f,pm[k]);});
  // the plain and its blocks
  vector<Block>B;auto put=[&](int n,f32 prob,f32 r0,f32 r1,f32 t0,f32 t1,f32 w0,f32 w1,f32 as,uint32_t s,int kind){for(int j=0;j<n;j++)for(int i=0;i<n;i++){uint32_t h=h3(i,j,s);if(u01(h)>prob)continue;f32 x=(i+.5f+(u01(hsh(h+1))-.5f)*.8f)/n,z=(j+.5f+(u01(hsh(h+2))-.5f)*.8f)/n;if(z<.255f||z>.79f)continue;Block b;b.x=x*L;b.z=z*L;b.r=mixf(r0,r1,powf(u01(hsh(h+3)),1.6f));b.asp=1+(as-1)*u01(hsh(h+4));b.rot=u01(hsh(h+5))*3.14f;b.top=mixf(t0,t1,u01(hsh(h+6)));b.wall=mixf(w0,w1,u01(hsh(h+7)));b.s=h;b.kind=kind;bool ok=true;for(auto&o:B){f32 dx=o.x-b.x,dz=o.z-b.z;dx-=L*roundf(dx/L);dz-=L*roundf(dz/L);if(hypotf(dx,dz)<(o.r*o.asp+b.r*b.asp)*.95f+(kind==2?250:900))ok=false;}if(ok)B.push_back(b);}};
  // cathedral groups: a broad stepped foot with several towers on it
  {for(int q=0,made=0;q<400&&made<11;q++){uint32_t h=h3(q,7,909);f32 x=u01(h),z=.29f+.49f*u01(hsh(h+1));Block f;f.x=x*L;f.z=z*L;f.r=430+260*u01(hsh(h+2));f.asp=1.25f;f.rot=u01(hsh(h+3))*3.1f;f.top=210+70*u01(hsh(h+4));f.wall=.34f;f.s=h;f.kind=1;bool ok=true;for(auto&o:B){f32 dx=o.x-f.x,dz=o.z-f.z;dx-=L*roundf(dx/L);dz-=L*roundf(dz/L);if(hypotf(dx,dz)<(o.r+f.r)*1.2f+2300)ok=false;}if(!ok)continue;made++;vector<Block>G;G.push_back(f);int nt=3+(hsh(h+5)%4);for(int t=0;t<nt;t++){uint32_t e=hsh(h+20+t);Block s;f32 an=t*6.283f/nt+u01(e),rr=f.r*(t?.52f:.05f);s.x=f.x+cosf(an)*rr;s.z=f.z+sinf(an)*rr*.8f;s.r=95+120*u01(hsh(e+1));s.asp=1.5f;s.rot=u01(hsh(e+2))*3.1f;s.top=400+230*u01(hsh(e+3));s.wall=.74f;s.s=e;s.kind=2;G.push_back(s);}for(auto&g:G)B.push_back(g);}}
  put(6,.62f,900,2100,470,640,.56f,.70f,1.8f,101,0);put(13,.60f,320,760,430,660,.58f,.76f,1.6f,202,1);put(24,.34f,75,165,280,520,.66f,.82f,1.35f,303,2);put(30,.14f,60,100,220,400,.7f,.84f,1.2f,404,2);printf("%zu blocks\n",B.size());
  Grid P((size_t)N*N,0),in((size_t)N*N,0);
  T.each([&](int i,int j,size_t k,f32 x,f32 y){f32 px=x*L,pz=y*L,best=0,bi=0;for(auto&b:B){f32 d=blockDist(b,px,pz,L);if(d<-1e5f)continue;f32 fl=(6+b.r*.05f)*(.5f-fabsf(gn(x*640,y*640,640,b.s&1023))-.7f*fabsf(gn(x*300,y*300,300,b.s&511)));f32 dd=d+fl;f32 H=b.top,wb=H*(1-b.wall),h;f32 wallW=b.kind==2?16:26;
      if(dd>0){f32 t=sat(dd/wallW);h=wb+(H-wb)*powf(t,.55f);if(b.kind<2){f32 t2=sat((dd-wallW-22)/22);h=mixf(h,h-34*(1-t2),b.kind==0?1.f:.7f);}h+=6*fbm(x,y,90,2,b.s&255)*t+(b.kind==0?10*fbm(x,y,30,3,9)*sstep(80,300,dd):0);}
      else{f32 wd=wb/.60f;f32 t=sat(1+dd/wd);h=wb*powf(t,1.55f);// ledges in the apron
        f32 q=h/46,f=q-floorf(q);h=mixf(h,(floorf(q)+sstep(.45f,.75f,f))*46,.62f*sstep(20,60,h));}
      if(h>best){best=h;}bi=max(bi,h);}P[k]=best;});
  Grid pl((size_t)N*N);T.each([&](int i,int j,size_t k,f32 x,f32 y){f32 fl=F0+26*fbm(x,y,5,4,61)+7*fbm(x,y,40,3,62);pl[k]=fl+P[k];});
  Land Q(N,L);Q.h=pl;Gully f;f.lam=420;f.oct=4;f.amp=.085f;f.slope=.55f;f.bias=-.25f;f.sharp=.5f;f.detail=1.8f;f.seed=91;Grid am((size_t)N*N);Q.each([&](int i,int j,size_t k,f32 x,f32 y){f32 gx=(Q.h[Q.id(i+1,j)]-Q.h[Q.id(i-1,j)])/40,gy=(Q.h[Q.id(i,j+1)]-Q.h[Q.id(i,j-1)])/40;am[k]=1-sstep(1.2f,2.f,sqrtf(gx*gx+gy*gy))*.8f;});f.mask=&am;erode(Q,f);
  // washes in the plain
  Q.each([&](int i,int j,size_t k,f32 x,f32 y){f32 r=fabsf(fbm(x+.02f*fbm(x,y,9,3,5),y,8,4,66));f32 w=sstep(.05f,.0f,r)*sstep(60,10,P[k]);Q.h[k]-=w*9;T.h[k]=max(T.h[k]+0.f,Q.h[k]);});
  {Grid b=T.h;/* a soft join where the two meet */}
  Gully f2;f2.lam=300;f2.oct=3;f2.amp=.05f;f2.slope=.8f;f2.bias=-.3f;f2.sharp=.5f;f2.detail=2;f2.seed=97;f2.mask=&pm;Grid ridge;erode(T,f2,&ridge);
  Grid dep((size_t)N*N,0);Grid hard((size_t)N*N);T.each([&](int i,int j,size_t k,f32 x,f32 y){f32 gx=(T.h[T.id(i+1,j)]-T.h[T.id(i-1,j)])/40,gy=(T.h[T.id(i,j+1)]-T.h[T.id(i,j-1)])/40;hard[k]=sstep(.95f,1.35f,sqrtf(gx*gx+gy*gy))*.95f;});talus(T,36,12,.5f,&dep,&hard);
  range("redrock",T.h);Grid sky=skyview(T,6000);saveF32("out/redrock.f32",T.h);saveF32("out/redrock.sky",sky);saveF32("out/redrock.dep",dep);saveF32("out/redrock.flow",flow);saveF32("out/redrock.ridge",ridge);
}
