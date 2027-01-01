# sim.py name h nx ny minutes ... : lets warm, moist air rise and turn to cloud. a small weather model: air that cannot be squeezed, heat and water carried along by it,
# water that condenses where the air has risen high enough and warms it as it does. every few minutes the cloud is written down
import numpy as np, numba as nb, scipy.fft as sf, sys, time, os, json
f4=np.float32
@nb.njit(fastmath=True,inline='always')
def samp(F,x,y,z,nx,ny,nz):
    i=int(np.floor(x)); j=int(np.floor(y)); k=int(np.floor(z)); fx=x-i; fy=y-j; fz=z-k
    if j<0: j=0; fy=f4(0)
    if j>=ny-1: j=ny-2; fy=f4(1)
    i0=i%nx; i1=i0+1
    if i1==nx: i1=0
    k0=k%nz; k1=k0+1
    if k1==nz: k1=0
    a=F[j,k0,i0]; b=F[j,k0,i1]; c=F[j,k1,i0]; d=F[j,k1,i1]; e=F[j+1,k0,i0]; f=F[j+1,k0,i1]; g=F[j+1,k1,i0]; h=F[j+1,k1,i1]
    p=(a+(b-a)*fx); q=(c+(d-c)*fx); r=(e+(f-e)*fx); s=(g+(h-g)*fx); m=p+(q-p)*fz; n=r+(s-r)*fz
    return m+(n-m)*fy, min(a,b,c,d,e,f,g,h), max(a,b,c,d,e,f,g,h)
# the wind at any place, in cells per step. ox,oy,oz: where a field's own points lie within a cell
@nb.njit(fastmath=True,inline='always')
def wind(U,V,W,x,y,z,nx,ny,nz):
    return samp(U,x,y-f4(.5),z-f4(.5),nx,ny,nz)[0], samp(V,x-f4(.5),y,z-f4(.5),nx,ny+1,nz)[0], samp(W,x-f4(.5),y-f4(.5),z,nx,ny,nz)[0]
@nb.njit(parallel=True,fastmath=True)
def trace(U,V,W,ox,oy,oz,my,nx,ny,nz,PX,PY,PZ,sg):
    for j in nb.prange(my):
        for k in range(nz):
            for i in range(nx):
                x=f4(i+ox); y=f4(j+oy); z=f4(k+oz); u,v,w=wind(U,V,W,x,y,z,nx,ny,nz); u2,v2,w2=wind(U,V,W,x-f4(.5*sg)*u,y-f4(.5*sg)*v,z-f4(.5*sg)*w,nx,ny,nz)
                PX[j,k,i]=x-f4(sg)*u2-f4(ox); PY[j,k,i]=y-f4(sg)*v2-f4(oy); PZ[j,k,i]=z-f4(sg)*w2-f4(oz)
@nb.njit(parallel=True,fastmath=True)
def carry(F,PX,PY,PZ,QX,QY,QZ,A,O,lim):
    my,nz,nx=F.shape
    for j in nb.prange(my):
        for k in range(nz):
            for i in range(nx): A[j,k,i]=samp(F,PX[j,k,i],PY[j,k,i],PZ[j,k,i],nx,my,nz)[0]
    for j in nb.prange(my):
        for k in range(nz):
            for i in range(nx):
                b=samp(A,QX[j,k,i],QY[j,k,i],QZ[j,k,i],nx,my,nz)[0]; a,lo,hi=samp(F,PX[j,k,i],PY[j,k,i],PZ[j,k,i],nx,my,nz); v=a+f4(.5)*(F[j,k,i]-b)
                O[j,k,i]=min(max(v,lo),hi) if lim else v
@nb.njit(parallel=True,fastmath=True)
def thomas(R,lam,rf,rc,h2):
    ny,nz,nx=R.shape
    for k in nb.prange(nz):
        c=np.zeros((ny,),nb.float64); d=np.zeros((ny,),nb.complex128)
        for i in range(nx):
            l=lam[k,i]
            for j in range(ny):
                lo=rf[j]/h2 if j>0 else 0.; up=rf[j+1]/h2 if j<ny-1 else 0.; di=-(lo+up)+rc[j]*l
                if l>-1e-14 and j==0: di-=1./h2
                if j==0: c[0]=up/di; d[0]=R[0,k,i]/di
                else: m=di-lo*c[j-1]; c[j]=up/m; d[j]=(R[j,k,i]-lo*d[j-1])/m
            for j in range(ny-2,-1,-1): d[j]-=c[j]*d[j+1]
            for j in range(ny): R[j,k,i]=d[j]
