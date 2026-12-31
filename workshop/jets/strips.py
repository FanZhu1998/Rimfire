# strips.py: the formation lights. Thin glowing strips on the nose, the engine trunks, the fins and the wing tips, laid on the skin like the decals.
# each patch is five times as wide as the light itself: what is left over carries its shine on the paint. u: along, v: across
import numpy as np, json, base64, math, re
import jets; from kit import *
src=open('marks.py').read(); exec(src[src.index('zz=lambda'):src.index('P0=')].replace("x0,y0,tw,th=T[tile]","x0,y0,tw,th=0,0,1,1").replace("/W,1-","*1.,1-").replace(")/H))",")))"))
P0=math.pi/2
def unpack(m,sc): f=lambda s,t:np.frombuffer(base64.b64decode(s),t); x=f(m['x'],'<i2').reshape(-1,3)/32767*sc; n=f(m['n'],'<i1').reshape(-1,4)[:,:3]/127; i=f(m['i'],'<u2' if len(x)<65536 else '<u4').reshape(-1,3).astype(int); c=f(m['c'],'u1').reshape(-1,4); return x,n,i,c
def shoot(X,I,o,d): # first thing each ray meets
    a,b,c=X[I[:,0]],X[I[:,1]],X[I[:,2]]; e1,e2=b-a,c-a; h=np.cross(d,e2); det=(e1*h).sum(1); ok=abs(det)>1e-12; inv=np.where(ok,1/np.where(ok,det,1),0); s=o-a; u=(s*h).sum(1)*inv; q=np.cross(s,e1); v=(q@d)*inv; t=(e2*q).sum(1)*inv; hit=ok&(u>=-1e-6)&(v>=-1e-6)&(u+v<=1+1e-6)&(t>1e-6); t=np.where(hit,t,1e9); k=int(t.argmin()); return (k,t[k],u[k],v[k]) if t[k]<1e8 else None
def lay(X,N,I,C,p0,p1,d,wide,nx=11,ny=3,off=.012):
    # a strip from p0 to p1, thrown on the body along d
    p0,p1,d=A(p0),A(p1),nrm(A(d)); al=nrm(p1-p0); ac=nrm(np.cross(al,d)); P=[];U=[];G=[]
    for v in np.linspace(0,1,ny):
        for u in np.linspace(0,1,nx):
            o=p0+(p1-p0)*u+ac*(v-.5)*wide; r=shoot(X,I,o,d)
            if r is None: return None
            k,t,b,c=r; i=I[k]; n=nrm(N[i[0]]*(1-b-c)+N[i[1]]*b+N[i[2]]*c); P.append(np.concatenate([o+d*t+n*off,n])); U.append((u,v)); G.append(C[i[0],3]<128)
    F=[]
    for j in range(ny-1):
        for k in range(nx-1): p=j*nx+k; F+=[(p,p+1,p+nx),(p+1,p+nx+1,p+nx)]
    return A(P),A(U),F,sum(G)
# nose: height above the reference line is searched for; trunk: seen from the side, before the wing begins. z in metres from the middle of the jet, nose to minus
S={'f22':dict(nose=(-6.3,-4.9,.9),trunk=(-3.3,-2.2,.9),fin=(1.55,14.35,.95),tip=(6.35,12.95,.85)),'f35':dict(nose=(-5.2,-4.0,.9),trunk=(-2.6,-1.7,.8),fin=(1.45,13.05,.85),tip=(4.95,10.75,.85)),'j20':dict(nose=(-6.7,-5.2,.9),trunk=(-2.7,-1.4,.9),fin=(1.35,18.55,.85),tip=(6.05,17.10,.80)),'j35':dict(nose=(-5.8,-4.5,.9),trunk=(-2.9,-1.9,.8),fin=(1.35,13.10,.85),tip=(5.30,11.95,.80)),'j16':dict(nose=(-7.4,-6.0,.9),trunk=(-2.9,-1.6,.9),fin=(1.95,16.15,1.05),tip=(6.45,15.55,.95))}
H=.42
def go(k):
    j=jets.ALL[k](); d=D[k]; w,f=d['w'],d['f']; q=S[k]; p=f'../../jets/{k}.json'; J=json.load(open(p)); X,N,I,C=unpack(J['mesh'],J['meta']['sc']); L=[]; cg=A(j.cg)
    for nm in ('nose','trunk'):
        z0,z1,_=q[nm]; best=None
        for y in np.arange(-.6,1.2,.05):
            tilt=.62 if nm=='nose' else .0; r=lay(X,N,I,C,(9,y+9*tilt,z0),(9,y+9*tilt,z1),(-1,-tilt,0),H*(.62 if nm=='nose' else .8),ny=5,off=.018 if nm=='nose' else .035)
            if r is None or r[3]>0: continue
            P=r[0]; dx=np.abs(np.diff(P[:,0].reshape(5,-1),axis=1)).max(); dy=np.abs(np.diff(P[:,0].reshape(5,-1),axis=0)).max(); nxm=P[:,3].min(); up=P[:,4].mean()
            if dx>.12 or dy>(.21 if nm=='nose' else .12) or nxm<.30: continue
            s=nxm*.6+up*.7 if nm!='nose' else -abs(up-.45)-dy; 
            if best is None or s>best[0]: best=(s,y,r,nxm,up,P[:,0].mean())
        if best: print(k,nm,'y %.2f x %.2f normal out %.2f up %.2f'%(best[1],best[5],best[3],best[4])); L.append(best[2][:3])
        else: print(k,nm,'none')
    P=[(P_[0]-0,P_[1],P_[2]) for P_ in L]; sh=np.concatenate([cg,[0,0,0]])
    fo=(surfpt(*f),f[0],f[1],1); fi=(surfpt(*f),f[0],f[1],-1); wt=(surfpt(*w),w[0],w[1],1); wb=(surfpt(*w),w[0],w[1],-1)
    s,z,l=q['fin']; T_=[patch(j,fo,s,z,l,H*.9,0,'x',nx=7,ny=3),patch(j,fi,s,z,l,H*.9,0,'x',nx=7,ny=3)]; s,z,l=q['tip']; T_+=[patch(j,wt,s,z,l,H*.9,0,'x',nx=7,ny=3),patch(j,wb,s,z,l,H*.9,0,'x',nx=7,ny=3)]
    for x,u,F in T_: x=x.copy(); x[:,:3]-=cg; x[:,:3]+=x[:,3:]*.004; P.append((x,u,F))
    P=[fix(t) for t in P]; P=P+[fix(mir(t)) for t in P]; b64=lambda a:base64.b64encode(a.tobytes()).decode(); X=[];U=[];F=[];n=0
    for x,u,f2 in P: X.append(x);U.append(u);F+=[[i+n for i in t] for t in f2];n+=len(x)
    X=np.concatenate(X);U=np.concatenate(U); J['marks']['lit']=dict(x=b64((X[:,:3]*1000).round().astype('<i2')),n=b64((X[:,3:]*127).round().astype('<i1')),u=b64((U*65535).round().astype('<u2')),i=b64(A(F).astype('<u2'))); json.dump(J,open(p,'w')); print(k,len(X),'points',X[:,:3].min(0).round(2),X[:,:3].max(0).round(2))
for k in D: go(k)
