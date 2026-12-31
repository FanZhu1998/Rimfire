# the instruments: everything is made from sines, saws and noise
import numpy as np, scipy.signal as S
from numba import njit
sr=44100; rng=np.random.default_rng(11); PI2=2*np.pi
def T(s): return np.arange(int(s*sr))/sr
def N(s,seed=None): return (np.random.default_rng(seed) if seed is not None else rng).normal(size=int(s*sr))
def bp(x,lo,hi,o=2): return S.sosfilt(S.butter(o,[lo,hi],'band',fs=sr,output='sos'),x)
def lp(x,f,o=2): return S.sosfilt(S.butter(o,f,'low',fs=sr,output='sos'),x)
def hp(x,f,o=2): return S.sosfilt(S.butter(o,f,'high',fs=sr,output='sos'),x)
def nz(x,p=1.): return x/(np.abs(x).max()+1e-9)*p
def sat(x,d=2.): return np.tanh(x*d)/np.tanh(d)
hz=lambda m: 440*2**((m-69)/12)
@njit(cache=True)
def saw(f,sr,ph=0.):
    o=np.empty(len(f))
    for i in range(len(f)):
        d=f[i]/sr; ph+=d
        if ph>=1: ph-=1
        v=2*ph-1
        if ph<d: t=ph/d; v-=t+t-t*t-1
        elif ph>1-d: t=(ph-1)/d; v-=t*t+t+t+1
        o[i]=v
    return o
@njit(cache=True)
def sqr(f,sr,ph=0.,w=.5):
    o=np.empty(len(f))
    for i in range(len(f)):
        d=f[i]/sr; ph+=d
        if ph>=1: ph-=1
        v=1. if ph<w else -1.
        for q,s in ((ph,1.),((ph-w)%1.,-1.)):
            if q<d: t=q/d; v+=s*(t+t-t*t-1)
            elif q>1-d: t=(q-1)/d; v+=s*(t*t+t+t+1)
        o[i]=v
    return o
@njit(cache=True)
def svf(x,fc,q,mode,sr):
    a=b=0.; o=np.empty(len(x))
    for i in range(len(x)):
        g=np.tan(np.pi*min(fc[i],sr*.45)/sr); k=1/q; a1=1/(1+g*(g+k)); v3=x[i]-b; v1=a1*a+g*a1*v3; v2=b+g*a1*a+g*g*a1*v3; a=2*v1-a; b=2*v2-b; o[i]=v2 if mode==0 else v1 if mode==1 else x[i]-k*v1-v2
    return o
def flt(x,fc,q=1.,mode=0): fc=np.full(len(x),float(fc)) if np.isscalar(fc) else fc; return svf(x,fc,q,mode,sr)
def verb(x,secs=2.,bright=5000,seed=5,pre=.012):
    t=T(secs); r=np.random.default_rng(seed); e=np.exp(-t*6.9/secs); o=[]
    for c in range(2): ir=lp(r.normal(size=len(t)),bright)*e; ir[:int(pre*sr)]=0; ir/=np.sqrt((ir**2).sum()); o.append(S.fftconvolve(x if x.ndim==1 else x[c],ir))
    return np.stack(o)
def ks(f,secs,bright=.5,seed=1,pick=.13): # a plucked string
    n=int(sr/f); r=np.random.default_rng(seed); b=lp(r.uniform(-1,1,n*3),2500+bright*6000)[n:2*n]; b-=np.roll(b,int(n*pick)); return _ks(b,int(secs*sr),.4985+.0012*min(1,220/f))
@njit(cache=True)
def _ks(b,N,g):
    n=len(b); b=b.copy(); o=np.empty(N); p=0
    for i in range(N): v=b[p]; q=(p+1)%n; b[p]=g*(v+b[q]); o[i]=v; p=q
    return o