@nb.njit(parallel=True,fastmath=True)
def diverge(U,V,W,rf,rc,h,D):
    ny,nz,nx=D.shape
    for j in nb.prange(ny):
        for k in range(nz):
            k1=k+1 if k<nz-1 else 0
            for i in range(nx):
                i1=i+1 if i<nx-1 else 0; D[j,k,i]=(rc[j]*(U[j,k,i1]-U[j,k,i]+W[j,k1,i]-W[j,k,i])+rf[j+1]*V[j+1,k,i]-rf[j]*V[j,k,i])/h
@nb.njit(parallel=True,fastmath=True)
def ungrad(U,V,W,P,h):
    ny,nz,nx=P.shape
    for j in nb.prange(ny):
        for k in range(nz):
            for i in range(nx):
                p=P[j,k,i]; U[j,k,i]-=(p-P[j,k,i-1])/h; W[j,k,i]-=(p-P[j,k-1,i])/h
                if j>0: V[j,k,i]-=(p-P[j-1,k,i])/h
# a touch of friction from layer to layer, against stripes one cell high
@nb.njit(parallel=True,fastmath=True)
def calm(F,k):
    my,nz,nx=F.shape
    for q in nb.prange(nz):
        p=np.empty(nx,F.dtype)
        for i in range(nx): p[i]=F[0,q,i]
        for j in range(1,my-1):
            for i in range(nx): v=F[j,q,i]; F[j,q,i]=v+k*(p[i]-2*v+F[j+1,q,i]); p[i]=v
@nb.njit(parallel=True,fastmath=True)
def cloudy(H,Q,he,qs,al,C):
    ny,nz,nx=H.shape
    for j in nb.prange(ny):
        for k in range(nz):
            for i in range(nx):
                c=(Q[j,k,i]-qs[j]-al[j]*(H[j,k,i]-he[j]))/(1+al[j]*f4(2.49)); C[j,k,i]=c if c>0 else f4(0)
@nb.njit(parallel=True,fastmath=True)
def lift(V,H,Q,C,he,qe,dt,damp):
    ny,nz,nx=H.shape
    for j in nb.prange(1,ny):
        for k in range(nz):
            for i in range(nx):
                b=f4(0)
                for m in (j-1,j): c=C[m,k,i]; b+=f4(9.81)*((H[m,k,i]+f4(2.49)*c-he[m])/f4(300.)+f4(.61e-3)*(Q[m,k,i]-qe[m])-f4(1e-3)*c)
                V[j,k,i]=(V[j,k,i]+dt*f4(.5)*b)*damp[j]
@nb.njit(parallel=True,fastmath=True)
def curl(U,V,W,dt,eps,h,M):
    # small eddies that a grid like this wipes out are given back a little of their spin
    ny,nz,nx=M.shape
    for j in nb.prange(1,ny-1):
        for k in range(nz):
            kp=(k+1)%nz
            for i in range(nx):
                ip=(i+1)%nx; wx=(W[j+1,k,i]-W[j-1,k,i]-V[j,kp,i]+V[j,k-1,i]); wy=(U[j,kp,i]-U[j,k-1,i]-W[j,k,ip]+W[j,k,i-1]); wz=(V[j,k,ip]-V[j,k,i-1]-U[j+1,k,i]+U[j-1,k,i]); M[j,k,i]=np.sqrt(wx*wx+wy*wy+wz*wz)*f4(.5)/h
    for j in nb.prange(2,ny-2):
        for k in range(nz):
            kp=(k+1)%nz
            for i in range(nx):
                ip=(i+1)%nx; gx=M[j,k,ip]-M[j,k,i-1]; gy=M[j+1,k,i]-M[j-1,k,i]; gz=M[j,kp,i]-M[j,k-1,i]; l=np.sqrt(gx*gx+gy*gy+gz*gz)+f4(1e-6); gx/=l; gy/=l; gz/=l
                wx=(W[j+1,k,i]-W[j-1,k,i]-V[j,kp,i]+V[j,k-1,i])*f4(.5)/h; wy=(U[j,kp,i]-U[j,k-1,i]-W[j,k,ip]+W[j,k,i-1])*f4(.5)/h; wz=(V[j,k,ip]-V[j,k,i-1]-U[j+1,k,i]+U[j-1,k,i])*f4(.5)/h
                e=eps*h*dt; U[j,k,i]+=e*(gy*wz-gz*wy); V[j,k,i]+=e*(gz*wx-gx*wz); W[j,k,i]+=e*(gx*wy-gy*wx)
