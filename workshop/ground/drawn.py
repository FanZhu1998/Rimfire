# mat.py: nine tiling surfaces for physically based light. Each is modelled as relief first; colour, lean, shade in the cracks and roughness all come out of that relief
import numpy as np, sys, time
from numba import njit, prange
from PIL import Image
from scipy.spatial import cKDTree
from scipy import ndimage as nd
N=512; ax=(np.arange(N)+.5)/N; U,V=np.meshgrid(ax,ax); g=lambda a,s:nd.gaussian_filter(a,s,mode='wrap')
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def noise(cx,cy,seed,u=U,v=V):
    r=np.random.default_rng(seed); a=r.uniform(0,2*np.pi,(cy,cx)); gx,gy=np.cos(a),np.sin(a); x=(u%1)*cx; y=(v%1)*cy; i=np.floor(x).astype(int); j=np.floor(y).astype(int); fx=x-i; fy=y-j; i%=cx; j%=cy
    q=lambda a,b,p,s: gx[b%cy,a%cx]*p+gy[b%cy,a%cx]*s; f=lambda t:t*t*t*(t*(t*6-15)+10); wx,wy=f(fx),f(fy)
    return 1.5*((q(i,j,fx,fy)*(1-wx)+q(i+1,j,fx-1,fy)*wx)*(1-wy)+(q(i,j+1,fx,fy-1)*(1-wx)+q(i+1,j+1,fx-1,fy-1)*wx)*wy)
def fbm(cx,cy,o,seed,gain=.5,u=U,v=V):
    t=0;a=1;w=0
    for k in range(o): t=t+a*noise(cx*2**k,cy*2**k,seed+k*13,u,v); w+=a; a*=gain
    return t/w
def cells(n,seed,sx=1.,sy=1.,u=U,v=V,k=2,p=2):
    r=np.random.default_rng(seed); P=r.uniform(0,1,(n,2))*[sx,sy]; t=cKDTree(P,boxsize=[sx,sy]); q=np.stack([(u%1)*sx,(v%1)*sy],-1).reshape(-1,2)%[sx,sy]; d,i=t.query(q,k=k,workers=2,p=p); c=P[i[:,0]]; dx=(q-c); dx-=np.array([sx,sy])*np.round(dx/[sx,sy]); return d[:,0].reshape(N,N),d[:,1].reshape(N,N),i[:,0].reshape(N,N),dx[:,0].reshape(N,N),dx[:,1].reshape(N,N),r
@njit(parallel=False)
def stones(H,I,P,R,Z,A,F,base):  # broken rocks: each the space under a handful of planes
    n=H.shape[0]
    for k in range(len(R)):
        r=R[k]; cx,cy=P[k]; m=int(r*n*1.5)+2; ix,iy=int(cx*n),int(cy*n)
        for y in range(iy-m,iy+m+1):
            for x in range(ix-m,ix+m+1):
                dx=((x+.5)/n-cx)/r; dy=((y+.5)/n-cy)/r; h=1e9
                for f in range(F.shape[1]):
                    q=F[k,f,0]*dx+F[k,f,1]*dy+F[k,f,2]
                    if q<h: h=q
                if h<=0: continue
                z=Z[k]+h*r*A[k]; j=y%n; i=x%n
                if z>H[j,i]: H[j,i]=z; I[j,i]=k
def rocks(H,I,n,r0,r1,pw,seed,flat=.8,z0=0.,z1=0.,mask=None):
    r=np.random.default_rng(seed); P=r.uniform(0,1,(n,2)); u=r.uniform(0,1,n); R=(r0**(1-pw)+u*(r1**(1-pw)-r0**(1-pw)))**(1/(1-pw))
    if mask is not None: k=mask[(P[:,1]*N).astype(int),(P[:,0]*N).astype(int)]>r.uniform(0,1,n); P,R=P[k],R[k]; n=len(R)
    o=np.argsort(-R); P,R=P[o],R[o]; m=9; F=np.zeros((n,m,3)); a=np.sort(r.uniform(0,2*np.pi,(n,m-2)),1); s=r.uniform(.9,2.6,(n,m-2)); d=r.uniform(.72,1.05,(n,m-2)); F[:,:m-2,0]=np.cos(a)*s; F[:,:m-2,1]=np.sin(a)*s; F[:,:m-2,2]=s*d; t=r.uniform(-.38,.38,(n,2,2)); F[:,m-2:,0]=t[:,:,0]; F[:,m-2:,1]=t[:,:,1]; F[:,m-2:,2]=r.uniform(.50,1.,(n,2)); stones(H,I,P,R,H[(P[:,1]*N).astype(int)%N,(P[:,0]*N).astype(int)%N]*.5+r.uniform(z0,z1+1e-9,n)-R*.12,np.full(n,flat),F,0); return r.uniform(0,1,max(1,n))