class Mix:
    def __init__(s,secs,tail=5.): s.L=int(round(secs*sr)); s.b=np.zeros((2,s.L+int(tail*sr)))
    def put(s,x,t,g=1.,pan=0.):
        i=int(round(t*sr)); x=np.asarray(x); 
        if x.ndim==1: x=np.stack([x*np.cos((pan+1)*np.pi/4),x*np.sin((pan+1)*np.pi/4)])*1.2
        n=min(x.shape[1],s.b.shape[1]-i); 
        if n>0: s.b[:,i:i+n]+=x[:,:n]*g
    def loop(s): # what rings on after the end belongs to the beginning
        o=s.b[:,:s.L].copy(); r=s.b[:,s.L:]; 
        while r.shape[1]: n=min(s.L,r.shape[1]); o[:,:n]+=r[:,:n]; r=r[:,n:]
        return o
def duck(L,times,depth=.75,rel=.16):
    g=np.ones(L); t=T(rel*2.2); c=1-depth*np.exp(-t/rel*2.2)*(1-np.exp(-t*900))
    for q in times: i=int(q*sr)%L; n=min(len(c),L-i); g[i:i+n]=np.minimum(g[i:i+n],c[:n]); m=len(c)-n; 
    return g
# ---- drums
def kick(d=1.,punch=1.): t=T(.42); f=45+135*np.exp(-t*34)+900*punch*np.exp(-t*260); x=np.sin(PI2*np.cumsum(f)/sr)*np.exp(-t*7.5); x+=hp(N(.42,3),2500)*np.exp(-t*420)*.35*punch; return sat(x*(1-np.exp(-t*3000)),2.6*d)*.95
def snare(v=0): t=T(.5); n=bp(N(.5,20+v),900,9500)*(np.exp(-t*17)*.9+np.exp(-t*60)*.8); b=np.sin(PI2*np.cumsum(172+120*np.exp(-t*60))/sr)*np.exp(-t*21); c=sum(bp(N(.5,31+i),1100,4200)*np.exp(-np.maximum(0,t-i*.011)*85)*(t>=i*.011) for i in range(3)); g=verb(n*np.exp(-t*30),.8,6500)[0][:len(t)]*(t<.19)*np.exp(-t*2.2); return sat(n*.55+b*.75+c*.28+g*1.1,1.9)*.9
def hat(o=False,v=0): s=.32 if o else .09; t=T(s); m=sum(sqr(np.full(len(t),f*(1+.004*v)),sr,.1*i) for i,f in enumerate((823,1193,1711,2237,2791,3373))); return hp(m*.10+N(s,40+v)*.55,7200)*np.exp(-t*(11 if o else 62))*.5
def clank(v=0): t=T(.6); fs=np.array([311,523,787,1181,1753,2609])*(1+.07*v); return sat(sum(np.sin(PI2*f*t+i)*np.exp(-t*(9+i*5)) for i,f in enumerate(fs))*.3+bp(N(.6,60+v),1500,6000)*np.exp(-t*50)*.6,2.)*.6
def boom(s=2.6): t=T(s); return sat(np.sin(PI2*np.cumsum(34+70*np.exp(-t*7))/sr)*np.exp(-t*1.9)+lp(N(s,71),260)*np.exp(-t*4)*1.2,1.8)*.9
def riser(s,lo=300,hi=9000): t=T(s); u=t/s; return flt(N(s,81),lo*(hi/lo)**u,2.6,1)*u**2.2*.8
def fall(s): t=T(s); return flt(N(s,82),9000*np.exp(-t*2.4)+120,1.6,0)*np.exp(-t*1.9)*.8
def fill(x,secs): n=int(secs*sr); return x[:n] if len(x)>=n else np.pad(x,(0,n-len(x)))
def master(x,drive=1.35,low=1.):
    x=np.stack([hp(c,28) for c in x]); pk=np.sqrt(S.fftconvolve((x**2).mean(0),np.ones(4410)/4410,'same').clip(1e-9)); g=1/np.maximum(1,(pk/.20))**.5; x=x*g; x/=np.abs(x).max(); return np.tanh(x*drive*1.5)/np.tanh(drive*1.5)*.93
