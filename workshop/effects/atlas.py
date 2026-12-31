# The picture sheet that every light-giving particle is cut from: brightness only, written in the usual screen curve
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, zoom
rng=np.random.default_rng(11); S=2  # drawn at twice the size
def noise(h,w,fy,fx,seed,oct=5,gain=.55):
    r=np.random.default_rng(seed); o=np.zeros((h,w)); a=1.;t=0.
    for k in range(oct):
        ny,nx=max(2,int(round(fy*2**k)))+3,max(2,int(round(fx*2**k)))+3; g=r.random((ny,nx)); y=np.linspace(0,ny-3,h)+1; x=np.linspace(0,nx-3,w)+1; Y,X=np.meshgrid(y,x,indexing='ij'); o+=a*map_coordinates(g,[Y,X],order=3,mode='nearest'); t+=a; a*=gain
    return o/t
def grid(h,w): y,x=np.mgrid[0:h,0:w]; return (x+.5)/w*2-1,(y+.5)/h  # x -1..1, y 0 top ..1 bottom
def sm(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def norm(a,g=1.): a=np.clip(a,0,None); a=a/a.max(); return a**g
def wisp(h,w,seed,thin):
    x,y=grid(h,w); d=1-y  # d: 0 at the nozzle, 1 far away
    bend=(noise(h,w,3.2,1.,seed+1,3)-.5)*.9*d**.7; n1=noise(h,w,4.5,2.2 if not thin else 4,seed,6,.6); n2=noise(h,w,9,5,seed+7,5,.6)
    X=x+bend; wd=(.34 if not thin else .26)+.42*np.sin(np.clip(d*1.15,0,1)*np.pi)**.8*(.8 if not thin else .6); core=np.exp(-(X/wd)**2*2.4)
    ridg=1-np.abs(n1*2-1); fil=ridg**(3.2 if not thin else 6)*1.5+(n2**2)*.6; env=sm(0,.07,d)*(1-sm(.38,1.,d+(n1-.5)*.55)); edge=sm(1.,.72,np.abs(x))
    a=core*(.30+1.25*fil)*env*edge; a*=(1-.55*sm(.1,.95,d)); return norm(a)
def beam(h,w):
    x,y=grid(h,w); d=1-y; wd=.20+.34*d; return norm(np.exp(-(x/wd)**2*2.2)*sm(0,.05,d)*(1-sm(.25,1,d))*sm(1,.75,np.abs(x)))
def streak(h,w):
    x,y=grid(h,w); d=y  # head on top
    wd=.10+.34*np.exp(-d*9); a=np.exp(-(x/wd)**2*2)*np.exp(-d*3.6)*sm(0,.05,d)*(1-sm(.75,1,d)); return norm(a)
def cell(n):
    y,x=np.mgrid[0:n,0:n]; x=(x+.5)/n*2-1; y=(y+.5)/n*2-1; r=np.hypot(x,y); return x,y,r,np.arctan2(y,x)
def glow(n): x,y,r,a=cell(n); return norm(np.clip(np.exp(-r*r*5.5)-np.exp(-5.5),0,None))
def core(n): x,y,r,a=cell(n); f=1/(1+(r*9)**2)**1.1; f1=1/(1+81)**1.1; return norm(np.clip(f-f1,0,None)*sm(1,.8,r))
def star(n):
    x,y,r,a=cell(n); f=.55/(1+(r*16)**2)
    for k,(t,l,w) in enumerate([(0,1,.010),(np.pi/2,1,.010),(np.pi/4,.55,.008),(-np.pi/4,.55,.008),(.39,.35,.006),(-.39,.35,.006),(1.18,.35,.006),(-1.18,.35,.006)]):
        u=x*np.cos(t)+y*np.sin(t); v=-x*np.sin(t)+y*np.cos(t); f+=np.exp(-(v/(w+.012*np.abs(1-np.clip(np.abs(u)/l,0,1))))**2)*np.clip(1-np.abs(u)/l,0,1)**2.2*(1 if k<2 else .55)
    return norm(f*sm(1,.85,r))
def ring(n):
    x,y,r,a=cell(n); k=noise(n,n,5,5,5,4); q=(r-.80-.012*(k-.5)); f=np.exp(-(q/.022)**2)+.42*np.exp(-np.clip(-q,0,None)/.13)*(q<0)*(.55+.9*k); return norm(f*sm(1,.93,r)*sm(0,.4,r))
def burst(n):
    x,y,r,a=cell(n); rg=np.random.default_rng(3); f=np.zeros((n,n))
    for i in range(74):
        t=rg.random()*2*np.pi; l=.35+.62*rg.random()**.7; w=.012+.03*rg.random(); u=x*np.cos(t)+y*np.sin(t); v=-x*np.sin(t)+y*np.cos(t); m=(u>0)*np.clip(1-u/l,0,1); f+=np.exp(-(v/(w*(.25+m)))**2)*m**1.4*(.3+.7*rg.random())
    f=f*.5+1.7*np.exp(-r*r*22)+.5*np.exp(-r*r*6); return norm(f*sm(1,.86,r))
def diamond(n):
    x,y,r,a=cell(n); q=np.abs(x)*1.15+np.abs(y)*1.15; f=np.exp(-(q/.42)**2.6)*1.0+.5*np.exp(-((q-.62)/.09)**2)*np.exp(-np.abs(y)*1.6)+.22*np.exp(-r*r*4); return norm(f*sm(1,.8,r))
def puff(n,seed):
    x,y,r,a=cell(n); k=noise(n,n,3.5,3.5,seed,6,.58); w1=noise(n,n,3,3,seed+3,3)-.5; w2=noise(n,n,3,3,seed+4,3)-.5; R=np.hypot(x+w1*.7,y+w2*.7); rid=1-np.abs(k*2-1); f=np.clip(1-R*1.15,0,None)**.8*(.25+1.6*rid**3.5); return norm(gaussian_filter(f,.6)*sm(1,.72,r))
def dot(n): x,y,r,a=cell(n); return norm(1/(1+(r*5)**2)**1.5*sm(1,.7,r))
def shard(n):
    x,y,r,a=cell(n); f=((np.abs(x*1.5+y*.25)+np.abs(y*.8))<.62)*1.; return norm(gaussian_filter(f,1.2)*(.6+.4*x))
def ringlet(n): x,y,r,a=cell(n); return norm(np.exp(-((r-.6)/.09)**2)+.2*np.exp(-r*r*5))
def bit(n): x,y,r,a=cell(n); return norm(np.exp(-(x/.16)**2)*np.exp(-(y/.62)**4)*sm(1,.7,np.abs(y)))
A=np.zeros((1024*S,1024*S))
def put(a,x,y,w,h): assert a.shape==(h*S,w*S),(a.shape,h,w); A[y*S:(y+h)*S,x*S:(x+w)*S]=a
for i in range(4): put(wisp(512*S,128*S,20+i*13,False),i*128,0,128,512)
for i in range(2): put(wisp(512*S,128*S,90+i*17,True),512+i*128,0,128,512)
put(streak(512*S,128*S),768,0,128,512); put(beam(512*S,128*S),896,0,128,512)
put(glow(256*S),0,512,256,256); put(core(256*S),256,512,256,256); put(star(256*S),512,512,256,256); put(ring(256*S),768,512,256,256)
put(burst(256*S),0,768,256,256); put(diamond(256*S),256,768,256,256); put(puff(256*S,41),512,768,256,256)
put(dot(128*S),768,768,128,128); put(shard(128*S),896,768,128,128); put(ringlet(128*S),768,896,128,128); put(bit(128*S),896,896,128,128)
A=np.clip(A,0,1); A=(A[0::2,0::2]+A[1::2,0::2]+A[0::2,1::2]+A[1::2,1::2])/4; G=A**(1/2.2)*255
G=np.clip(G+(rng.random(G.shape)-.5)*.9*(G>1),0,255)
im=Image.fromarray(np.repeat(np.round(G).astype(np.uint8)[...,None],3,2)); im.save('tex/glow.png'); im.save('glow.webp',quality=88,method=6); import os; print('glow.webp',os.path.getsize('glow.webp'))