def occl(H):  # how shut in each spot is, looked at from near to far
    o=0
    for s,w in ((1.5,.30),(4,.30),(10,.25),(26,.15)): o=o+w*np.clip((g(H,s)-H)/(s*.55),-.6,1)
    return np.clip(1-1.05*np.clip(o,0,1)**.8,.12,1),np.clip(-o,0,1)
S=[];
def out(name,h,tall,lum,rough,ao=1.,edge=.25):  # h: relief in shares of the tile, times tall. lum: paint, about 1. rough: 0 mirror .. 1 chalk
    H=h*tall*N; gx=(np.roll(H,-1,1)-np.roll(H,1,1))/2; gy=(np.roll(H,-1,0)-np.roll(H,1,0))/2; l=np.sqrt(gx*gx+gy*gy+1); O,E=occl(H); L=lum*(1-ao*(1-O)*.72)*(1+edge*E); L=np.clip(L/L.mean()*.5,0,1); Q=np.clip(rough+.10*(1-O)-.06*E,.05,1); im=np.stack([L,-gx/l*.5+.5,-gy/l*.5+.5,Q],-1); print('%-7s light %.2f..%.2f lean %.2f shut %.2f rough %.2f'%(name,np.percentile(L,3),np.percentile(L,97),np.hypot(gx/l,gy/l).mean(),O.mean(),Q.mean())); S.append((name,(np.clip(im,0,1)*255+.5).astype(np.uint8),H))
t0=time.time()
# 0 wall: massive sandstone. slabs split off along upright and level joints, each face leaning its own way
wx=.022*fbm(4,3,4,1)+.004*fbm(24,18,2,9); wy=.018*fbm(3,4,4,2)+.003*fbm(20,26,2,8)
def slabs(n,seed,sy,amp,tilt,gr,gw,share,wk):
    d1,d2,i,x,y,r=cells(n,seed,1.,sy,U+wx*wk,V+wy*wk,p=7); a=r.uniform(-1,1,(n+1,2)); p=r.uniform(0,1,n+1); q=r.uniform(0,1,n+1); m=(q[i]<share); e=d2-d1; return (p[i]*amp+(a[i,0]*x+a[i,1]*y*.7)*tilt)*m-gr*np.exp(-(e/gw)**1.2)*(q[i]>.45),p[i],m
b0,p0,_=slabs(16,11,.40,.060,.30,.018,.006,1.,1.); b1,p1,_=slabs(75,12,.55,.026,.34,.010,.004,.8,1.3); on=ss(-.15,.25,fbm(4,3,3,14)); b2,p2,_=slabs(520,13,.6,.010,.36,.005,.0028,.65,1.7); b3,p3,_=slabs(2600,15,.7,.0035,.34,.0,.002,.6,2.); o3=ss(-.05,.35,fbm(7,6,3,16))
bed=0; r=np.random.default_rng(5)
for y in np.sort(r.uniform(0,1,5)):
    q=((V+wy*1.1-y+.5)%1)-.5; w=ss(-.15,.25,fbm(4,3,3,int(y*999))); bed=bed+w*(.016*np.exp(-np.maximum(q,0)/.035)*(q>0)-.008*np.exp(-(q/.003)**2))
