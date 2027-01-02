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
        s.sheet(G,kind='glass',cols=(.045,.042,.036),rough=.14,metal=.35,proj='none',noao=True); s.can=(t,W,S0,Tp,Q); s.crew=[]
        # the frame that holds it: a strip along the sill, and a hoop where there is one
        def pt(i,a,off): w,b,h,q=W[i],S0[i],Tp[i],Q[i]; return (w*abs(np.cos(a))**q*(1+off),b+(h-b)*abs(np.sin(a))**q*(1+off)+off*.2,t[i])
        s.sheet([[pt(i,.0,.028),pt(i,.09,.024),pt(i,.17,.018)] for i in range(len(t))],flip=True,tag='frame',proj='S')
        for bz in (bow or []): 
            f=lambda zz,a,off:(lambda w,b,h,q:(w*abs(np.cos(a))**q*(1+off),b+(h-b)*abs(np.sin(a))**q*(1+off),zz))(*[np.interp(zz,t,v) for v in (W,S0,Tp,Q)]); s.sheet([[f(bz-.035,a,.010),f(bz+.035,a,.010)] for a in np.linspace(np.pi/2,0,n*2+1)],kind='c',cols=(.10,.105,.11),proj='none',rough=.6,flip=True)
    # ---- crew: a man strapped into an ejection seat
    # a hose, an arm, a leg: rings along a line of points
    def tube(s,P,R,n=9,round_=True,**k):
        P=A(P,float); R=list(R); d0,d1=nrm(P[1]-P[0]),nrm(P[-1]-P[-2])
        if round_: P=np.vstack([P[0]-d0*R[0],P[0]-d0*R[0]*.72,P,P[-1]+d1*R[-1]*.72,P[-1]+d1*R[-1]]); R=[0,R[0]*.70]+R+[R[-1]*.70,0]
        T=nrm(np.gradient(P,axis=0)); u=np.cross(T[0],[0,1,0] if abs(T[0][1])<.9 else [1,0,0]); G=[]
        for c,r,t in zip(P,R,T): u=nrm(u-t*np.dot(u,t)); v=np.cross(t,u); G.append([c+(u*np.cos(a)+v*np.sin(a))*r for a in np.linspace(0,2*np.pi,n+1)])
        s.sheet(G,flip=True,**k)
    # a piece of a ball: from a0 to a1 round it (0 is straight ahead), from e0 to e1 up it
    def shell(s,c,r,a0,a1,e0,e1,n=12,m=5,**k): R=np.radians; s.sheet([[(c[0]+r[0]*np.sin(a)*np.cos(e),c[1]+r[1]*np.sin(e),c[2]-r[2]*np.cos(a)*np.cos(e)) for a in np.linspace(R(a0),R(a1),n+1)] for e in np.linspace(R(e0),R(e1),m+1)],**k)
    def pilot(s,z,y,k=1.):
        s.crew.append((z,y))
        us=s.name.upper().startswith('F'); dark='35' in s.name and us; d=dict(mirror=False,proj='none',kind='c'); e=dict(mirror=True,proj='none',kind='c')
        suit=(.150,.165,.105) if us else (.085,.120,.150); vest=(.085,.095,.060) if us else (.060,.085,.060); web=(.30,.29,.22) if us else (.36,.34,.26); hat=(.055,.057,.062) if dark else (.46,.47,.47) if us else (.66,.67,.66); blk=(.030,.031,.034)
        # seat: leaning back, padded at the sides, the box for the parachute behind the head, and the loop he would pull
        lean=lambda h:.055+.30*h; q=lambda x,h,f:(x,y-.60+h,z+.12+lean(h)*.55+f)
        for x0,x1,f,c in ((-.255,-.195,-.070,(.075,.078,.083)),(.195,.255,-.070,(.075,.078,.083)),(-.195,.195,.0,(.050,.055,.045))):
            s.sheet([[q(x0,0,f),q(x1,0,f)],[q(x0,.90,f),q(x1,.90,f)]],cols=c,rough=.62,flip=True,**d); s.sheet([[q(x0,.90,f),q(x1,.90,f)],[q(x0,.90,.17),q(x1,.90,.17)]],cols=c,rough=.62,flip=True,**d)
            s.sheet([[q(x0,0,f),q(x0,.90,f)],[q(x0,0,.17),q(x0,.90,.17)]],cols=c,rough=.62,flip=True,**d); s.sheet([[q(x1,0,f),q(x1,.90,f)],[q(x1,0,.17),q(x1,.90,.17)]],cols=c,rough=.62,flip=False,**d)
        b=q(0,.90,0)[2]; s.box((-.155,y+.29,b-.015),(.155,y+.53,b+.17),cols=(.115,.118,.112),rough=.75,**d); s.box((-.120,y+.31,b-.055),(.120,y+.47,b-.015),cols=(.035,.034,.033),rough=.55,**d); s.box((.155,y+.31,b-.085),(.185,y+.50,b+.12),cols=(.085,.088,.092),rough=.5,**e); s.box((.06,y+.53,b+.02),(.10,y+.575,b+.06),cols=(.30,.30,.30),rough=.4,metal=.6,**e)
        s.box((-.235,y-.66,z-.42),(.235,y-.50,z+.16),cols=(.055,.060,.052),rough=.8,**d); s.tube([(-.055,y-.50,z-.43),(-.055,y-.40,z-.45),(0,y-.37,z-.455),(.055,y-.40,z-.45),(.055,y-.50,z-.43)],[.012]*5,6,round_=False,cols=(.62,.44,.03),rough=.5,**d)
        # legs, trunk, arms
        s.tube([(.095,y-.44,z+.03),(.150,y-.375,z-.22),(.185,y-.315,z-.47)],[.092,.084,.066],10,cols=suit,rough=.88,**e); s.tube([(.185,y-.325,z-.49),(.170,y-.62,z-.60)],[.062,.050],9,cols=suit,rough=.88,**e)
        H=A([-.47,-.38,-.25,-.10,.02,.085,.125,.17]); RX=A([.165,.172,.165,.185,.205,.165,.085,.066]); RZ=A([.125,.128,.120,.132,.130,.100,.075,.064]); ZC=A([.03,.032,.045,.062,.085,.098,.100,.085])
        s.sheet([[(np.cos(a)*rx,y+h,z+c-np.sin(a)*rz) for a in np.linspace(0,2*np.pi,19)] for h,rx,rz,c in zip(H,RX,RZ,ZC)],flip=True,cols=suit,rough=.88,**d)
        def chest(x,h,off): rx,rz,c=[float(np.interp(h,H,v)) for v in (RX,RZ,ZC)]; return (x,y+h,z+c-rz*np.sqrt(max(.04,1-(x/rx)**2))-off)
        s.sheet([[chest(x,h,.014) for x in np.linspace(.035,.158,5)] for h in np.linspace(-.33,.045,6)],cols=vest,rough=.9,flip=False,**e)
        for h,x,w,t in ((-.165,.105,.046,.056),(-.275,.100,.050,.050)): c=chest(x,h,.012); s.box((x-w,y+h-t*.9,c[2]-.040),(x+w,y+h+t*.7,c[2]+.03),cols=tuple(v*.82 for v in vest),rough=.9,**e)
        s.sheet([[chest(x0,h,.052 if -.34<h<-.10 else .024),chest(x0+.040,h,.052 if -.34<h<-.10 else .024)] for h,x0 in zip(np.linspace(-.36,.085,8),np.linspace(.008,.088,8))],cols=web,rough=.8,flip=False,**e); s.box((-.036,y-.39,z-.155),(.036,y-.335,z-.120),cols=(.34,.34,.35),rough=.3,metal=.9,**d)
        s.tube([(.205,y+.030,z+.085),(.262,y-.110,z+.060),(.272,y-.225,z+.005)],[.070,.060,.052],10,cols=suit,rough=.88,**e); s.tube([(.272,y-.235,z-.005),(.262,y-.245,z-.15),(.250,y-.235,z-.275)],[.050,.046,.036],9,cols=suit,rough=.88,**e); s.ball((.250,y-.222,z-.325),(.036,.044,.056),8,6,cols=(.060,.068,.050),rough=.7,**e); s.tube([(.250,y-.33,z-.335),(.250,y-.175,z-.345)],[.017,.021],6,cols=blk,rough=.4,**e)
        # helmet, visor, mask and the hose down to the chest
        c=(0,y+.300,z+.035); s.ball(c,(.130,.150,.158),18,13,cols=hat,rough=.30,**d); s.shell(c,(.1365,.157,.1655),-84,84,-14,37,16,7,cols=(.012,.013,.016),rough=.05,metal=.55,flip=False,**d); s.shell(c,(.1400,.1605,.169),-70,70,35,66,12,4,cols=tuple(v*.62 for v in hat),rough=.38,flip=False,**d); s.ball((.125,y+.285,z+.040),(.022,.045,.045),8,5,cols=tuple(v*.45 for v in hat),rough=.5,**e)
        s.ball((0,y+.205,z-.105),(.056,.062,.072),10,7,cols=(.055,.058,.056),rough=.62,**d); s.ball((0,y+.190,z-.165),(.024,.026,.022),8,5,cols=(.14,.14,.13),rough=.4,metal=.5,**d); s.sheet([[(.045,y+.235,z-.135),(.045,y+.205,z-.140)],[(.118,y+.255,z-.035),(.118,y+.222,z-.040)]],cols=blk,rough=.6,flip=True,**e)
        s.tube([(.010,y+.165,z-.160),(.035,y+.095,z-.190),(.070,y+.010,z-.170),(.090,y-.085,z-.130)],[.021,.020,.020,.019],7,cols=(.105,.108,.100),rough=.6,**d)
    def cockpit(s,z0,z1,w,y,panel=True): s.tub=(z0,y)
    # what is under the glass: the skin is cut open along the sill, and the hole gets a rail, walls, consoles, a floor, a black cover over the dials, and a deck behind the seat
    def open_(s):
        t,W,S0,Tp,Q=s.can; w=lambda z:float(np.interp(z,t,W))*.985; h=lambda z:float(np.interp(z,t,S0)); z0,y0=s.tub; d=dict(proj='none',kind='c'); zs=lambda a,b,q=.13:np.linspace(a,b,max(2,int(np.ceil((b-a)/q))+1))
        # where the skin meets the glass: a strip closes the step between the two
        ts=A(zs(t[0]+.01,t[-1]-.01,.09)); low=[s.under(w(z),z,h(z)) for z in ts]; s.sheet([[(w(z)/.985*1.016,h(z)+.022,z),(w(z)/.985*1.029,h(z)+.002,z),(w(z)/.985*1.024,min(h(z)-.012,(h(z)+l)/2-.01),z),(w(z)/.985*1.004,min(h(z)-.022,l-.022),z)] for z,l in zip(ts,low)],tag='frame',proj='S')
        s.cut([(w(z),z) for z in zs(t[0]+.07,t[-1]-.07,.11)],h); end=t[0]
        for i,(pz,py) in enumerate(s.crew):
            zp=z0+.42 if i==0 else pz-.90; zb=pz+.46; top=(y0+.19 if i==0 else py-.30); u=(1,.94,.78,.55,.28,0)
            # cover over the dials
            c=lambda z:max(.012,(top-h(z)))*(.12+.88*min(1,max(0,(z-end)/max(.1,zp-end)))**1.5); G=[[(w(z)*v,h(z)+.004+c(z)*(1-v**2.4),z) for v in u] for z in zs(end,zp,.10)]; s.sheet(G,cols=(.030,.031,.033),rough=.86,flip=True,**d); e=G[-1]; lip=[(a[0]*.985,max(a[1]-.035,h(zp)-.02),zp+.004) for a in e]; s.sheet([e,lip],cols=(.022,.022,.024),rough=.7,flip=True,**d)
            # dials: dark, with lit screens in front of them
            s.sheet([lip,[(a[0]*.80,h(zp)-.44,zp+.10) for a in e]],cols=(.030,.032,.035),rough=.6,flip=True,**d); q=lambda x,v:(x,top-.045-v,zp+.016+v*.19)
            s.sheet([[q(-.085,.01),q(.085,.01)],[q(-.085,.17),q(.085,.17)]],cols=(.02,.10,.09),rough=.12,glow=.5,flip=True,mirror=False,**d); s.sheet([[q(.105,.03),q(.245,.03)],[q(.105,.16),q(.245,.16)]],cols=(.02,.10,.09),rough=.12,glow=.5,flip=True,**d)
            if not (s.name.startswith('F-35') or i): s.sheet([[(-.105,top+.005,zp-.10),(.105,top+.005,zp-.10)],[(-.095,top+.20,zp+.00),(.095,top+.20,zp+.00)]],cols=(.05,.06,.05),flip=True,mirror=False,proj='none',kind='glass',rough=.05,noao=True); s.tube([(.108,top-.01,zp-.10),(.098,top+.20,zp+.0)],[.007,.006],5,round_=False,cols=(.05,.05,.055),rough=.5,metal=.5,mirror=True,**d); s.box((-.10,top-.02,zp-.20),(.10,top+.02,zp-.06),cols=(.03,.03,.032),rough=.6,mirror=False,**d)
            # the tub
            R=zs(zp+.0,zb); pr=lambda z:((w(z),h(z)+.004),(w(z)-.040,h(z)+.010),(w(z)-.050,h(z)-.035),(w(z)*.90-.045,h(z)-.125),(w(z)*.56,h(z)-.135),(w(z)*.53,h(z)-.20),(w(z)*.47,h(z)-.52),(0,h(z)-.54)); P=[[(a,b,z) for a,b in pr(z)] for z in R]
            for a,b,c_,r in ((0,2,(.110,.115,.120),.45),(2,3,(.060,.064,.068),.7),(3,4,(.034,.036,.039),.6),(4,7,(.040,.042,.045),.8)): s.sheet([g[a:b+1] for g in P],cols=c_,rough=r,flip=True,cj=range(1,b-a),**d)
            for k_,(a,l,on) in enumerate(((.16,.07,0),(.27,.10,1),(.42,.06,0),(.53,.10,1),(.70,.07,0),(.82,.08,1))): z=zp+(zb-zp)*a; s.sheet([[(w(v)*x,h(v)-.1275-.010*(.86-x)/.3,v) for x in (.60,.80)] for v in (z,z+l)],cols=(.018,.085,.075) if on else (.075,.078,.082),rough=.35,glow=.5 if on else 0,flip=True,**d)
            # wall behind the seat
            s.sheet([[(w(zb)*v,h(zb)-.01,zb) for v in u],[(w(zb)*v*.62,h(zb)-.54,zb-.03) for v in u]],cols=(.050,.053,.057),rough=.75,flip=False,**d); end=zb
        # deck behind the last seat, with two boxes and the jack that lifts the glass
        D=zs(end,t[-1],.14); s.sheet([[(w(z)*v,h(z)+.003-.030*(1-v**3)*(w(z)>.2),z) for v in (1,.92,.7,.35,0)] for z in D],cols=(.050,.053,.057),rough=.72,flip=True,**d); a=end+.10; s.box((.05,h(a)-.06,a),(.19,h(a+.34)+.035,a+.34),cols=(.095,.099,.104),rough=.55,**d); s.tube([(0,h(a)+.01,a+.05),(0,h(a+.7)+.03,min(a+.7,t[-1]-.15))],[.022,.016],7,cols=(.40,.41,.42),rough=.3,metal=.9,mirror=False,**d)
    # how high the skin stands at a place seen from above, looking near a height
    def under(s,x,z,y):
        best=None
        for g in s.pieces:
            if g['kind']!='skin' or g['part']!='body' or g['tag']=='frame': continue
            T=g['X'][g['F']]; T=T[(T[:,:,0].min(1)<=x)&(T[:,:,0].max(1)>=x)&(T[:,:,2].min(1)<=z)&(T[:,:,2].max(1)>=z)]
            for a,b,c in T:
                e,f=b-a,c-a; D=e[0]*f[2]-e[2]*f[0]
                if abs(D)<1e-9: continue
                u=((x-a[0])*f[2]-(z-a[2])*f[0])/D; v=(e[0]*(z-a[2])-e[2]*(x-a[0]))/D
                if u>-1e-6 and v>-1e-6 and u+v<1+1e-6:
                    q=a[1]+u*e[1]+v*f[1]
                    if abs(q-y)<.5 and (best is None or q>best): best=q
        return y-.05 if best is None else float(best)
    # take the skin away inside an outline seen from above. half: its points (x, z) on the right
    def cut(s,half,h):
        H=[(float(x),float(z)) for x,z in half]; P=A(H+[(-x,z) for x,z in H[::-1]]); c=P.mean(0); P=P[np.argsort(np.arctan2(P[:,1]-c[1],P[:,0]-c[0]))]; z0,z1=P[:,1].min(),P[:,1].max(); wide=P[:,0].max()
        # only its outer corners count
        hull=[]; 
        for p in sorted(map(tuple,P))+sorted(map(tuple,P),reverse=True):
            while len(hull)>1 and (hull[-1][0]-hull[-2][0])*(p[1]-hull[-2][1])-(hull[-1][1]-hull[-2][1])*(p[0]-hull[-2][0])<=1e-9 and hull[-1]!=max(map(tuple,P)): hull.pop()
            hull.append(p)
        E=[(A(a),A(b)) for a,b in zip(hull[:-1],hull[1:]) if np.hypot(b[0]-a[0],b[1]-a[1])>1e-6]; n_=0
        for g in s.pieces:
            if g['kind']!='skin' or g['part']!='body' or g['tag']=='frame': continue
            X,N,F=g['X'],g['N'],g['F']; T=X[F]; m=T.mean(1); fn=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); up=fn[:,1]>.1*np.linalg.norm(fn,axis=1); near=up&(T[:,:,2].max(1)>z0)&(T[:,:,2].min(1)<z1)&(np.abs(T[:,:,0]).min(1)<wide)&(np.abs(m[:,1]-np.array([h(z) for z in m[:,2]]))<.45)
            if not near.any(): continue
            keep=[F[~near]]; V=[X]; VN=[N]; k=len(X); new=[]
            for f in F[near]:
                rest=np.concatenate([X[f],N[f]],1); out=[]
                for a,b in E:
                    if len(rest)<3: break
                    e=b-a; q=A([e[1],-e[0]])/np.hypot(*e); D=(rest[:,[0,2]]-a)@q; o,r=[],[]
                    for i in range(len(rest)):
                        p0,p1,d0,d1=rest[i],rest[(i+1)%len(rest)],D[i],D[(i+1)%len(rest)]; (o if d0>1e-7 else r).append(p0)
                        if (d0>1e-7)!=(d1>1e-7): x=p0+(p1-p0)*(d0/(d0-d1)); o.append(x); r.append(x)
                    if len(o)>2: out.append(A(o))
                    rest=A(r) if len(r)>2 else A([])
                for o in out:
                    V.append(o[:,:3]); VN.append(nrm(o[:,3:])); new+=[(k,k+i,k+i+1) for i in range(1,len(o)-1)]; k+=len(o); n_+=1
            F=np.concatenate(keep+([A(new,int)] if new else [])); X=np.concatenate(V); N=np.concatenate(VN); ar=np.linalg.norm(np.cross(X[F[:,1]]-X[F[:,0]],X[F[:,2]]-X[F[:,0]]),axis=1); F=F[ar>1e-9]; u,i=np.unique(F,return_inverse=True); g['X'],g['N'],g['F']=X[u],N[u],i.reshape(-1,3)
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
