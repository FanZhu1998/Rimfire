# kit.py: build an aircraft from measured stations. metres. x right, y up, z towards the tail; the nose tip is the origin
import numpy as np
from scipy.interpolate import PchipInterpolator
A=np.asarray
def nrm(v): return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12)
class Jet:
    def __init__(s,name,L,cg): s.name=name; s.L=L; s.cg=A(cg,float); s.pieces=[]; s.parts={'body':dict(pivot=[0,0,0],axis=[1,0,0])}; s.decals=[]; s.meta={}
    def part(s,name,pivot,axis): s.parts[name]=dict(pivot=[float(x) for x in pivot],axis=[float(x) for x in nrm(A(axis,float))])
    # a sheet of points G[i][j]. creases: rows j where the surface breaks. kind: skin or a colour. side: which picture it is painted from
    def sheet(s,G,part='body',kind='skin',cols=None,flip=False,mirror=True,proj=None,rough=.5,metal=0.,glow=0.,ci=(),cj=(),closed=False,tag='',col2=None,noao=False,mpart=None):
        G=A(G,float); ni,nj=G.shape[:2]; bi=[0]+sorted(set(ci))+[ni-1]; bj=[0]+sorted(set(cj))+[nj-1]
        for a,b in zip(bi[:-1],bi[1:]):
            for c,d in zip(bj[:-1],bj[1:]):
                if b<=a or d<=c: continue
                P=G[a:b+1,c:d+1]; m,n=P.shape[:2]; F=[]
                idx=lambda i,j:i*n+j
                for i in range(m-1):
                    for j in range(n-1):
                        p,q,r,t=idx(i,j),idx(i,j+1),idx(i+1,j),idx(i+1,j+1); X=P.reshape(-1,3)
                        # cut each square along its shorter diagonal
                        if np.linalg.norm(X[p]-X[t])<=np.linalg.norm(X[q]-X[r]): F+=[(p,r,t),(p,t,q)]
                        else: F+=[(p,r,q),(q,r,t)]
                F=A(F); X=P.reshape(-1,3).copy()
                if flip: F=F[:,::-1]
                fn=np.cross(X[F[:,1]]-X[F[:,0]],X[F[:,2]]-X[F[:,0]]); ar=np.linalg.norm(fn,axis=1); keep=ar>1e-9; F=F[keep]; fn=fn[keep]
                if not len(F): continue
                # equal places share one normal inside a sheet
                key=np.round(X,5); u,inv=np.unique(key,axis=0,return_inverse=True); inv=inv.reshape(-1); N=np.zeros((len(u),3))
                for k in range(3):
                    e1=X[F[:,(k+1)%3]]-X[F[:,k]]; e2=X[F[:,(k+2)%3]]-X[F[:,k]]; w=np.arccos(np.clip((nrm(e1)*nrm(e2)).sum(1),-1,1))[:,None]; np.add.at(N,inv[F[:,k]],nrm(fn)*w)
                N=nrm(N)[inv]
                base=dict(X=X,N=N,F=F,part=part,kind=kind,col=cols,col2=col2,rough=rough,metal=metal,glow=glow,proj=proj,tag=tag,noao=noao); s.pieces.append(base)
                if mirror:
                    X2=X*[-1,1,1]; N2=N*[-1,1,1]; mp=mpart if mpart is not None else (part[:-1]+'L' if part.endswith('R') else part); s.pieces.append({**base,'X':X2,'N':N2,'F':F[:,::-1],'part':mp,'mir':True})
    # ---- body: stations of points from the top centre round to the bottom centre
    def loft(s,st,crease,n=3,step=.42,sym=(True,True),**k):
        P=A([[[(p[2] if len(p)>2 else z),p[0],p[1]] for p in pts] for z,pts in st],float); zs=A([z for z,_ in st],float); m=P.shape[1]
        t=[]; 
        for a,b in zip(zs[:-1],zs[1:]): q=max(1,int(np.ceil((b-a)/step))); t+=list(a+(b-a)*np.arange(q)/q)
        t=A(t+[zs[-1]]); C=np.stack([PchipInterpolator(zs,P[:,j],axis=0)(t) for j in range(m)],1) # t,m,3 (z,x,y)
        G=[]; cj=[]
        for c in C:
            row=[]; pts=c; br=[0]+list(crease)+[m-1]; row_idx=0
            for a,b in zip(br[:-1],br[1:]):
                Q=pts[a:b+1]; pre=Q[1]*[1,-1,1] if (a==0 and sym[0]) else 2*Q[0]-Q[1]; post=Q[-2]*[1,-1,1] if (b==m-1 and sym[1]) else 2*Q[-1]-Q[-2]; E=np.vstack([pre,Q,post])
                for i in range(1,len(E)-2):
                    p0,p1,p2,p3=E[i-1:i+3]; d0,d1,d2=[max(np.linalg.norm(x)**.5,1e-4) for x in (p1-p0,p2-p1,p3-p2)]
                    m1=(p1-p0)/d0-(p2-p0)/(d0+d1)+(p2-p1)/d1; m2=(p2-p1)/d1-(p3-p1)/(d1+d2)+(p3-p2)/d2; m1*=d1; m2*=d1
                    for q in range(n): u=q/n; row.append((2*u**3-3*u*u+1)*p1+(u**3-2*u*u+u)*m1+(-2*u**3+3*u*u)*p2+(u**3-u*u)*m2)
            row.append(pts[-1]); G.append(row)
        G=A(G)[...,[1,2,0]]; s.sheet(G,cj=[c*n for c in crease],**k)
        e=G[-1]
        if np.ptp(e[:,0])+np.ptp(e[:,1])>.05: c=A([0,(e[:,1].max()+e[:,1].min())/2,e[:,2].mean()]); i=e.copy(); i[:,1]=c[1]+(i[:,1]-c[1])*.94; i[:,0]*=.96; b=i-[0,0,1.8]; s.sheet([e,i,b],kind='c',cols=(.045,.043,.042),rough=.8,proj='none',flip=True); c=c-[0,0,1.8]; s.sheet([b,np.repeat(c[None],len(e),0)],kind='c',cols=(.02,.02,.02),rough=.9,proj='none')
        return G
    # ---- a flying surface: le and te are lists of (span, z). at: how span, chord and thickness lie in space
    def surf(s,le,te,th,at,x0,x1,c0=0.,c1=1.,part='body',ns=7,nc=7,kind='skin',proj='wing',caps=True,camber=0.,mirror=True,**k):
        L=lambda x:np.interp(x,[p[0] for p in le],[p[1] for p in le]); R=lambda x:np.interp(x,[p[0] for p in te],[p[1] for p in te])
        ks=sorted(set([x0,x1]+[p[0] for p in le+te if x0<p[0]<x1])); xs=[]
        for a,b in zip(ks[:-1],ks[1:]): q=max(1,int(round(ns*(b-a)/(x1-x0)))); xs+=list(a+(b-a)*np.arange(q)/q)
        xs=A(xs+[x1]); f0=c0 if callable(c0) else (lambda x:c0); f1=c1 if callable(c1) else (lambda x:c1)
        def prof(c): c=np.clip(c,0,1); return np.where(c<.42,1-((.42-c)/.42)**2.1,1-((c-.42)/.58)**1.75)  # sharp in front, sharp behind
        def pt(x,c,sg): z=L(x)+(R(x)-L(x))*c; h=prof(c)*th(x)*.5+.0035; return at(x,z,sg*h+camber*(1-(2*c-1)**2))
        xm=(x0+x1)/2; cm=lambda x:(f0(x)+f1(x))/2; up=A(pt(xm,cm(xm),1))-A(pt(xm,cm(xm),-1)); out=A(pt(x1,cm(x1),0))-A(pt(x0,cm(x0),0)); aft=A(pt(xm,f1(xm),0))-A(pt(xm,f0(xm),0))
        def way(G,d): G=A(G,float); i,j=(G.shape[0]-1)//2,(G.shape[1]-1)//2; return float(np.dot(np.cross(G[i+1][j]-G[i][j],G[i+1][j+1]-G[i][j]),d))<0
        for sg in (1,-1):
            G=[[pt(x,f0(x)+(f1(x)-f0(x))*(1-np.cos(np.pi*q/nc))*.5,sg) for q in range(nc+1)] for x in xs]; s.sheet(G,part=part,kind=kind,flip=way(G,up*sg),proj=(proj,sg),mirror=mirror,**k)
        if caps:
            for x,d in ((x0,-out),(x1,out)): cs=[f0(x)+(f1(x)-f0(x))*q/nc for q in range(nc+1)]; G=[[pt(x,c,1) for c in cs],[pt(x,c,-1) for c in cs]]; s.sheet(G,part=part,kind=kind,flip=way(G,d),proj='edge',mirror=mirror,**k)
            for f,d in ((f0,-aft),(f1,aft)): G=[[pt(x,f(x),1) for x in xs],[pt(x,f(x),-1) for x in xs]]; s.sheet(G,part=part,kind=kind,flip=way(G,d),proj='edge',mirror=mirror,**k)
        return pt
    # ---- anything round about an axis along z. pr: (z,r)
    def ring(s,c,pr,n=20,sx=1.,sy=1.,ci=(),flip=False,a0=0.,**k): G=[[(c[0]+np.cos(a0+2*np.pi*j/n)*r*sx,c[1]+np.sin(a0+2*np.pi*j/n)*r*sy,(c[2] if len(c)>2 else 0)+z) for j in range(n+1)] for z,r in pr]; s.sheet(G,flip=not flip,ci=ci,**k)
    def ball(s,c,r,n=8,m=6,**k): G=[[(c[0]+r[0]*np.sin(np.pi*i/m)*np.cos(2*np.pi*j/n),c[1]+r[1]*np.sin(np.pi*i/m)*np.sin(2*np.pi*j/n),c[2]-r[2]*np.cos(np.pi*i/m)) for j in range(n+1)] for i in range(m+1)]; s.sheet(G,flip=True,**k)
    def box(s,a,b,**k):
        (x0,y0,z0),(x1,y1,z1)=a,b; q=lambda *p:s.sheet([[p[0],p[1]],[p[3],p[2]]],**k)
        q((x0,y1,z0),(x1,y1,z0),(x1,y1,z1),(x0,y1,z1)); q((x0,y0,z1),(x1,y0,z1),(x1,y0,z0),(x0,y0,z0)); q((x0,y0,z0),(x1,y0,z0),(x1,y1,z0),(x0,y1,z0)); q((x1,y0,z1),(x0,y0,z1),(x0,y1,z1),(x1,y1,z1)); q((x1,y0,z0),(x1,y0,z1),(x1,y1,z1),(x1,y1,z0)); q((x0,y0,z1),(x0,y0,z0),(x0,y1,z0),(x0,y1,z1))
    # ---- glass over the cockpit: stations (z, half width, sill height, top height, squareness)
    def canopy(s,st,n=9,bow=None,step=.22,tint='gold'):
        st=A(st,float); z=st[:,0]; t=[]; 
        for a,b in zip(z[:-1],z[1:]): q=max(1,int(np.ceil((b-a)/step))); t+=list(a+(b-a)*np.arange(q)/q)
        t=A(t+[z[-1]]); W,S0,Tp,Q=[PchipInterpolator(z,st[:,i])(t) for i in (1,2,3,4)]; G=[]
        for zz,w,b,h,q in zip(t,W,S0,Tp,Q): G.append([(w*np.sign(np.cos(a))*abs(np.cos(a))**q,b+(h-b)*abs(np.sin(a))**q,zz) for a in np.linspace(np.pi/2,0,n+1)])
        s.sheet(G,kind='glass',cols=(.5,.5,.5),proj='none',noao=True); s.can=(t,W,S0,Tp,Q)
        # the frame that holds it: a strip along the sill, and a hoop where there is one
        def pt(i,a,off): w,b,h,q=W[i],S0[i],Tp[i],Q[i]; return (w*abs(np.cos(a))**q*(1+off),b+(h-b)*abs(np.sin(a))**q*(1+off)+off*.2,t[i])
        s.sheet([[pt(i,.0,.028),pt(i,.09,.024),pt(i,.17,.018)] for i in range(len(t))],flip=True,tag='frame',proj='S')
        for bz in (bow or []): 
            f=lambda zz,a,off:(lambda w,b,h,q:(w*abs(np.cos(a))**q*(1+off),b+(h-b)*abs(np.sin(a))**q*(1+off),zz))(*[np.interp(zz,t,v) for v in (W,S0,Tp,Q)]); s.sheet([[f(bz-.035,a,.010),f(bz+.035,a,.010)] for a in np.linspace(np.pi/2,0,n*2+1)],kind='c',cols=(.10,.105,.11),proj='none',rough=.6,flip=True)
    # ---- crew: seat, body, helmet with a dark visor
    def pilot(s,z,y,k=1.):
        d=dict(mirror=False,proj='none'); s.box((-.26*k,y-.62,z+.16),(.26*k,y+.30,z+.40),kind='c',cols=(.045,.047,.05),rough=.7,**d); s.box((-.17*k,y+.30,z+.17),(.17*k,y+.52,z+.42),kind='c',cols=(.05,.05,.055),rough=.6,**d); s.box((-.24*k,y-.66,z-.40),(.24*k,y-.46,z+.18),kind='c',cols=(.05,.055,.05),rough=.8,**d)
        s.ball((0,y-.12,z+.02),(.235,.36,.17),10,7,kind='c',cols=(.135,.15,.11),rough=.85,**d); s.ball((.20,y-.05,z-.03),(.085,.20,.12),8,6,kind='c',cols=(.13,.145,.105),rough=.85,proj='none'); s.ball((.20,y-.28,z-.20),(.065,.065,.20),8,6,kind='c',cols=(.13,.145,.105),rough=.85,proj='none')
        s.ball((0,y+.29,z+.01),(.135,.155,.155),12,9,kind='c',cols=(.36,.37,.37),rough=.4,**d); s.ball((0,y+.30,z-.055),(.118,.085,.115),12,8,kind='c',cols=(.02,.022,.028),rough=.08,metal=.3,**d); s.ball((0,y+.185,z-.115),(.055,.06,.07),8,6,kind='c',cols=(.05,.055,.05),rough=.7,**d)
    def cockpit(s,z0,z1,w,y,panel=True):
        d=dict(mirror=False,proj='none',kind='c',rough=.75); a=w*.60; zm=z0+(z1-z0)*.35; dp=.42
        s.sheet([[(-a,y,z0),(-a*.6,y-dp*.7,z0)],[(-w,y,zm),(-w*.7,y-dp,zm)],[(-w*.9,y,z1),(-w*.7,y-dp,z1)]],cols=(.035,.037,.042),flip=False,**d); s.sheet([[(a,y,z0),(a*.6,y-dp*.7,z0)],[(w,y,zm),(w*.7,y-dp,zm)],[(w*.9,y,z1),(w*.7,y-dp,z1)]],cols=(.035,.037,.042),flip=True,**d); s.sheet([[(-a*.6,y-dp*.7,z0),(a*.6,y-dp*.7,z0)],[(-w*.7,y-dp,zm),(w*.7,y-dp,zm)],[(-w*.7,y-dp,z1),(w*.7,y-dp,z1)]],cols=(.03,.03,.035),flip=False,**d)
        if panel:
            zz=z0+.42; s.sheet([[(-w*.80,y+.10,zz-.28),(-w*.4,y+.20,zz-.30),(w*.4,y+.20,zz-.30),(w*.80,y+.10,zz-.28)],[(-w*.80,y+.08,zz),(-w*.4,y+.19,zz),(w*.4,y+.19,zz),(w*.80,y+.08,zz)]],cols=(.03,.03,.033),flip=True,**d); s.sheet([[(-w*.74,y+.08,zz),(w*.74,y+.08,zz)],[(-w*.7,y-.26,zz+.10),(w*.7,y-.26,zz+.10)]],cols=(.02,.022,.026),flip=True,**d); s.sheet([[(-w*.52,y+.05,zz+.012),(w*.52,y+.05,zz+.012)],[(-w*.5,y-.18,zz+.075),(w*.5,y-.18,zz+.075)]],cols=(.02,.10,.09),flip=True,glow=.5,**d)
            s.sheet([[(-.13,y+.20,zz-.03),(.13,y+.20,zz-.03)],[(-.12,y+.42,zz+.05),(.12,y+.42,zz+.05)]],cols=(.35,.6,.45),flip=True,mirror=False,proj='none',kind='glass',rough=.05)
    # ---- round afterburning nozzle: overlapping petals, saw-toothed or plain. they carry how far along they are, so that they can open and close
    def nozzle(s,c,r0,r1,z0,z1,n=15,teeth=True,mirror=True,cold=(.115,.112,.11),warm=(.17,.145,.125)):
        cx,cy=c; s.meta.setdefault('noz',[]).append(dict(x=cx,y=cy,z=z1,r=r1,z0=z0,r0=r0)); q=dict(kind='c',mirror=mirror,proj='none',metal=.85)
        s.ring((cx,cy),[(z0-.30,r0*1.03),(z0-.02,r0*1.04),(z0,r0*1.0)],n*2,cols=cold,rough=.42,ci=(1,),**q)
        for i in range(n):
            a=2*np.pi*(i+.5)/n; w=np.pi/n; rows=[]
            for u in np.linspace(0,1,6):
                r=r0+(r1-r0)*(u**1.35); z=z0+(z1-z0)*u*(.90 if teeth else .985); row=[]
                for v in (-1,-.55,0,.55,1): zz=z+((1-abs(v))*(z1-z0)*.12*max(0,(u-.8)/.2) if teeth else 0); rr=r*(1+.018*(1-abs(v)**3)) ; row.append((cx+np.cos(a+v*w*.985)*rr,cy+np.sin(a+v*w*.985)*rr,zz))
                rows.append(row)
            s.sheet(rows,flip=True,cols=cold,col2=warm,rough=.36,tag='petal',**q)
            out=rows; rows=[[(cx+(p[0]-cx)*(.965-.03*j/5),cy+(p[1]-cy)*(.965-.03*j/5),p[2]-.012) for p in r] for j,r in enumerate(rows)]; s.sheet(rows,flip=False,cols=(.055,.05,.048),col2=(.10,.08,.07),rough=.6,tag='petal',**q); s.sheet([out[-1],rows[-1]],flip=True,cols=(.09,.08,.075),col2=(.11,.09,.08),rough=.5,tag='petal1',**q)
        # inside: liner, flame holder, turbine face; these glow with the throttle
        s.ring((cx,cy),[(z0+.05,r0*.95),(z0-.9,r0*.93),(z0-1.7,r0*.88)],20,flip=True,cols=(.09,.075,.065),rough=.6,glow=.25,**q); s.ring((cx,cy),[(z0-1.55,r0*.90),(z0-1.60,r0*.36),(z0-1.45,.0)],20,flip=False,cols=(.05,.045,.04),rough=.6,glow=1.,**q); s.ring((cx,cy),[(z0-1.18,r0*.72),(z0-1.10,r0*.68),(z0-1.18,r0*.62)],20,flip=False,cols=(.08,.07,.06),rough=.5,glow=.8,**q)
    # ---- a store: missile with fins. fin: list of (z, chord, span, sweep)
    def missile(s,c,L,r,fins,part='body',mirror=True,col=(.62,.63,.63),nose=(.30,.31,.33),a0=.785,bands=()):
        q=dict(kind='c',mirror=mirror,proj='none',part=part); x,y,z=c; s.ring((x,y,z),[(0,0),(L*.012,r*.38),(L*.03,r*.66),(L*.065,r*.93),(L*.09,r)],8,cols=nose,rough=.3,**q); s.ring((x,y,z),[(L*.09,r),(L*.55,r),(L,r)],8,cols=col,rough=.45,**q); s.ring((x,y,z),[(L,r),(L+.001,0)],8,cols=(.06,.06,.06),rough=.7,**q)
        for b in bands: s.ring((x,y,z),[(b[0],r*1.012),(b[1],r*1.012)],8,cols=b[2],rough=.5,**q)
        for fz,ch,sp,sw in fins:
            for k in range(4): a=a0+k*np.pi/2; d=A([np.cos(a),np.sin(a),0]); p=A([x,y,z]); e=[p+d*r*.9+[0,0,fz],p+d*(r+sp)+[0,0,fz+sw],p+d*(r+sp)+[0,0,fz+sw+ch*.45],p+d*r*.9+[0,0,fz+ch]]; 
            for k in range(4): a=a0+k*np.pi/2; d=A([np.cos(a),np.sin(a),0]); o=A([-np.sin(a),np.cos(a),0])*.006; p=A([x,y,z]); e=[p+d*r*.9+[0,0,fz],p+d*(r+sp)+[0,0,fz+sw],p+d*(r+sp)+[0,0,fz+sw+ch*.45],p+d*r*.9+[0,0,fz+ch]]; s.sheet([[e[0]+o,e[1]+o],[e[3]+o,e[2]+o]],cols=col,rough=.5,**q); s.sheet([[e[0]-o,e[1]-o],[e[3]-o,e[2]-o]],cols=col,rough=.5,flip=True,**q)
flat=lambda y0,y1,x0,x1,dy=0.:(lambda x,z,h:(x,y0+(y1-y0)*(x-x0)/(x1-x0)+h,z))
def cant(x0,y0,deg):  # a fin leaning outwards: span runs up along it
    a=np.radians(deg); return lambda s,z,h:(x0+s*np.sin(a)+h*np.cos(a),y0+s*np.cos(a)-h*np.sin(a),z)
