// nim.cpp: grows the clouds of a battlefield out of rising bubbles, measures how far everything is from a cloud, then lets sunlight and skylight wander about inside them
#include "nim.hpp"
struct Sph{f32 x,y,z,rx,ry,rz;};struct Cl{f32 x,z,b,R,H;int kind;};
struct World{string id;f32 L;int nx,ny;f32 y0,H,el,az;};
static const f32 WIN=360,SIG=.045f,GE=.85f; // metres over which a cloud thickens; how thick it is at most, per metre; how strongly droplets throw light forwards
static const f32 DIL=80; // the noise eats this much off, on average: so begin that much fatter
static inline f32 enc(f32 s){s-=DIL;if(s<=0)return .5f+.5f*min(1.f,-s/WIN);if(s<180)return .5f-.25f*s/180;return .25f-.25f*sqrtf(min(1.f,(s-180)/3820));}
// the same few lines live in the game's shader
static inline f32 shape(f32 prof,f32 n1,f32 n2){f32 d=sat((prof*1.45f-(1-n1)*.78f)*sstep(.02f,.30f,prof));if(d<=0)return 0;d=sat(d-(1-n2)*.34f-.05f);return sat(d*4.5f);}
static void turret(vector<Sph>&S,Rng&r,f32 x,f32 z,f32 b,f32 R,f32 H,f32 lx,f32 lz){f32 y=b+R*.28f,top=b+H;while(true){f32 t=(y-b)/max(1.f,H),q=R*(t<.25f?mixf(.86f,1.f,t/.25f):mixf(1.f,.56f,powf((t-.25f)/.75f,1.3f)))*r(.86f,1.12f);if(y+q*.72f>top&&y>b+R*.3f)q=max(R*.34f,top-y);f32 j=q*.30f;S.push_back({x+r(-j,j)+lx*(y-b),y,z+r(-j,j)+lz*(y-b),q,q*.92f,q});if(y+q>=top)break;y+=q*r(.42f,.62f);}}
static void cumulus(vector<Sph>&S,Rng&r,const Cl&c,f32 shear,f32 sa){vector<Sph>P;f32 lx=cosf(sa)*shear,lz=sinf(sa)*shear;int m=max(1,(int)roundf(1.8f+c.R/190.f));f32 el=r(1.f,1.7f),an=r(0,PI);for(int k=0;k<m;k++){f32 a=r(0,2*PI),q=k?powf(r(),.55f):.12f*r();f32 ux=cosf(a)*q*c.R*.86f*el,uz=sinf(a)*q*c.R*.80f/el*1.15f,px=ux*cosf(an)-uz*sinf(an),pz=ux*sinf(an)+uz*cosf(an);f32 h=c.H*(1-.72f*powf(q,1.4f))*(k?r(.55f,1.f):1.f),R=clampf(c.R*r(.30f,.54f)*(1-.25f*q),90.f,max(110.f,h*.9f));h=max(h,R*1.05f);turret(P,r,c.x+px,c.z+pz,c.b,R,h,lx,lz);}
  // bubbles on bubbles
  size_t n0=P.size();for(size_t i=0;i<n0;i++){Sph p=P[i];S.push_back(p);int n=(int)r(6,10);for(int k=0;k<n;k++){f32 u=r(-.35f,1.f),a=r(0,2*PI),w=sqrtf(max(0.f,1-u*u)),q=p.rx*r(.34f,.56f);Sph s={p.x+cosf(a)*w*p.rx*.80f,p.y+u*p.ry*.80f,p.z+sinf(a)*w*p.rx*.80f,q,q,q};S.push_back(s);if(q>85)for(int e=0;e<6;e++){f32 u2=r(-.4f,1.f),a2=r(0,2*PI),w2=sqrtf(max(0.f,1-u2*u2)),q2=q*r(.36f,.54f);S.push_back({s.x+cosf(a2)*w2*q*.84f,s.y+u2*q*.84f,s.z+sinf(a2)*w2*q*.84f,q2,q2,q2});}}}}