h=b0+b1+b2*on+b3*o3+bed+.014*fbm(9,7,6,20,.54)+.003*fbm(60,60,2,21); streak=fbm(24,2,4,22,.6)
out('wall',h,1.,1+.18*fbm(5,5,4,23)+.10*(p0-.5)+.10*(p1-.5)+.12*streak,.76-.12*np.clip(streak,0,1)+.05*fbm(12,12,3,24),ao=.9)
# 1 beds: slabs of every thickness, each broken back unevenly, rubble caught on the ledges
wy=.016*fbm(3,4,4,31)+.003*fbm(26,18,3,32); r=np.random.default_rng(33); m=19; th=np.cumsum(r.uniform(.2,1.8,m)**1.7); th/=th[-1]; v=(V+wy)%1; k=np.searchsorted(th,v)%m; lo=np.concatenate([[0],th])[k]; hi=th[k]; f=(v-lo)/(hi-lo); T=hi-lo; base=r.uniform(0,1,m)[k]; ph=r.uniform(0,1,m)[k]
cut=fbm(7,5,4,34,.55,U+ph,V+ph*3); prot=.034*base+.030*ss(-.06,.06,cut)+.014*ss(-.03,.03,fbm(17,11,3,36,.5,U+ph*5,V+ph)); prof=(1-np.exp(-np.maximum(f,0)*T/.0040))*(1-np.exp(-np.maximum(1-f,0)*T/.0018)); d1,d2,i1,x1,y1,r2=cells(260,35,1.,1.6,U+.012*fbm(9,9,3,30),V+wy,p=6); q=r2.uniform(0,1,400); h=prot*prof-.006*np.exp(-((d2-d1)/.0028)**1.2)*(q[i1]>.55)+(q[i1]-.5)*.010*prof+.013*fbm(11,14,6,37,.56)
I=np.full((N,N),-1); K=h.copy(); t=rocks(K,I,1500,.0025,.013,2.5,38,.7,-.004,.0,mask=np.clip((prof<.5)*(base<.65)*1.,0,1)*.9); out('beds',np.maximum(h,K),1.,1+.30*(base-.5)+.14*fbm(6,9,4,39),.86-.10*base,ao=.85)
# 2 scree: broken rock of every size, lying as it fell
H=.018*fbm(4,4,5,41); I=np.full((N,N),-1); t=rocks(H,I,9500,.0032,.050,2.35,42,.85,-.003,.003); col=np.where(I>=0,t[np.maximum(I,0)],.35); out('scree',H,1.,.80+.42*col+.10*fbm(4,4,3,43),.90-.14*col)
# 3 grit: hard desert ground. runnels, a crust, stones let down onto it by the wind
rn=1-np.abs(fbm(5,5,5,51,.55))*2.4; H=.010*fbm(3,3,5,52)-.0055*np.clip(rn,0,1)**3+.0012*fbm(90,90,2,53); I=np.full((N,N),-1); t=rocks(H,I,5200,.0016,.0085,2.9,54,.75,-.0006,.0004,mask=.25+.75*ss(-.2,.35,fbm(6,6,4,55))); t2=rocks(H,I,70,.009,.022,2.2,56,.7,-.003,.0); st=(I>=0); out('grit',H,1.,1.02+.12*fbm(5,5,5,57)-.16*st*t[np.maximum(I,0)%len(t)]+.10*np.clip(rn,0,1)**3,.92-.12*st)
# 4 dune: wind ripples that fork and run out
wv=.10*fbm(2,3,4,61)+.012*fbm(12,12,3,62); q=(V*19+U*5+wv*19); f=q%1; rip=np.where(f<.72,f/.72,(1-f)/.28); am=.25+.75*ss(-.35,.30,fbm(3,3,4,63)); q2=(V*52+U*21+wv*46); r2=.5+.5*np.sin(2*np.pi*q2); h=.0060*g(rip,1.1)*am+.0008*r2*am+.020*fbm(2,2,4,64); I=np.full((N,N),-1); K=h.copy(); t=rocks(K,I,330,.0015,.005,2.8,65,.7,-.001,0,mask=1-am); out('dune',K,1.,1.0+.06*fbm(4,4,5,66)+.05*g(rip,1.5)*am-.15*(I>=0),.93-.08*(I>=0),edge=.12)
# 5 turf: bunch grass and small shrubs with bare earth between
H=.012*fbm(4,4,5,71); d1,d2,i1,x1,y1,r=cells(5200,72); sz=r.uniform(.35,1,6000); an=np.arctan2(y1,x1); q=np.clip(1-d1/(.0105*sz[i1])*(1+.25*np.sin(an*7+i1)),0,1); den=ss(-.35,.25,fbm(6,6,4,73)); tu=q**.6*den*(sz[i1]>.5); H=H+tu*.0085*sz[i1]+.0012*fbm(120,120,1,74)*tu; d1,d2,i2,x1,y1,r=cells(150,75); s2=r.uniform(0,1,200); q=np.clip(1-(d1/(.012+.016*s2[i2]))**2,0,1)*(s2[i2]>.62); H=H+q**.6*.014*(1+.9*fbm(52,52,3,76)); out('turf',H,1.,1.06+.20*fbm(5,5,5,77)-.34*tu*sz[i1]*.6-.50*q,.94-.05*tu)
# 6 snow: wind has cut it into long low blades
wv=.05*fbm(3,2,4,81); a=1-np.abs(fbm(4,15,4,82,.5,U+V*.0,V+wv))*2.; b=fbm(3,6,5,83,.5,U,V+wv); h=.0085*np.clip(a,0,1)**2*ss(-.3,.4,b)+.016*b+.0009*fbm(80,120,2,84); out('snow',h,1.,1+.02*fbm(4,4,4,85),.62+.16*fbm(7,7,4,86),ao=.45,edge=.05)
# 7 crown: a forest seen from above
r=np.random.default_rng(91); H=np.zeros((N,N))-.012+.004*fbm(8,8,3,92); lum=np.full((N,N),.34); n=2300; P=r.uniform(0,1,(n,2)); R=r.uniform(.0075,.0185,n); Z=r.uniform(.4,1,n); C=r.uniform(.72,1.25,n); den=ss(-.75,-.25,fbm(5,5,3,93))
for k in np.argsort(Z):
    x,y=P[k]
    if den[int(y*N),int(x*N)]<.5: continue
    m=int(R[k]*N*1.25)+2; ix,iy=int(x*N),int(y*N); yy,xx=np.mgrid[iy-m:iy+m+1,ix-m:ix+m+1]; dx=(xx+.5)/N-x; dy=(yy+.5)/N-y; d=np.hypot(dx,dy)/R[k]; an=np.arctan2(dy,dx); arm=1+.16*np.cos(an*(6+k%3)+k)+.09*np.cos(an*13+k*2.1); c=Z[k]*.022+(1-d*arm)*R[k]*1.5; o=(d*arm<1.0); j=yy%N; i=xx%N; h0=H[j,i]; w=o&(c>h0); H[j,i]=np.where(w,c,h0); lum[j,i]=np.where(w,C[k]*(.62+.55*np.clip(1-d*arm,0,1)),lum[j,i])
