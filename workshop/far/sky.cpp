// sky.cpp: what the air looks like. Rayleigh, dust and ozone, one bounce followed exactly and the rest gathered up (after Hillaire 2020). Written as a small table per battlefield
#include <cstdio>
#include <cmath>
#include <cstdlib>
#include <vector>
#include <string>
#include <algorithm>
using namespace std;typedef double D;struct V{D x,y,z;};static V operator+(V a,V b){return{a.x+b.x,a.y+b.y,a.z+b.z};}static V operator*(V a,D s){return{a.x*s,a.y*s,a.z*s};}static V mul(V a,V b){return{a.x*b.x,a.y*b.y,a.z*b.z};}static D dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}static D len(V a){return sqrt(dot(a,a));}static V ex(V a){return{exp(-a.x),exp(-a.y),exp(-a.z)};}
const D R0=6360,R1=6460,PI=M_PI;D turb=1,mieH=1.2,mg=.78;V tint={1,1,1};
struct M{V sR,sM,ext;};static M med(D h){D r=exp(-h/8.),m=exp(-h/mieH)*turb,o=max(0.,1-fabs(h-25)/15);V sR=V{5.802e-3,13.558e-3,33.1e-3}*r,sM=mul(V{3.996e-3,3.996e-3,3.996e-3}*m,tint);V aM=V{.44e-3,.44e-3,.44e-3}*m;V oz=V{.650e-3,1.881e-3,.085e-3}*o;return{sR,sM,sR+sM+aM+oz};}
static D hit(V p,V d,D R){D b=dot(p,d),c=dot(p,p)-R*R,q=b*b-c;if(q<0)return -1;q=sqrt(q);D t0=-b-q,t1=-b+q;return t0>0?t0:t1>0?t1:-1;}
static V trans(V p,V d){if(hit(p,d,R0)>0&&dot(p,d)<0)return{0,0,0};D t=hit(p,d,R1);int n=40;D dt=t/n;V o={0,0,0};for(int i=0;i<n;i++)o=o+med(len(p+d*((i+.5)*dt))-R0).ext*dt;return ex(o);}
static D pR(D c){return 3/(16*PI)*(1+c*c);}static D pM(D c){D g=mg,k=3/(8*PI)*(1-g*g)/(2+g*g);return k*(1+c*c)/pow(1+g*g-2*g*c,1.5);}
// everything after the first bounce, as if it came evenly from all sides
static V multi(V p,V s){V L2={0,0,0},f={0,0,0};int N=8;for(int a=0;a<N;a++)for(int b=0;b<N;b++){D ct=1-2*(a+.5)/N,st=sqrt(1-ct*ct),ph=2*PI*(b+.5)/N;V up=p*(1/len(p)),t={1,0,0};D q=dot(t,up);t=t+up*(-q);t=t*(1/len(t));V bt={up.y*t.z-up.z*t.y,up.z*t.x-up.x*t.z,up.x*t.y-up.y*t.x};V d=up*ct+t*(st*cos(ph))+bt*(st*sin(ph));D g=hit(p,d,R0),e=hit(p,d,R1);bool gr=g>0;D T=gr?g:e;int n=16;D dt=T/n;V th={1,1,1};for(int i=0;i<n;i++){V x=p+d*((i+.5)*dt);M m=med(len(x)-R0);V tr=ex(m.ext*dt);V sc=m.sR+m.sM;V in={(1-tr.x)/m.ext.x,(1-tr.y)/m.ext.y,(1-tr.z)/m.ext.z};V Ts=trans(x,s);L2=L2+mul(mul(th,mul(sc,Ts)),in)*(1/(4*PI));f=f+mul(mul(th,sc),in);th=mul(th,tr);}if(gr){V x=p+d*T;V n2=x*(1/len(x));D c=max(0.,dot(n2,s));L2=L2+mul(th,trans(x*(1+1e-6),s))*(c*.32/PI);}}
  D k=1./(N*N);L2=L2*k;f=f*k;return{L2.x/(1-f.x),L2.y/(1-f.y),L2.z/(1-f.z)};}
int main(int c,char**v){string nm=v[1];D el=atof(v[2])*PI/180,alt=atof(v[3]);turb=atof(v[4]);mieH=atof(v[5]);mg=atof(v[6]);tint={atof(v[7]),atof(v[8]),atof(v[9])};
  V s={cos(el),sin(el),0};V p={0,R0+alt,0};const int NA=64,NE=96;vector<float>o(NA*NE*3);
  vector<V>ms(64*24);auto MS=[&](D h,D mu){D a=min(1.,max(0.,h/100));a=sqrt(a)*23;D b=(mu*.5+.5)*63;int i=min(22,(int)a),j=min(62,(int)b);D fa=a-i,fb=b-j;auto g=[&](int i,int j){return ms[i*64+j];};return (g(i,j)*(1-fb)+g(i,j+1)*fb)*(1-fa)+(g(i+1,j)*(1-fb)+g(i+1,j+1)*fb)*fa;};
  #pragma omp parallel for
  for(int i=0;i<24;i++)for(int j=0;j<64;j++){D h=pow(i/23.,2)*100;h=max(.01,min(99.,h));D mu=j/63.*2-1;ms[i*64+j]=multi({0,R0+h,0},{sqrt(1-mu*mu),mu,0});}
  #pragma omp parallel for schedule(dynamic)
  for(int e=0;e<NE;e++)for(int a=0;a<NA;a++){D t=(D)e/(NE-1);D elv=-.02+(PI/2+.02)*t*t;D az=PI*a/(NA-1);V d={cos(elv)*cos(az),sin(elv),cos(elv)*sin(az)};D T=hit(p,d,R1),g=hit(p,d,R0);if(g>0)T=min(T,g);int n=64;V L={0,0,0},th={1,1,1};D ct=dot(d,s),pr=pR(ct),pm=pM(ct);D t0=0;for(int i=0;i<n;i++){D t1=T*pow((i+1.)/n,2.);D dt=t1-t0;V x=p+d*(t0+dt*.5);t0=t1;D h=len(x)-R0;M m=med(h);V tr=ex(m.ext*dt);V in={(1-tr.x)/m.ext.x,(1-tr.y)/m.ext.y,(1-tr.z)/m.ext.z};V Ts=trans(x,s);V S=mul(m.sR*pr+m.sM*pm,Ts)+mul(m.sR+m.sM,MS(h,dot(x,s)/len(x)));L=L+mul(mul(th,S),in);th=mul(th,tr);}float*q=&o[(e*NA+a)*3];q[0]=L.x;q[1]=L.y;q[2]=L.z;}
  V Ts=trans(p,s);FILE*f=fopen(("out/"+nm+".sky").c_str(),"wb");float hd[4]={(float)Ts.x,(float)Ts.y,(float)Ts.z,(float)el};fwrite(hd,4,4,f);fwrite(o.data(),4,o.size(),f);fclose(f);printf("%s sun %.3f %.3f %.3f  zenith %.4f %.4f %.4f horizon-sun %.3f %.3f %.3f horizon-anti %.3f %.3f %.3f\n",nm.c_str(),Ts.x,Ts.y,Ts.z,o[(NE-1)*NA*3],o[(NE-1)*NA*3+1],o[(NE-1)*NA*3+2],o[14*NA*3],o[14*NA*3+1],o[14*NA*3+2],o[(14*NA+NA-1)*3],o[(14*NA+NA-1)*3+1],o[(14*NA+NA-1)*3+2]);}