// a raft: many flat lumps side by side, with a pebbled top
static void raft(vector<Sph>&S,Rng&r,const Cl&c,f32 sa){int n=max(4,(int)(c.R*c.R/52000));f32 an=sa+PI/2+r(-.3f,.3f),el=r(1.1f,1.9f);for(int k=0;k<n;k++){f32 a=r(0,2*PI),q=powf(r(),.52f);f32 u=cosf(a)*q*c.R*el,w=sinf(a)*q*c.R/el;f32 x=c.x+u*cosf(an)-w*sinf(an),z=c.z+u*sinf(an)+w*cosf(an);f32 rr=r(170,330)*(1-.35f*q),h=c.H*r(.34f,.55f)*(1-.45f*q*q);S.push_back({x,c.b+h*.62f,z,rr,h,rr*r(.8f,1.25f)});for(int e=0;e<5;e++){f32 b=r(0,2*PI),d=rr*r(.1f,.8f),p=r(70,130)*(1-.3f*q);S.push_back({x+cosf(b)*d,c.b+h*r(.95f,1.35f),z+sinf(b)*d,p,p*.9f,p});}}}
static vector<f32> ground(const char*f){vector<f32>h((size_t)2048*2048);FILE*o=fopen(f,"rb");if(o){size_t q=fread(h.data(),4,h.size(),o);(void)q;fclose(o);}return h;}
int main(int c,char**v){string id=v[1];World W;vector<Cl>C;vector<Sph>S;Rng r{(uint32_t)(c>2?atoi(v[2]):1)};int PATHS=c>3?atoi(v[3]):96;f32 shear=.12f,sa=.6f;Noise N=makeNoise();
  if(id=="canyon"){W={id,20480,256,40,2660,2880,13.0f,214};// rows of clouds that run towards the sun, so that light comes down between them
    f32 s=1/sqrtf(13.f),dx=3*s,dz=2*s,len=W.L*sqrtf(13.f),t=0;while(t<len-1500){f32 q=r(),R=q<.30f?r(380,620):q<.74f?r(640,1080):r(1150,1700),H=R*r(.75f,1.25f)*(R>850?1.25f:1);f32 o=r(-420,420);C.push_back({t*dx-o*dz+2100,t*dz+o*dx+900,2880+r(-50,60),R,clampf(H,200,2100),0});if(r()<.7f){f32 o2=o+(r()<.5f?-1:1)*(R+r(200,700)),t2=t+r(-600,600);C.push_back({t2*dx-o2*dz+2100,t2*dz+o2*dx+900,2890+r(-40,60),r(170,330),r(130,300),0});}t+=R*1.6f+r(300,2300);}}
  if(id=="slick"){W={id,20480,256,32,2280,1920,6.5f,158};// a sheet of cloud broken into cells, thick along lines that point at the sun, open between them
    shear=.30f;sa=158*PI/180;f32 p=-5,q=2;int tr=0;while(C.size()<52&&tr++<30000){f32 x=r(),z=r();f32 u=x*q-z*p;u-=floorf(u);f32 on=.5f+.5f*cosf(u*2*PI);if(r()>on*on*1.2f+.05f)continue;f32 R=mixf(480,1750,powf(r(),1.5f))*(.7f+.4f*on),H=r(260,430);bool ok=true;for(auto&o:C){f32 dx=x*W.L-o.x,dz=z*W.L-o.z;dx-=W.L*roundf(dx/W.L);dz-=W.L*roundf(dz/W.L);if(hypotf(dx,dz)<(o.R+R)*1.0f)ok=false;}if(!ok)continue;C.push_back({x*W.L,z*W.L,2480+r(-25,45),R,H,2});}}
  if(id=="rockies"){W={id,40960,384,36,3120,2520,33.0f,48};vector<f32>h=ground("../land/out/rockies.f32");// banks that lean on the high country, and white heaps above it
    vector<f32>g(256*256,0);for(int j=0;j<256;j++)for(int i=0;i<256;i++){f32 a=0;for(int y=-6;y<14;y+=2)for(int x=-6;x<14;x+=2)a+=h[(size_t)wr(j*8+y,2048)*2048+wr(i*8+x,2048)];g[j*256+i]=a/100;}
    int tr=0;while(C.size()<62&&tr++<20000){f32 x=r(),z=r();f32 e=g[(int)(z*256)*256+(int)(x*256)];bool hi=C.size()<30;if(hi?e<3420:e<2950)continue;f32 R=hi?r(700,1900):mixf(620,2100,powf(r(),1.7f)),H=hi?r(280,620):clampf(R*r(.75f,1.15f),500,1900);bool ok=true;for(auto&o:C){f32 dx=x*W.L-o.x,dz=z*W.L-o.z;dx-=W.L*roundf(dx/W.L);dz-=W.L*roundf(dz/W.L);if(hypotf(dx,dz)<(o.R+R)*.95f+(hi?200:700))ok=false;}if(!ok)continue;C.push_back({x*W.L,z*W.L,hi?clampf(e+r(-40,220),3420,3950):r(3950,4120),R,H,hi?1:0});}}
  if(id=="redrock"){W={id,40960,384,60,2560,7200,27.0f,200};shear=.10f;sa=5.2f;struct St{f32 x,z,R,H;};for(St q:{St{9400,21200,3700,5000},St{29800,35200,2900,4200}}){// a storm: a broad crowd of towers, taller towards the middle, under a lid that streams away on one side
      const f32 wd=5.2f,wx=cosf(wd),wz=sinf(wd);int n=(int)(q.R/115);
      for(int k=0;k<n;k++){f32 a=k*2.39996f+r(-.35f,.35f),d=sqrtf((k+.3f)/n)*q.R;f32 e=d/q.R,R=q.R*r(.24f,.36f)*(1-.18f*e),H=q.H*(1-.50f*powf(e,1.7f))*r(.80f,1.f);C.push_back({q.x+cosf(a)*d*1.18f,q.z+sinf(a)*d*.92f,2820+r(-40,60),R,max(H,R*1.3f),0});}
      // younger towers in a line behind it, each lower than the last
      for(int k=0;k<9;k++){f32 a=wd+PI+r(-.35f,.35f),d=q.R*1.12f+k*r(620,820);C.push_back({q.x+cosf(a)*d,q.z+sinf(a)*d,2860+r(-40,60),r(520,900)*(1-.035f*k),mixf(q.H*.55f,700,k/8.f)*r(.8f,1.15f),0});}
      // the lid
      for(int k=0;k<70;k++){f32 u=powf((k+r())/70,.70f)*2.35f-.35f,v=r(-1,1)*(.60f+.16f*u),e=clampf(u/2.0f,0,1),rr=mixf(1700,1050,e)*r(.85f,1.2f);f32 px=q.x+(wx*u-wz*v)*q.R,pz=q.z+(wz*u+wx*v)*q.R;S.push_back({px,2820+q.H+mixf(-120,210,e)+r(-70,70),pz,rr,mixf(700,390,e)*r(.9f,1.15f),rr*r(.8f,1.f)});}
      for(int k=0;k<5;k++){f32 rr=r(700,1150);S.push_back({q.x+r(-1300,1100),2820+q.H+r(60,400),q.z+r(-1100,1100),rr,rr*.6f,rr});}}
    int tr=0;size_t n0=C.size();while(C.size()<n0+62&&tr++<20000){f32 x=r()*W.L,z=r()*W.L,q=r(),R=q<.4f?r(480,800):q<.82f?r(800,1300):r(1300,1900),H=R*r(.7f,1.35f);bool ok=true;for(auto&o:C){f32 dx=x-o.x,dz=z-o.z;dx-=W.L*roundf(dx/W.L);dz-=W.L*roundf(dz/W.L);if(hypotf(dx,dz)<(o.R+R)*1.0f+600)ok=false;}if(!ok)continue;C.push_back({x,z,2890+r(-60,80),R,H,0});}}
  for(auto&q:C)if(q.kind==2)raft(S,r,q,sa);else cumulus(S,r,q,q.kind==1?shear*1.4f:shear,sa);printf("%s: %zu clouds, %zu bubbles\n",id.c_str(),C.size(),S.size());
  const int F=2;int nx=W.nx*F,ny=W.ny*F,nz=nx;f32 hx=W.L/nx,hy=W.H/ny;Vol A;A.set(nx,ny,nz,1e20f);
  // fill the bubbles, in air that is itself stirred about
  auto warp=[&](f32 x,f32 y,f32 z,f32*o){f32 k=1/2560.f,q=1/853.33f;o[0]=(N.b.at(x*k,y*k,z*k)-.5f)*420+(N.b.at(x*q+.3f,y*q,z*q)-.5f)*170;o[1]=(N.b.at(x*k+.4f,y*k+.2f,z*k)-.5f)*260+(N.b.at(x*q,y*q+.6f,z*q)-.5f)*130;o[2]=(N.b.at(x*k,y*k+.7f,z*k+.5f)-.5f)*420+(N.b.at(x*q,y*q,z*q+.8f)-.5f)*170;};
  vector<vector<int>>bin(nz);for(size_t i=0;i<S.size();i++){int a=floorf((S[i].z-S[i].rz-240)/hx),b=ceilf((S[i].z+S[i].rz+240)/hx);for(int k=a;k<=b;k++)bin[wr(k,nz)].push_back(i);}
  for(auto&b:bin){sort(b.begin(),b.end());b.erase(unique(b.begin(),b.end()),b.end());}
  #pragma omp parallel for schedule(dynamic,4)
  for(int k=0;k<nz;k++){f32 z=(k+.5f)*hx;for(int i:bin[k]){const Sph&s=S[i];int x0=floorf((s.x-s.rx-240)/hx),x1=ceilf((s.x+s.rx+240)/hx),y0=max(0,(int)floorf((s.y-s.ry-180-W.y0)/hy)),y1=min(ny-1,(int)ceilf((s.y+s.ry+180-W.y0)/hy));f32 dz=z-s.z;dz-=W.L*roundf(dz/W.L);for(int j=y0;j<=y1;j++){f32 y=W.y0+(j+.5f)*hy;for(int a=x0;a<=x1;a++){f32&t=A.d[A.id(wr(a,nx),j,k)];if(t==0)continue;f32 x=(a+.5f)*hx,o[3];warp(x,y,z,o);f32 ex=(x+o[0]-s.x)/s.rx,ey=(y+o[1]-s.y)/s.ry,ez=(dz+o[2])/s.rz;if(ex*ex+ey*ey+ez*ez<1)t=0;}}}}
  // flat bottoms: nothing below the height where the air turns to cloud
  {vector<f32>B((size_t)nx*nz,1e9f);for(auto&q:C){int R=ceilf((q.R*2.4f+400)/hx),i0=q.x/hx,k0=q.z/hx;for(int k=-R;k<=R;k++)for(int i=-R;i<=R;i++){f32 d=hypotf(i,k)*hx/(q.R*2.4f+400);if(d>1)continue;f32&t=B[(size_t)wr(k0+k,nz)*nx+wr(i0+i,nx)];f32 w=q.b;if(t>1e8f||w<t)t=w;}}
    #pragma omp parallel for
    for(int k=0;k<nz;k++)for(int i=0;i<nx;i++){f32 b=B[(size_t)k*nx+i];if(b>1e8f)continue;b+=(N.b.at((i+.5f)*hx/1280,.3f,(k+.5f)*hx/1280)-.5f)*90;for(int j=0;j<ny;j++)if(W.y0+(j+.5f)*hy<b)A.d[A.id(i,j,k)]=1e20f;}}
  double fill=0;for(f32 x:A.d)fill+=x==0;printf("filled %.2f%%\n",100*fill/A.d.size());Vol I;I.nx=nx;I.ny=ny;I.nz=nz;I.d.resize(A.d.size());for(size_t i=0;i<A.d.size();i++)I.d[i]=A.d[i]==0?1e20f:0;edt(A,hx,hy);edt(I,hx,hy);for(size_t i=0;i<A.d.size();i++)A.d[i]=sqrtf(A.d[i])-sqrtf(I.d[i])+(A.d[i]>0?-.5f:.5f)*hx*.5f;vector<f32>().swap(I.d);
  // how thick it is everywhere, with the same noise the game will cut it with
  Vol D;D.set(nx,ny,nz);Vol P;P.set(W.nx,W.ny,W.nx);
  #pragma omp parallel for
  for(int j=0;j<W.ny;j++)for(int k=0;k<W.nx;k++)for(int i=0;i<W.nx;i++){f32 t=0;for(int a=0;a<F*F*F;a++)t+=A.d[A.id(i*F+(a&1),j*F+((a>>1)&1),k*F+(a>>2))];P.d[P.id(i,j,k)]=roundf(enc(t/(F*F*F))*255)/255;}
  vector<f32>().swap(A.d);
  #pragma omp parallel for
  for(int j=0;j<ny;j++)for(int k=0;k<nz;k++)for(int i=0;i<nx;i++){f32 x=(i+.5f)*hx,y=W.y0+(j+.5f)*hy,z=(k+.5f)*hx;f32 q=P.at(x/W.L,(y-W.y0)/W.H,z/W.L);if(q<=.5f)continue;D.d[D.id(i,j,k)]=SIG*shape((q-.5f)*2,N.r.at(x/1280,y/1280,z/1280),N.g.at(x/341.333f,y/341.333f,z/341.333f));}
  double mass=0;for(f32 x:D.d)mass+=x;printf("mean thickness %.5f\n",mass/D.d.size());
  // depth of cloud towards the sun, layer by layer from the top down
  f32 el=W.el*PI/180,az=W.az*PI/180;f32 sx=cosf(el)*cosf(az),sy=sinf(el),sz=cosf(el)*sinf(az);Vol T;T.set(nx,ny,nz);{f32 ds=hy/sy;int n=max(2,(int)ceilf(ds/hx*1.2f));for(int j=ny-1;j>=0;j--){
      #pragma omp parallel for
      for(int k=0;k<nz;k++)for(int i=0;i<nx;i++){f32 x=(i+.5f)*hx,z=(k+.5f)*hx,t=0;for(int m=0;m<n;m++){f32 q=(m+.5f)/n*ds,X=x+sx*q,Z=z+sz*q,Y=(j+.5f)+sy*q/hy;int jj=min(ny-1,(int)Y);if(j+1>=ny&&Y>=ny)break;t+=D.d[D.id(wr((int)floorf(X/hx),nx),jj,wr((int)floorf(Z/hx),nz))];}t*=ds/n;if(j+1<ny){f32 X=(x+sx*ds)/hx-.5f,Z=(z+sz*ds)/hx-.5f;int a=floorf(X),b=floorf(Z);f32 fx=X-a,fz=Z-b;auto g=[&](int p,int q){return T.d[T.id(wr(p,nx),j+1,wr(q,nz))];};t+=mixf(mixf(g(a,b),g(a+1,b),fx),mixf(g(a,b+1),g(a+1,b+1),fx),fz);}T.d[T.id(i,j,k)]=t;}}}
  // the wandering of light. forward throws are left out and the cloud thinned to match, which gives the same answer in far fewer turns
  int lx=W.nx/2,ly=W.ny/2;Vol Ls,Lm,Lu;Ls.set(lx,ly,lx);Lm.set(lx,ly,lx);Lu.set(lx,ly,lx);const f32 K=1-GE,SM=SIG*K;f32 cx=W.L/lx,cy=W.H/ly;size_t busy=0;
  #pragma omp parallel for schedule(dynamic,1) reduction(+:busy)
  for(int k=0;k<lx;k++)for(int j=0;j<ly;j++)for(int i=0;i<lx;i++){Rng q{hsh((uint32_t)(k*lx+i)*131071u+j*8191u+7u)};f32 m=0,ts=0;int R=nx/lx,Ry=ny/ly;for(int b=0;b<Ry;b++)for(int e=0;e<R;e++)for(int a=0;a<R;a++){size_t o=D.id(i*R+a,j*Ry+b,k*R+e);ts+=expf(-T.d[o]*.25f);}
      for(int b=-1;b<=Ry;b++)for(int e=-1;e<=R;e++)for(int a=-1;a<=R;a++){int jj=j*Ry+b;if(jj<0||jj>=ny)continue;m=max(m,D.d[D.id(wr(i*R+a,nx),jj,wr(k*R+e,nz))]);}ts/=R*R*Ry;size_t o=Ls.id(i,j,k);Ls.d[o]=ts;if(m<=0){Lm.d[o]=-1;Lu.d[o]=-1;continue;}busy++;
      auto den=[&](f32 x,f32 y,f32 z){int jj=(int)floorf((y-W.y0)/hy);if(jj<0||jj>=ny)return 0.f;return D.d[D.id(wr((int)floorf(x/hx),nx),jj,wr((int)floorf(z/hx),nz))];};auto tau=[&](f32 x,f32 y,f32 z){int jj=clampf(floorf((y-W.y0)/hy),0,ny-1);return T.d[T.id(wr((int)floorf(x/hx),nx),jj,wr((int)floorf(z/hx),nz))];};
      double s=0,u=0;for(int p=0;p<PATHS;p++){f32 x=0,y=0,z=0;for(int t=0;t<10;t++){x=(i+q())*cx;y=W.y0+(j+q())*cy;z=(k+q())*cx;if(den(x,y,z)>SIG*.15f)break;}s+=expf(-tau(x,y,z)*K);f32 far=0;for(int b=0;b<60;b++){f32 cu=q()*2-1,ph=q()*2*PI,w=sqrtf(max(0.f,1-cu*cu)),dx=w*cosf(ph),dz=w*sinf(ph),dy=cu;bool out=false;for(;;){f32 l=-logf(1-q()*.999999f)/SM;x+=dx*l;y+=dy*l;z+=dz*l;far+=l;if(y>W.y0+W.H){u+=1;out=true;break;}if(y<W.y0){out=true;break;}if(far>26000){u+=dy>0;out=true;break;}if(q()*SIG<den(x,y,z))break;}if(out)break;s+=expf(-tau(x,y,z)*K);if(b==59)u+=.5f;}}
      Lm.d[o]=s/PATHS;Lu.d[o]=u/PATHS;}
  printf("light in %zu places\n",busy);
  // let the numbers run out into the empty air around, so that edges blend with something sensible
  for(int it=0;it<6;it++){Vol a=Lm,b=Lu;for(int k=0;k<lx;k++)for(int j=0;j<ly;j++)for(int i=0;i<lx;i++){size_t o=Lm.id(i,j,k);if(a.d[o]>=0)continue;f32 s=0,u=0;int n=0;for(int q=0;q<6;q++){int x=i+(q==0)-(q==1),y=j+(q==2)-(q==3),z=k+(q==4)-(q==5);if(y<0||y>=ly)continue;size_t e=Lm.id(wr(x,lx),y,wr(z,lx));if(a.d[e]>=0){s+=a.d[e];u+=b.d[e];n++;}}if(n){Lm.d[o]=s/n;Lu.d[o]=u/n;}}}
  {double s=0,u=0;size_t n=0;f32 mx=0;for(size_t i=0;i<Lm.d.size();i++)if(Lm.d[i]>=0){s+=Lm.d[i];u+=Lu.d[i];n++;mx=max(mx,Lm.d[i]);}printf("sun inside: mean %.2f max %.2f, from above %.2f\n",s/n,mx,u/n);for(size_t i=0;i<Lm.d.size();i++)if(Lm.d[i]<0){Lm.d[i]=s/n;Lu.d[i]=u/n;}}
  // shade on the ground
  int G=512;vector<f32>H((size_t)G*G);double sh=0;for(int k=0;k<G;k++)for(int i=0;i<G;i++){f32 X=(i+.5f)/G*nx-.5f,Z=(k+.5f)/G*nz-.5f;int a=floorf(X),b=floorf(Z);f32 fx=X-a,fz=Z-b;auto g=[&](int p,int q){return expf(-T.d[T.id(wr(p,nx),0,wr(q,nz))]);};f32 e=mixf(mixf(g(a,b),g(a+1,b),fx),mixf(g(a,b+1),g(a+1,b+1),fx),fz);H[(size_t)k*G+i]=e;sh+=e;}printf("sun on the ground: %.0f%%\n",100*sh/(G*G));
  auto put=[&](const char*n,const vector<f32>&d){FILE*f=fopen(("out/"+id+"."+n).c_str(),"wb");fwrite(d.data(),4,d.size(),f);fclose(f);};put("sdf",P.d);put("ls",Ls.d);put("lm",Lm.d);put("lu",Lu.d);put("cs",H);FILE*f=fopen(("out/"+id+".txt").c_str(),"w");fprintf(f,"%g %d %d %g %g\n",W.L,W.nx,W.ny,W.y0,W.H);fclose(f);}