out('crown',H,1.,lum*2,.88+0*H,ao=1.1,edge=.3)
# 8 slick: old dunes turned to stone. fine laminae that cut across each other, and a net of shallow cracks
wv=.05*fbm(2,3,3,101); d1,d2,i1,x1,y1,r=cells(9,102,1.,2.2,U,V+wv); di=r.uniform(-.5,.5,20); q=(V+wv+U*0+di[i1]*x1*.9)*46; lam=.5+.5*np.sin(2*np.pi*q+3*fbm(6,6,3,103)); lam2=.5+.5*np.sin(2*np.pi*q*2.7); c1,c2,j1,u1,v1,r=cells(130,104,1.,1.,U+.02*fbm(6,6,3,105),V+.02*fbm(6,6,3,106)); cr=np.exp(-((c2-c1)/.0035)**1.3); p1,p2,k1,_,_,r=cells(60,107); pit=np.clip(1-(p1/(.006+.016*r.uniform(0,1,80)[k1]))**2,0,1)*(r.uniform(0,1,80)[k1]>.55)
h=.0035*lam*(.4+.6*lam2)+.030*fbm(2,3,3,108,.42)+.010*(1-np.clip((c2-c1)/.03,0,1))*-1*.5-.0045*cr-.012*pit**.7+.0016*fbm(40,40,3,109); out('slick',h,1.,1+.13*(lam-.5)+.10*fbm(3,5,4,110)-.10*cr,.66+.10*lam-.10*np.clip(fbm(20,3,3,111),0,1))
D='drawn/'; A=np.concatenate([x[1] for x in S],0); Image.fromarray(A[...,:3]).save(D+'ground.webp',quality=int(sys.argv[1]) if len(sys.argv)>1 else 84,method=6); Image.fromarray(A[...,3]).save(D+'rough.webp',quality=72,method=6)
import os; print('KB',os.path.getsize(D+'ground.webp')//1024,os.path.getsize(D+'rough.webp')//1024,'%.0fs'%(time.time()-t0))
# a look at them under a low sun
P=[]; s=np.array([-.62,-.45,.64]); C=dict(wall=(.55,.30,.19),beds=(.50,.24,.15),scree=(.48,.33,.24),grit=(.55,.38,.25),dune=(.62,.44,.29),turf=(.33,.31,.16),snow=(.9,.92,.95),crown=(.10,.15,.06),slick=(.62,.36,.24))
for n,a,H in S:
    f=a/255.; nx,ny=f[...,1]*2-1,f[...,2]*2-1; nz=np.sqrt(np.maximum(.02,1-nx*nx-ny*ny)); l=np.clip(nx*s[0]+ny*s[1]+nz*s[2],0,1); c=np.array(C[n])*(f[...,:1]*2)*(l[...,None]*2.6*np.array([1,.9,.75])+.34*np.array([.6,.75,1.])); hv=np.array([s[0],s[1],s[2]+1]); hv/=np.linalg.norm(hv); nh=np.clip(nx*hv[0]+ny*hv[1]+nz*hv[2],0,1); al=f[...,3]**2; sp=.04*al**2/(np.pi*(nh*nh*(al**2-1)+1)**2)*l; c=c+sp[...,None]*2.2; P.append((np.clip(1-np.exp(-c*1.5),0,1)**(1/2.2)*255).astype(np.uint8))
Image.fromarray(np.concatenate([np.concatenate(P[i:i+3],1) for i in(0,3,6)],0)).save('mat.jpg',quality=88)