def run(name,h=16.,nx=160,ny=128,mins=26.,dt=2.5,below=420.,seed=1,th=((0,0,420.,0,14,1.),),stab=3.6,inv=1700.,invk=11.,rh=.62,shear=(1.5e-3,.4e-3),eps=.012,snap=2.,start=8.,hot=.9,q0=9.4,out='out',lid=None,noise=.35,sheet=None):
    nz=nx; y=(np.arange(ny)+.5)*h-below; rng=np.random.default_rng(seed); yp=np.maximum(y,0)
    he=np.where(y<0,0,stab*1e-3*yp)+np.maximum(0,y-inv)*(invk-stab)*1e-3; he=he.astype(f4); qs=(q0*np.exp(-y/3150.)).astype(f4); al=(.065*qs).astype(f4)
    qe=np.where(y<0,q0*.90,q0*.88*np.exp(-yp/700.)+rh*qs*(1-np.exp(-yp/700.))); qe=np.minimum(qe,qs*.97).astype(f4)
    H=np.repeat(he,nz*nx).reshape(ny,nz,nx).copy(); Q=np.repeat(qe,nz*nx).reshape(ny,nz,nx).copy(); U=np.zeros((ny,nz,nx),f4); W=np.zeros((ny,nz,nx),f4); V=np.zeros((ny+1,nz,nx),f4)
    if sheet: # d: how deep the layer is, wet: how full of water, lump: how wide the first unrest, kick: how strong it is, gaps: how much drier the dry parts are
        d,wet,lump,kick,gaps=sheet; ly=(y>-below*.0-d*.35)&(y<d); he=np.where(y<-d*.35,0,0)+np.maximum(0,y+d*.35)*1.9e-3+np.maximum(0,y-d)*(9.0-1.9)*1e-3; he=he.astype(f4); qs=(q0*np.exp(-y/3150.)).astype(f4); al=(.065*qs).astype(f4)
        def lumps(l,sd): r=np.random.default_rng(sd); g=np.fft.fft2(r.normal(size=(nz,nx))); kk=np.fft.fftfreq(nx)*nx; g*=np.exp(-.5*(l/h*2*np.pi)**2*((kk[:,None]/nz)**2+(kk[None,:]/nx)**2)*.35); g=np.fft.ifft2(g).real; return g/g.std()
        big=lumps(1500.,seed); mid=lumps(lump,seed+1); prof=np.clip((y+d*.35)/(d*.3),0,1)*np.clip((d-y)/(d*.35),0,1); qe=(qs*(.72)).astype(f4); H=np.repeat(he,nz*nx).reshape(ny,nz,nx).copy(); Q=np.repeat(qe,nz*nx).reshape(ny,nz,nx).copy()
        Q+=(prof[:,None,None]*(qs*(wet-.72))[:,None,None]*np.clip(1+gaps*big,0,1.15)[None]).astype(f4); H+=(prof[:,None,None]*kick*(mid*.7+.5*lumps(lump*.45,seed+2))[None]).astype(f4)
    su=(shear[0]*(y-600)).astype(f4); sw=(shear[1]*(y-600)).astype(f4); U+=su[:,None,None]; W+=sw[:,None,None]
    yf=np.arange(ny+1)*h-below; rf=np.exp(-np.maximum(yf,0)/9000.); rc=np.exp(-np.maximum(y,0)/9000.)
    damp=np.ones(ny+1,f4); top=yf[-1]; m=yf>top-14*h; damp[m]=np.exp(-dt*.05*((yf[m]-top+14*h)/(14*h))**2)
    kx=np.arange(nx//2+1); kz=np.arange(nz); lam=(2*np.cos(2*np.pi*kx/nx)-2)[None,:]/h**2+(2*np.cos(2*np.pi*kz/nz)-2)[:,None]/h**2
    PX,PY,PZ,QX,QY,QZ,A,O=[np.empty((ny,nz,nx),f4) for _ in range(8)]; PXv,PYv,PZv,QXv,QYv,QZv,Av,Ov=[np.empty((ny+1,nz,nx),f4) for _ in range(8)]; C=np.zeros((ny,nz,nx),f4); M=np.zeros((ny,nz,nx),f4); D=np.empty((ny,nz,nx),f4)
    X=(np.arange(nx)+.5)*h-nx*h/2; Z=X; n0=[]
    ky=np.fft.fftfreq(ny)*ny
    for q in range(3): # three rounds of unrest, in lumps of about 150 metres
        g=np.fft.fftn(rng.normal(size=(ny,nz,nx))); g*=np.exp(-.5*(150./h*2*np.pi)**2*((ky[:,None,None]/ny)**2+(kz2(kz,nz)[None,:,None]/nz)**2+(kz2(kz,nz)[None,None,:]/nx)**2)*.35); g=np.fft.ifftn(g).real.astype(f4); n0.append(g/g.std())
    os.makedirs(out,exist_ok=True); t=0.; nxt=start*60; i=0; T0=time.time(); saved=[]
    while t<mins*60:
        # warm, moist patches near the ground. each: where, how wide, from when to when, how strong
        gb=np.zeros((nz,nx),f4)
        for (x0,z0,R,a,b,s) in th:
            on=np.clip((t/60-a)/1.2,0,1)*np.clip((b-t/60)/1.2,0,1)*s
            if on>0: dx=X-x0; dz=Z-z0; dx-=np.round(dx/(nx*h))*nx*h; dz-=np.round(dz/(nz*h))*nz*h; r2=(dx[None,:]**2+dz[:,None]**2)/R**2; gb=np.maximum(gb,(on*np.exp(-r2*r2)).astype(f4))
        nb0=max(3,int(below*.5/h)); k=dt/28.
        for j in range(nb0):
            sh=(i//7)%nz; nn=np.roll(n0[(i//40)%3][j],(sh,sh//2),(0,1)); w=gb*(1+noise*nn); H[j]+=k*(hot*w-H[j]*(gb>.02)); Q[j]+=k*np.where(gb>.02,(q0*(.90+.115*np.clip(w,0,1.25))-Q[j]),0)
        cloudy(H,Q,he,qs,al,C); lift(V,H,Q,C,he,qe,f4(dt),damp)
        if sheet: # the top of a cloud looks out into space and cools
            top_=(C>.03)&(np.concatenate([C[1:],C[-1:]*0])<.03); H[top_]-=f4(dt*4.5e-3); base_=(C>.03)&(np.concatenate([C[:1]*0,C[:-1]])<.03); H[base_]+=f4(dt*2.2e-3)
        if eps>0: curl(U,V,W,f4(dt),f4(eps),f4(h),M)
        V[0]=0; V[-1]=0; diverge(U,V,W,rf,rc,h,D); R=sf.rfft2(D.astype(np.float64),axes=(1,2),workers=2); thomas(R,lam,rf,rc,h*h); P=sf.irfft2(R,s=(nz,nx),axes=(1,2),workers=2).astype(f4); ungrad(U,V,W,P,f4(h)); V[0]=0; V[-1]=0
        s=f4(dt/h); u,v,w=U*s,V*s,W*s
        trace(u,v,w,.5,.5,.5,ny,nx,ny,nz,PX,PY,PZ,1.); trace(u,v,w,.5,.5,.5,ny,nx,ny,nz,QX,QY,QZ,-1.); H2=np.empty_like(H); carry(H,PX,PY,PZ,QX,QY,QZ,A,H2,True); H=H2; Q2=np.empty_like(Q); carry(Q,PX,PY,PZ,QX,QY,QZ,A,Q2,True); Q=Q2
        trace(u,v,w,0.,.5,.5,ny,nx,ny,nz,PX,PY,PZ,1.); trace(u,v,w,0.,.5,.5,ny,nx,ny,nz,QX,QY,QZ,-1.); U2=np.empty_like(U); carry(U,PX,PY,PZ,QX,QY,QZ,A,U2,True)
        trace(u,v,w,.5,.5,0.,ny,nx,ny,nz,PX,PY,PZ,1.); trace(u,v,w,.5,.5,0.,ny,nx,ny,nz,QX,QY,QZ,-1.); W2=np.empty_like(W); carry(W,PX,PY,PZ,QX,QY,QZ,A,W2,True)
        trace(u,v,w,.5,0.,.5,ny+1,nx,ny,nz,PXv,PYv,PZv,1.); trace(u,v,w,.5,0.,.5,ny+1,nx,ny,nz,QXv,QYv,QZv,-1.); V2=np.empty_like(V); carry(V,PXv,PYv,PZv,QXv,QYv,QZv,Av,V2,True); U,V,W=U2,V2,W2
        for F in (H,Q,U,W,V): calm(F,f4(.012))
        t+=dt; i+=1
        if t>=nxt or i%60==0:
            cloudy(H,Q,he,qs,al,C); hit=np.nonzero(C.max((1,2))>.05)[0]; print(f'{name} {t/60:5.1f} min  up {V.max():.1f} m/s  cloud from {y[hit[0]] if len(hit) else 0:.0f} to {y[hit[-1]] if len(hit) else 0:.0f} m, {(C>.05).mean()*100:.2f}% of the box, thickest {C.max():.2f} g/kg, {(time.time()-T0)/i:.2f} s a step',flush=True)
        if t>=nxt: nxt+=snap*60; fn=f'{out}/{name}_{int(round(t/60)):02d}.npy'; np.save(fn,C.astype(np.float16)); saved.append(fn)
    json.dump(dict(h=h,below=below,y0=float(y[0])),open(f'{out}/{name}.json','w')); return saved
def kz2(k,n): return np.where(k>n//2,k-n,k)
SETS={
 # little ones, finely curled
 'puffs':dict(h=9.,nx=208,ny=112,mins=12.5,dt=1.5,below=330,inv=430,rh=.60,q0=9.4,hot=1.1,noise=.75,eps=.016,th=((-560,-430,170,0,7,1.),(80,60,215,.6,8,1.),(610,-470,150,1.5,7.5,1.),(-420,560,190,1.5,8.5,1.),(560,520,130,3,8.5,1.),(-90,-640,120,3,8,.95),(640,60,110,4,9,.95)),shear=(2.2e-3,.6e-3),seed=77,snap=1.,start=7),
 # a heap that is still being fed, with a broad flat foot
 'heap':dict(h=16,nx=176,ny=144,mins=17,dt=2.5,inv=1350,rh=.68,th=((-260,-80,460,0,17,1.),(360,200,430,2,17,1.),(-60,520,330,4,17,.95),(80,-560,350,5,17,.95),(-720,340,260,7,17,.9),(760,-300,280,8,17,.95)),seed=44,snap=1.5,start=9),
 # a thunderhead: towers beside towers that boil up to where the air is warm again, and spread out there
 'storm':dict(h=54,nx=192,ny=150,dt=6.,mins=43,inv=5400,invk=13.,stab=3.7,rh=.70,below=900,q0=11.5,hot=1.5,shear=(1.25e-3,.45e-3),eps=.012,snap=3.,start=24,seed=31,noise=.4,
   th=((-600,200,1500,0,34,1.),(1500,-900,1150,5,38,1.),(-2300,1300,1000,8,40,.95),(700,1900,1050,12,44,1.),(-1300,-2000,950,15,46,.95),(2700,900,850,20,50,.95),(300,-300,1250,26,56,1.),(-3000,-500,700,28,58,.9),(1700,-2500,750,30,58,.95))),
 # a high, thin sheet that tears into rafts
 'sheet':dict(h=20,nx=256,ny=60,mins=26,dt=3.,below=360,th=(),seed=11,snap=3.,start=6.,shear=(3.0e-3,1.2e-3),sheet=(330.,1.015,420.,.55,.10),q0=5.5,eps=.010),
 # the biggest of the scattered ones
 'giant':dict(h=20,nx=176,ny=152,mins=23,dt=3.,inv=2350,below=440,th=((-60,40,620,0,15,1.),(-640,300,380,3,15,.95),(620,-260,420,5,17,1.),(180,680,340,8,18,.95),(-260,-640,330,10,19,1.)),seed=21,snap=2.,start=12,hot=1.0),
 # one tall heap with smaller ones at its foot
 'tall':dict(h=16,nx=160,ny=168,mins=19,dt=2.5,inv=1750,th=((0,0,430,0,12,1.),(-430,240,300,4,13,.9),(470,-190,290,6,15,1.),(120,480,260,8,16,.95)),seed=3),
 # broad and not so high
 'broad':dict(h=16,nx=192,ny=112,mins=18,dt=2.5,inv=760,rh=.66,th=((-520,60,360,0,12,.95),(80,-120,420,1,13,1.),(610,150,340,3,14,.95),(-120,520,280,5,14,.9),(260,-620,260,6,15,.95)),seed=5),
}
if __name__=='__main__':
    for n in sys.argv[1:]: print(n,run(n,**SETS[n]))
