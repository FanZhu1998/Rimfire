# solid.py: the solids of a cockpit. metres, the pilot's eye is the origin: x right, y up, z back
import numpy as np
A=np.asarray; f8=np.float64
def nrm(v): return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12)
class Solid:
    def __init__(s): s.P=[]; s.N=[]; s.U=[]; s.F=[]; s.K=[]; s.n=0
    def add(s,P,N,U,F,k=1.): P=A(P,f8); s.P.append(P); s.N.append(nrm(A(N,f8))); s.U.append(A(U,f8)); s.F.append(A(F,int)+s.n); s.K.append(np.full(len(P),float(k))); s.n+=len(P)
    # triangles with the normals of their own flat faces, or smoothed where faces meet at less than `soft` degrees
    def tris(s,P,U,F,soft=0.,k=1.):
        P=A(P,f8); U=A(U,f8); F=A(F,int); n=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); ok=np.linalg.norm(n,axis=1)>1e-13; F=F[ok]; n=n[ok]; fn=nrm(n); C=F.reshape(-1); V=P[C]; UV=U[C]; N=np.repeat(fn,3,0)
        if soft>0:
            key=np.round(V,6); _,inv=np.unique(key,axis=0,return_inverse=True); inv=inv.reshape(-1); order=np.argsort(inv,kind='stable'); st=np.searchsorted(inv[order],np.arange(inv.max()+2)); w=np.repeat(n,3,0); c=np.cos(np.radians(soft)); N2=N.copy()
            for g in range(len(st)-1): ix=order[st[g]:st[g+1]]; d=N[ix]@N[ix].T; N2[ix]=((d>c)[...,None]*w[ix][None]).sum(1)
            N=N2
        # equal corners are kept once
        Q=np.concatenate([np.round(V,6),np.round(nrm(N),3),np.round(UV,6)],1); _,i,inv=np.unique(Q,axis=0,return_index=True,return_inverse=True); s.add(V[i],N[i],UV[i],inv.reshape(-1).reshape(-1,3),k)
    # a sheet of points G[i][j] with places in the picture T[i][j]
    def sheet(s,G,T,soft=40.,flip=False,k=1.):
        G=A(G,f8); T=A(T,f8); a,b=G.shape[:2]; i,j=np.meshgrid(np.arange(a-1),np.arange(b-1),indexing='ij'); p=(i*b+j).reshape(-1); F=np.concatenate([np.stack([p,p+b,p+b+1],1),np.stack([p,p+b+1,p+1],1)]); F=F[:,::-1] if flip else F; s.tris(G.reshape(-1,3),T.reshape(-1,2),F,soft,k)
    # rings of points one above the other, joined; the last one closed with a lid if cap
    def rings(s,L,T,cap=False,soft=35.,flip=False,k=1.):
        n=len(L[0]); P=np.concatenate([A(l,f8) for l in L]); U=np.concatenate([A(t,f8) for t in T]); F=[]
        for i in range(len(L)-1):
            for j in range(n): q=(j+1)%n; a,b,c,d=i*n+j,i*n+q,(i+1)*n+j,(i+1)*n+q; F+=[(a,b,d),(a,d,c)]
        if cap: o=(len(L)-1)*n; F+=[(o,o+j,o+j+1) for j in range(1,n-1)]
        F=A(F); s.tris(P,U,F[:,::-1] if flip else F,soft,k)
    def tube(s,path,r,T,n=10,soft=60.,up=(0,1,0),k=1.,flat=1.,caps=True):
        X=A(path,f8); m=len(X); r=np.broadcast_to(A(r,f8),(m,)); t=np.gradient(X,axis=0); t=nrm(t); up=(0,0,1.) if np.abs(t@A(up,f8)).max()>.93 else up; u=nrm(A(up,f8)-t*(t@A(up,f8))[:,None]); v=np.cross(t,u); a=np.arange(n)/n*2*np.pi; L=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(X,axis=0),axis=1))]); G=[];Q=[]
        for i in range(m): c=np.append(a,2*np.pi); G.append(X[i]+r[i]*(np.cos(c)[:,None]*u[i]+np.sin(c)[:,None]*v[i]*flat)); Q.append([T(L[i],e/(2*np.pi)) for e in c])
        s.sheet(G,Q,soft,k=k)
        if caps:
            for i,f in ((0,False),(m-1,True)): s.rings([X[i]+r[i]*(np.cos(a)[:,None]*u[i]+np.sin(a)[:,None]*v[i]*flat)],[[Q[i][0]]*n],True,flip=not f,k=k)
    def done(s): return np.concatenate(s.P),np.concatenate(s.N),np.concatenate(s.U),np.concatenate(s.F),np.concatenate(s.K)
# a rectangle with round corners as a closed line, anticlockwise seen from the front (x right, y down)
def rrect(w,h,r,n=3):
    o=[]; r=max(1e-4,min(r,w/2,h/2))
    for cx,cy,a in ((w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)):
        for i in range(n+1): t=np.radians(a+90*i/n); o.append((cx+r*np.cos(t),cy+r*np.sin(t)))
    return A(o)
def circle(d,n=16): t=np.arange(n)/n*2*np.pi; return np.stack([np.cos(t),np.sin(t)],1)*d/2
# the board all instruments sit on: flat in the middle, its wings turned towards the pilot. x, y in mm (y down from the top), z: how far it stands out
class Board:
    def __init__(b,top,tilt,xb,turn,reg): b.o=A(top,f8); t=np.radians(tilt); b.D=A((0,-np.cos(t),np.sin(t))); b.O=A((0,np.sin(t),np.cos(t))); b.xb=xb; b.be=np.radians(turn); b.reg=reg
    def __call__(b,x,y,z=0.):
        x=A(x,f8); y=A(y,f8); z=np.broadcast_to(A(z,f8),x.shape); s=np.maximum(np.abs(x)-b.xb,0); g=np.sign(x); c,n=np.cos(b.be),np.sin(b.be); on=s>0; X=g*np.minimum(np.abs(x),b.xb)+g*s*c-np.where(on,g*z*n,0); W=s*n+z*np.where(on,c,1); return b.o+(X[...,None]*A((1,0,0))+y[...,None]*b.D+W[...,None]*b.O)*1e-3
    def uv(b,x,y): u,v=b.reg.uv(A(x)+b.reg.W/2,A(y)); return np.stack([u,v],-1)
    # something that stands out from the board. loops: (how far in from its outline, how high)
    def out(b,S,x,y,w,h,r,loops,cap=True,z0=0.,soft=30.,seg=3,k=1.,round_=0):
        L=[];T=[]
        for i,z in loops: q=circle(w-2*i,round_) if round_ else rrect(w-2*i,h-2*i,max(.05,r-i),seg); L.append(b(x+q[:,0],y+q[:,1],z0+z)); T.append(b.uv(x+q[:,0],y+q[:,1]))
        S.rings(L,T,cap,soft,flip=True,k=k)
