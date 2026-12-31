#include "dist.hpp"
// The Grand Canyon: a river at 720 m under rims at 2100 to 2400 m, side canyons cut back by their own streams, then the real stack of rock laid through it all
struct Knot{f32 a,b;};
static f32 stairs(f32 h,const vector<Knot>&k){if(h<=k[0].a)return k[0].b+(h-k[0].a);for(size_t i=1;i<k.size();i++)if(h<k[i].a)return mixf(k[i-1].b,k[i].b,(h-k[i-1].a)/(k[i].a-k[i-1].a));return k.back().b+(h-k.back().a);}
int main(int c,char**v){const int N=2048;const f32 L=40960;const int M=512;f32 water=720;
  // the river's course
  Curve R;R.L=L;for(int i=0;i<16384;i++){f32 t=i/16384.f,a=t*(f32)PI2;f32 z=.5f+.062f*sinf(a+.6f)+.034f*sinf(2*a+2.2f)+.026f*sinf(3*a+4.4f)+.0135f*sinf(6*a+1.1f)+.0085f*sinf(9*a+3.3f)+.0042f*sinf(17*a+.4f);R.x.push_back(t*L);R.z.push_back(z*L);}
  Land A(M,L);f32 cell=A.cell;vector<uint8_t>base((size_t)M*M,0);mark(base,M,R);Grid dA=curveDist(R,M);
  // two old side valleys help the first tributaries along, so that big ones reach far back
  A.each([&](int i,int j,size_t k,f32 x,f32 y){f32 side=(y*L-R.z[(int)(x*16384)&16383]);side-=L*roundf(side/L);f32 north=.5f+.5f*cosf((f32)PI2*(side/L+.25f));A.h[k]=2205+130*sstep(.2f,.9f,north)+70*fbm(x,y,3,5,11)+26*fbm(x,y,24,3,12)+20*ridg(x,y,9,3,15);if(base[k])A.h[k]=water-8;});
  Grid K((size_t)M*M);A.each([&](int i,int j,size_t k,f32 x,f32 y){K[k]=.55f+.9f*sstep(-.35f,.55f,fbm(x,y,7,4,21))+.7f*sstep(9000,3000,dA[k]);});
  Rivers W;f32 k0=c>1?atof(v[1]):6.0e-6f;int steps=c>2?atoi(v[2]):90;f32 mexp=.46f;
  rivers(A.h,M,cell,base,&K,k0,nullptr,20000,steps,mexp,.80f,W,5);
  range("evolved",A.h);
  // finer grid: let water find its way once more at 40 m
  Land B(1024,L);B.h=resize(A.h,M,1024);vector<uint8_t>b2((size_t)1024*1024,0);mark(b2,1024,R);B.each([&](int i,int j,size_t k,f32 x,f32 y){B.h[k]+=16*fbm(x,y,48,4,31);if(b2[k])B.h[k]=water-8;});Grid K2=resize(K,M,1024);rivers(B.h,1024,B.cell,b2,&K2,k0,nullptr,20000,14,mexp,.95f,W,9);
  Grid flow=W.area;for(f32&a:flow)a=log2f(a/(B.cell*B.cell)+1);
  Land T(N,L);T.h=resize(B.h,1024,N);flow=resize(flow,1024,N);Grid d=curveDist(R,N);
  T.each([&](int i,int j,size_t k,f32 x,f32 y){T.h[k]+=20*fbm(x,y,14,4,41)+7*fbm(x,y,130,3,43);});
  {Grid sm=blur(T.h,N,16);T.each([&](int i,int j,size_t k,f32 x,f32 y){f32 t=sstep(2060,2190,sm[k])*.88f;T.h[k]=mixf(T.h[k],sm[k]+9*fbm(x,y,60,4,47)+5*ridg(x,y,90,3,48),t);});}
  // gullies before the layers are laid: this is what scallops the cliffs into bays and buttresses
  Gully g;g.lam=1500;g.oct=5;g.amp=.115f;g.slope=.42f;g.bias=-.15f;g.sharp=.45f;g.detail=1.7f;g.seed=71;erode(T,g);
  // the rock column
  vector<Knot>col={{700,700},{722,722},{960,1046},{968,1112},{1010,1124},{1290,1212},{1318,1236},{1323,1272},{1352,1286},{1357,1326},{1376,1340},{1386,1548},{1452,1572},{1456,1622},{1512,1640},{1516,1698},{1574,1716},{1578,1776},{1640,1796},{1645,1850},{1770,1914},{1778,2040},{1868,2074},{1873,2104},{1920,2116},{1928,2192},{1950,2198},{1954,2230},{2010,2244},{2320,2392}};
  T.each([&](int i,int j,size_t k,f32 x,f32 y){f32 w=16*fbm(x,y,20,3,51)+7*fbm(x,y,90,2,52),w2=9*fbm(x,y,230,2,53)+5*gn(x*560,y*560,560,54);f32 h=T.h[k]+w+w2*sstep(1100,1400,T.h[k]);f32 s=stairs(h,col);if(s>2236)s=2236+(s-2236)*.34f;
    // where a side stream comes in, ledges are washed out
    f32 wash=sstep(10.5f,15.f,flow[k])*.5f;s=mixf(s,h*.8f+s*.2f,wash*.6f);T.h[k]=s-w*.35f;});
  // slopes between the cliffs: finer runnels. cliffs: flutes
  Gully f;f.lam=300;f.oct=3;f.amp=.062f;f.slope=.8f;f.bias=-.3f;f.sharp=.5f;f.detail=2.f;f.seed=91;Grid ridge;erode(T,f,&ridge);
  Grid dep((size_t)N*N,0);Grid hard((size_t)N*N);T.each([&](int i,int j,size_t k,f32 x,f32 y){f32 gx=(T.h[T.id(i+1,j)]-T.h[T.id(i-1,j)])/40,gy=(T.h[T.id(i,j+1)]-T.h[T.id(i,j-1)])/40;hard[k]=sstep(.95f,1.35f,sqrtf(gx*gx+gy*gy))*.92f;});
  talus(T,38,14,.5f,&dep,&hard);
  // the river bed and its sand bars
  T.each([&](int i,int j,size_t k,f32 x,f32 y){f32 w=62+16*fbm(x,y,40,2,61);
    // side valleys climb away from the river
    f32 fl=water+5+max(0.f,d[k]-w)*.034f;fl=min(fl,1100.f);if(T.h[k]<fl+30)T.h[k]=fl+30*powf(sat((T.h[k]-fl+30)/60),2.f);
    if(d[k]<w+90){f32 bed=water-7+sstep(w-26,w+26,d[k])*14+max(0.f,d[k]-w-20)*1.1f;T.h[k]=min(T.h[k],bed);if(d[k]<w-10)T.h[k]=water-6;}});
  range("canyon",T.h);Grid sky=skyview(T,6000);
  saveF32("out/canyon.f32",T.h);saveF32("out/canyon.sky",sky);saveF32("out/canyon.dep",dep);saveF32("out/canyon.flow",flow);saveF32("out/canyon.ridge",ridge);
}
