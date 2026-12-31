#include "mesa.hpp"
// Utah: pale domes of old dunes turned to stone, a lake lying in a drowned canyon among them, fins, a salt flat, and dark red tables above
int main(int c,char**v){const int N=2048;const f32 L=40960;const int M=1024;const f32 water=1120;
  Curve R;R.L=L;{const int n=24000;for(int i=0;i<n;i++){f32 t=i/(f32)n,a=t*(f32)PI2;// a course that doubles back on itself
      f32 w=.040f*sinf(9*a+.6f)*(.6f+.4f*sinf(2*a));f32 x=t+w*.62f,z=.47f+.075f*sinf(a+.4f)+.03f*sinf(2*a+2.f)+.036f*cosf(9*a+.6f)*(.7f+.3f*sinf(3*a+1))+.006f*sinf(23*a);R.x.push_back(x*L);R.z.push_back(z*L);}}
  Land A(M,L);vector<uint8_t>base((size_t)M*M,0);mark(base,M,R);Grid dA=curveDist(R,M);Grid K((size_t)M*M),cr((size_t)M*M);
  A.each([&](int i,int j,size_t k,f32 x,f32 y){A.h[k]=1405+70*fbm(x,y,5,4,7)+14*fbm(x,y,40,3,8)+.006f*dA[k];if(base[k])A.h[k]=1035;K[k]=.5f+1.1f*sstep(-.3f,.5f,fbm(x,y,10,4,21));cr[k]=1.5f+.9f*fbm(x,y,30,3,29);});
  Rivers W;rivers(A.h,M,A.cell,base,&K,c>1?atof(v[1]):1.7e-6f,nullptr,20000,c>2?atoi(v[2]):60,.46f,1.f,W,3,nullptr,0,&cr);range("drained",A.h);
  Grid flow=W.area;for(f32&a:flow)a=log2f(a/(A.cell*A.cell)+1);flow=resize(flow,M,N);Land T(N,L);T.h=resize(A.h,M,N);Grid d=curveDist(R,N);
  Grid salt((size_t)N*N);T.each([&](int i,int j,size_t k,f32 x,f32 y){f32 dx=x-.30f,dy=y-.86f;dx-=roundf(dx);dy-=roundf(dy);salt[k]=sstep(.150f,.105f,hypotf(dx,dy*1.45f)+.025f*fbm(x,y,9,4,33));});
  Grid fins((size_t)N*N);
  T.each([&](int i,int j,size_t k,f32 x,f32 y){f32 h=T.h[k]+10*fbm(x,y,60,3,43);f32 up=sstep(1230,1370,h);// how far from the canyons: domes live up there
    // domes: rounded cells of three sizes, a joint between each two
    f32 F1,F2,q;uint32_t id;f32 wx=.004f*fbm(x,y,40,3,71),wy=.004f*fbm(x,y,40,3,72);worley((x+wx)*52,(y+wy)*52,52,81,F1,F2,id,.95f);q=sat((F2-F1)*1.5f);f32 dome=sqrtf(1-(1-q)*(1-q))*(26+60*u01(id));worley((x+wx)*118,(y+wy)*118,118,82,F1,F2,id,.95f);q=sat((F2-F1)*1.6f);f32 dm2=sqrtf(1-(1-q)*(1-q))*(10+20*u01(id));f32 region=sstep(-.25f,.35f,fbm(x,y,6,3,91));
    h+=up*(dome*(.25f+.75f*region)+dm2*(.4f+.6f*region)-18);
    // fins: long blades side by side
    f32 dx=x-.72f,dy=y-.14f;dx-=roundf(dx);dy-=roundf(dy);f32 fr=sstep(.115f,.07f,hypotf(dx*1.1f,dy)+.02f*fbm(x,y,12,3,35));if(fr>0){f32 a=(x*230+y*92)+.55f*fbm(x,y,34,3,93)*2;f32 cell=floorf(a),f=a-cell;uint32_t ch=h3(((int)cell)&1023,5,77);f32 b=(x*92-y*230)*.16f+u01(ch)*9;f32 len=sstep(-.25f,.1f,gn(b*.5f,cell*.37f,4096,95));f32 w=.27f+.12f*u01(hsh(ch+1));f32 e=fabsf(f-.5f);f32 fin=sstep(w+.10f,w-.04f,e);f32 top=(70+75*u01(hsh(ch+2)))*len;h=mixf(h,1392+fin*top*(1-.25f*powf(e/w,2.f))+8*fbm(x,y,80,2,96),fr);}
    fins[k]=fr;
    // the salt: dead level
    h=mixf(h,1296+.4f*fbm(x,y,100,2,97),salt[k]);T.h[k]=h;});
  // tables of red rock standing over all of it, some of them in the lake
  vector<Block>B;auto put=[&](int n,f32 prob,f32 r0,f32 r1,f32 t0,f32 t1,f32 w0,f32 w1,f32 as,uint32_t s,int kind){for(int j=0;j<n;j++)for(int i=0;i<n;i++){uint32_t h=h3(i,j,s);if(u01(h)>prob)continue;f32 x=(i+.5f+(u01(hsh(h+1))-.5f)*.8f)/n,z=(j+.5f+(u01(hsh(h+2))-.5f)*.8f)/n;int k=(int)(z*N)%N*N+(int)(x*N)%N;if(salt[k]>.02f||fins[k]>.02f)continue;Block b;b.x=x*L;b.z=z*L;b.r=mixf(r0,r1,powf(u01(hsh(h+3)),1.5f));b.asp=1+(as-1)*u01(hsh(h+4));b.rot=u01(hsh(h+5))*3.14f;b.top=mixf(t0,t1,u01(hsh(h+6)));b.wall=mixf(w0,w1,u01(hsh(h+7)));b.s=h;b.kind=kind;bool ok=true;for(auto&o:B){f32 dx=o.x-b.x,dz=o.z-b.z;dx-=L*roundf(dx/L);dz-=L*roundf(dz/L);if(hypotf(dx,dz)<(o.r*o.asp+b.r*b.asp)+700)ok=false;}if(ok)B.push_back(b);}};
  put(4,.60f,1200,2500,420,560,.45f,.6f,1.9f,1101,0);put(9,.42f,260,620,300,460,.55f,.7f,1.5f,1202,1);put(16,.16f,70,150,190,330,.66f,.8f,1.3f,1303,2);printf("%zu tables\n",B.size());
  T.each([&](int i,int j,size_t k,f32 x,f32 y){f32 px=x*L,pz=y*L,best=0;for(auto&b:B){f32 dd=blockDist(b,px,pz,L);if(dd<-1e5f)continue;dd+=(6+b.r*.045f)*(.5f-fabsf(gn(x*560,y*560,560,b.s&1023))-.7f*fabsf(gn(x*260,y*260,260,b.s&511)));f32 H=b.top,wb=H*(1-b.wall),h;if(dd>0){f32 t=sat(dd/24);h=wb+(H-wb)*powf(t,.55f);if(b.kind<2){f32 t2=sat((dd-60)/24);h-=44*(1-t2);f32 t3=sat((dd-150)/24);h-=26*(1-t3)*(b.kind==0);}h+=5*fbm(x,y,90,2,b.s&255)*t;}else{f32 t=sat(1+dd/(wb/.62f));h=wb*powf(t,1.5f);f32 q=h/52,f=q-floorf(q);h=mixf(h,(floorf(q)+sstep(.45f,.75f,f))*52,.7f*sstep(20,60,h));}best=max(best,h);}
    if(best>0){f32 b0=1300;f32 hh=b0+best*1.0f+(T.h[k]-b0)*.25f*sat(1-best/160);T.h[k]=max(T.h[k],hh);}});
  Gully f;f.lam=460;f.oct=4;f.amp=.055f;f.slope=.6f;f.bias=-.3f;f.sharp=.35f;f.detail=1.8f;f.seed=91;Grid am((size_t)N*N);T.each([&](int i,int j,size_t k,f32 x,f32 y){am[k]=(1-salt[k])*(1-fins[k]*.7f)*(.35f+.65f*sstep(1420,1500,T.h[k]));});f.mask=&am;Grid ridge;erode(T,f,&ridge);
  // the drowned canyon: walls go straight down into the water
  T.each([&](int i,int j,size_t k,f32 x,f32 y){f32 h=T.h[k];f32 w=400+190*fbm(x,y,18,3,61);if(d[k]<w)h=min(h,1060.f);// sheer at the shore
    f32 t=h-water;if(t>-40&&t<120)h=water+(t>0?mixf(t,120*powf(t/120,.42f),.85f):t*2.2f-1.5f);if(h<1050)h=1050;T.h[k]=h;});
  Grid dep((size_t)N*N,0);Grid hard((size_t)N*N);T.each([&](int i,int j,size_t k,f32 x,f32 y){f32 gx=(T.h[T.id(i+1,j)]-T.h[T.id(i-1,j)])/40,gy=(T.h[T.id(i,j+1)]-T.h[T.id(i,j-1)])/40;hard[k]=max(sstep(.8f,1.2f,sqrtf(gx*gx+gy*gy)),sstep(1500,1440,T.h[k]))*.96f;});talus(T,36,10,.5f,&dep,&hard);
  range("slick",T.h);Grid sky=skyview(T,5000);saveF32("out/slick.f32",T.h);saveF32("out/slick.sky",sky);saveF32("out/slick.dep",salt);saveF32("out/slick.flow",flow);saveF32("out/slick.ridge",ridge);
}
