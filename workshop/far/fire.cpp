#include "cl.hpp"
// fire.cpp: burning fuel let go in still air. A small solver on a cube of cells: gas swells where it burns, hot gas rises, soot stays behind when it cools.
// Every few steps the cube is looked at from the front and written down as: how solid, how light falls through it from right, left, above and below, and how hot it glows
int N;typedef vector<f32> G;static inline size_t I(int i,int j,int k){return ((size_t)k*N+j)*N+i;}
static f32 smp(const G&g,f32 x,f32 y,f32 z){x=clampf(x,0,N-1.001f);y=clampf(y,0,N-1.001f);z=clampf(z,0,N-1.001f);int i=x,j=y,k=z;f32 a=x-i,b=y-j,c=z-k;const f32*p=&g[I(i,j,k)];size_t J=N,K=(size_t)N*N;return mixf(mixf(mixf(p[0],p[1],a),mixf(p[J],p[J+1],a),b),mixf(mixf(p[K],p[K+1],a),mixf(p[K+J],p[K+J+1],a),b),c);}
int main(int c,char**v){string out=v[1];N=atoi(v[2]);int seed=atoi(v[3]);f32 kind=atof(v[4]);/*0 air burst, 1 tall fireball from the ground*/int FR=64,PX=atoi(v[5]);f32 SZ=c>6?atof(v[6]):1;size_t M=(size_t)N*N*N;G u(M,0),w(M,0),y(M,0),T(M,0),D(M,0),F(M,0),p(M,0),dv(M,0),t1(M),t2(M),t3(M),t4(M),t5(M),t6(M);auto R=[&,s=(uint32_t)seed*977+5]()mutable{s=hsh(s+0x9e3779b9);return u01(s);};
  struct B{f32 x,y,z,r,t;};vector<B>bl;int nb=kind<.5f?9:7;for(int i=0;i<nb;i++){f32 a=R()*6.283f,q=R()*2-1,r=(i?.045f+.085f*R():0)*N*SZ,s=sqrtf(1-q*q);bl.push_back({N*.5f+r*s*cosf(a),N*(kind<.5f?.44f:.02f+.16f*SZ)+r*q*(kind<.5f?1.f:.6f),N*.5f+r*s*sinf(a),N*(.055f+.050f*R())*SZ,i*.8f*R()});}
  const f32 dt=1;int sub=2;vector<uint8_t>A(PX*8*PX*8*3,0),Bm(PX*8*PX*8*3,0);G nx(M),ny(M),nz(M),cu(M);
  Box NB=make(48,[&](f32 x,f32 q,f32 z){return pf(x,q,z,4,4,seed+3);});
  for(int fr=0;fr<FR;fr++){
    if(fr>26)sub=fr>44?3:2;for(int q=0;q<sub;q++){f32 tm=fr*2+q;
      for(auto&b:bl){if(tm<b.t||tm>b.t+3)continue;
        #pragma omp parallel for
        for(int k=1;k<N-1;k++)for(int j=1;j<N-1;j++)for(int i=1;i<N-1;i++){f32 dx=i-b.x,dy=j-b.y,dz=k-b.z,d=sqrtf(dx*dx+dy*dy+dz*dz);f32 e=1+.55f*NB.at((f32)i/N*2.2f+b.r,(f32)j/N*2.2f,(f32)k/N*2.2f);f32 a=sstep(b.r*e,b.r*e*.55f,d);if(a>0){size_t m=I(i,j,k);F[m]=max(F[m],a);T[m]=max(T[m],a);f32 ox=i-N*.5f,oy=j-N*(kind<.5f?.44f:.01f+.14f*SZ),oz=k-N*.5f,od=sqrtf(ox*ox+oy*oy+oz*oz)+1;f32 s=a*N*.010f/(d+1),s2=a*N*.0165f/od;u[m]+=ox*s2;w[m]+=oy*s2;y[m]+=oz*s2;u[m]+=dx*s;w[m]+=dy*s+(kind>.5f?N*.010f*SZ*a:0);y[m]+=dz*s;}}}
      // forces: heat lifts, soot weighs, and small eddies are kept alive
      #pragma omp parallel for
      for(int k=1;k<N-1;k++)for(int j=1;j<N-1;j++)for(int i=1;i<N-1;i++){size_t m=I(i,j,k);f32 a=(y[m+N]-y[m-N]-w[I(i,j,k+1)]+w[I(i,j,k-1)])*.5f,b=(u[I(i,j,k+1)]-u[I(i,j,k-1)]-y[m+1]+y[m-1])*.5f,d=(w[m+1]-w[m-1]-u[m+N]+u[m-N])*.5f;nx[m]=a;ny[m]=b;nz[m]=d;cu[m]=sqrtf(a*a+b*b+d*d);}
      #pragma omp parallel for
      for(int k=2;k<N-2;k++)for(int j=2;j<N-2;j++)for(int i=2;i<N-2;i++){size_t m=I(i,j,k);f32 gx=cu[m+1]-cu[m-1],gy=cu[m+N]-cu[m-N],gz=cu[I(i,j,k+1)]-cu[I(i,j,k-1)],l=1/(sqrtf(gx*gx+gy*gy+gz*gz)+1e-4f);gx*=l;gy*=l;gz*=l;f32 e=.50f*sat(D[m]+T[m]*2);u[m]+=e*(gy*nz[m]-gz*ny[m]);w[m]+=e*(gz*nx[m]-gx*nz[m])+(T[m]*.060f*(kind>.5f?1.5f*SZ:.8f)-D[m]*.0015f)*N/128.f;y[m]+=e*(gx*ny[m]-gy*nx[m]);}
      // burning: fuel turns to heat and soot, and swells
      #pragma omp parallel for
      for(size_t m=0;m<M;m++){f32 bn=min(F[m],.10f*sat(T[m]*3));F[m]-=bn;T[m]=min(1.35f,T[m]+bn*.55f);D[m]+=bn*2.0f;dv[m]=bn*1.9f*(tm<20?1:.6f);f32 t=T[m];T[m]=max(0.f,t-(.0035f+.026f*t*t*t+.009f*t));}
      for(auto g:{&u,&w,&y})for(f32&q2:*g)q2*=.985f;
      // pressure: whatever flows in must flow out, save where it burns
      #pragma omp parallel for
      for(int k=1;k<N-1;k++)for(int j=1;j<N-1;j++)for(int i=1;i<N-1;i++){size_t m=I(i,j,k);t1[m]=(u[m+1]-u[m-1]+w[m+N]-w[m-N]+y[I(i,j,k+1)]-y[I(i,j,k-1)])*.5f-dv[m];}
      const f32 om=1.72f;for(int it=0;it<34;it++)for(int col=0;col<2;col++){
        #pragma omp parallel for
        for(int k=1;k<N-1;k++)for(int j=1;j<N-1;j++)for(int i=1+((j+k+col)&1);i<N-1;i+=2){size_t m=I(i,j,k);f32 s=p[m+1]+p[m-1]+p[m+N]+p[m-N]+p[m+(size_t)N*N]+p[m-(size_t)N*N];if(kind>.5f&&j==1)s+=p[m]-p[m-N];p[m]+=om*((s-t1[m])/6-p[m]);}}
      #pragma omp parallel for
      for(int k=1;k<N-1;k++)for(int j=1;j<N-1;j++)for(int i=1;i<N-1;i++){size_t m=I(i,j,k);u[m]-=(p[m+1]-p[m-1])*.5f;w[m]-=(p[m+N]-p[m-N])*.5f;y[m]-=(p[m+(size_t)N*N]-p[m-(size_t)N*N])*.5f;if(kind>.5f&&j<3)w[m]=max(w[m],0.f);}
      // carry everything along; twice for the things that are seen, to keep their edges
      #pragma omp parallel for
      for(int k=0;k<N;k++)for(int j=0;j<N;j++)for(int i=0;i<N;i++){size_t m=I(i,j,k);f32 hx=i-u[m]*dt*.5f,hy=j-w[m]*dt*.5f,hz=k-y[m]*dt*.5f;f32 a=smp(u,hx,hy,hz),b=smp(w,hx,hy,hz),d=smp(y,hx,hy,hz);f32 x0=i-a*dt,y0=j-b*dt,z0=k-d*dt;t2[m]=smp(u,x0,y0,z0);t3[m]=smp(w,x0,y0,z0);t4[m]=smp(y,x0,y0,z0);t5[m]=smp(T,x0,y0,z0);t6[m]=smp(D,x0,y0,z0);nx[m]=smp(F,x0,y0,z0);ny[m]=a;nz[m]=b;cu[m]=d;}
      #pragma omp parallel for
      for(int k=1;k<N-1;k++)for(int j=1;j<N-1;j++)for(int i=1;i<N-1;i++){size_t m=I(i,j,k);f32 a=ny[m],b=nz[m],d=cu[m];auto fix=[&](const G&o,const G&n){f32 bk=smp(n,i+a*dt,j+b*dt,k+d*dt);f32 r=n[m]+.5f*(o[m]-bk);int x=clampf(i-a*dt,0,N-2),q3=clampf(j-b*dt,0,N-2),z=clampf(k-d*dt,0,N-2);f32 lo=1e9,hi=-1e9;for(int e=0;e<8;e++){f32 g=o[I(x+(e&1),q3+((e>>1)&1),z+(e>>2))];lo=min(lo,g);hi=max(hi,g);}return clampf(r,lo,hi);};t1[m]=fix(T,t5);dv[m]=fix(D,t6);}
      u.swap(t2);w.swap(t3);y.swap(t4);T.swap(t1);D.swap(dv);F.swap(nx);}
    // look at it. light first: how much soot lies towards each side
    const f32 K=.085f*128/N*1.0f;G lr(M),ll(M),lt(M),lb(M);
    #pragma omp parallel for
    for(int k=0;k<N;k++){for(int j=0;j<N;j++){f32 s=0;for(int i=N-1;i>=0;i--){lr[I(i,j,k)]=s;s+=D[I(i,j,k)]*K;}s=0;for(int i=0;i<N;i++){ll[I(i,j,k)]=s;s+=D[I(i,j,k)]*K;}}for(int i=0;i<N;i++){f32 s=0;for(int j=N-1;j>=0;j--){lt[I(i,j,k)]=s;s+=D[I(i,j,k)]*K;}s=0;for(int j=0;j<N;j++){lb[I(i,j,k)]=s;s+=D[I(i,j,k)]*K;}}}
    auto ms=[](f32 o){return .62f*expf(-o*1.0f)+.26f*expf(-o*.32f)+.12f*expf(-o*.10f);};int ox=(fr%8)*PX,oy=(fr/8)*PX;f32 fade=sstep(FR,FR-14,fr);
    #pragma omp parallel for
    for(int q=0;q<PX;q++)for(int r=0;r<PX;r++){f32 X=(r+.5f)/PX*N-.5f,Y=(1-(q+.5f)/PX)*N-.5f;f32 tr=1,R_=0,L_=0,T_=0,B_=0,E=0,ed=sat(min(min(r,PX-1-r),min(q,PX-1-q))/(PX*.05f));for(int k=0;k<N&&tr>.01f;k++){f32 d=smp(D,X,Y,k),t=smp(T,X,Y,k);f32 a=1-expf(-d*K*1.9f);f32 g=t*t*t*.42f;E+=tr*g*(.35f+.65f*sat(1-a*.4f))*128.f/N*.16f;if(a>0){f32 m=tr*a;R_+=m*ms(smp(lr,X,Y,k));L_+=m*ms(smp(ll,X,Y,k));T_+=m*ms(smp(lt,X,Y,k));B_+=m*ms(smp(lb,X,Y,k));tr*=1-a;}}
      f32 al=1-tr;f32 i1=al>.003f?1/al:0;al*=fade*ed;E*=ed;int m=((oy+q)*PX*8+ox+r)*3;A[m]=sat(al)*255+.5f;A[m+1]=sat(R_*i1)*255+.5f;A[m+2]=sat(L_*i1)*255+.5f;Bm[m]=sat(T_*i1)*255+.5f;Bm[m+1]=sat(B_*i1)*255+.5f;Bm[m+2]=sat(sqrtf(E*.5f))*255+.5f;}
    if(fr%8==7){printf("%s frame %d\n",out.c_str(),fr+1);fflush(stdout);}}
  for(int z=0;z<2;z++){FILE*f=fopen(("out/"+out+(z?".b":".a")+".ppm").c_str(),"wb");fprintf(f,"P6\n%d %d\n255\n",PX*8,PX*8);auto&q=z?Bm:A;fwrite(q.data(),1,q.size(),f);fclose(f);}}
