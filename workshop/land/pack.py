# pack.py [name...]: heights in two layers (every second point finely, the rest as what is left over), and a colour map of masks: r sky seen, g plants, b loose sand / rubble / salt
from wrap import wrap
import numpy as np, zlib, json, os, struct, sys
from PIL import Image
from scipy import ndimage as nd
n=2048; os.makedirs('../../land',exist_ok=True)
ld=lambda p: np.fromfile(p,dtype='<f4').reshape(n,n)
def png16(a,f):
    h,w=a.shape; a=a.astype('>u2'); raw=bytearray(); b=a.view(np.uint8).reshape(h,w*2)
    prev=np.zeros(w*2,np.uint8)
    for y in range(h):
        r=b[y]; left=np.concatenate([[0,0],r[:-2]]).astype(np.int16); up=prev.astype(np.int16); ul=np.concatenate([[0,0],prev[:-2]]).astype(np.int16)
        c=[r]
        sub=(r-left).astype(np.uint8); upf=(r-up).astype(np.uint8); avg=(r-((left+up)>>1)).astype(np.uint8)
        p=left+up-ul; pa=abs(p-left); pb=abs(p-up); pc=abs(p-ul); pr=np.where((pa<=pb)&(pa<=pc),left,np.where(pb<=pc,up,ul)); pae=(r-pr).astype(np.uint8)
        o=[sub,upf,avg,pae]; s=[np.abs(x.astype(np.int8).astype(int)).sum() for x in o]; k=int(np.argmin(s)); raw.append(k+1); raw+=o[k].tobytes(); prev=r
    def ch(t,d): return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d)&0xffffffff)
    z=zlib.compress(bytes(raw),9); open(f,'wb').write(b'\x89PNG\r\n\x1a\n'+ch(b'IHDR',struct.pack('>IIBBBBB',w,h,16,0,0,0,0))+ch(b'IDAT',z)+ch(b'IEND',b'')); return os.path.getsize(f)
def planes(v,f,mode):  # two 8 bit planes after a 2D predictor, deflated: smaller than png
    v=v.astype(np.int32); p=v.copy(); p[1:,1:]=v[1:,1:]-(v[1:,:-1]+v[:-1,1:]-v[:-1,:-1]); p[0,1:]=v[0,1:]-v[0,:-1]; p[1:,0]=v[1:,0]-v[:-1,0]
    z=np.where(p>=0,p*2,-p*2-1).astype(np.uint32); lo=np.minimum(z,255).astype(np.uint8); hi=z[z>=255]; hi=(hi-255).astype('<u2')
    b=struct.pack('<II',v.shape[0],hi.size)+lo.tobytes()+hi.tobytes(); c=zlib.compress(b,9); return c
def up2(a):  # periodic: value at fine points = catmull-rom of the coarse ones
    m=a.shape[0]; w=np.array([-1,9,9,-1])/16.
    def ax(a,axis): 
        mid=sum(w[k]*np.roll(a,1-k,axis) for k in range(4)); o=np.empty([s*(2 if i==axis else 1) for i,s in enumerate(a.shape)]); sl=[slice(None)]*2; sl[axis]=slice(0,None,2); o[tuple(sl)]=a; sl[axis]=slice(1,None,2); o[tuple(sl)]=mid; return o
    return ax(ax(a,0),1)
def fbm(cells,o,seed):
    r=np.random.default_rng(seed); t=np.zeros((n,n)); a=1; w=0
    for k in range(o):
        c=cells*2**k; g=r.normal(size=(c,c)); z=nd.zoom(np.pad(g,2,mode='wrap'),n/c,order=3,mode='grid-wrap') if c<n else None; e=int(round(2*n/c)); t+=a*z[e:e+n,e:e+n]; w+=a; a*=.55
    return t/t.std()
ss=lambda a,b,x: (lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
J='../../land/land.json'; info=json.load(open(J)) if os.path.exists(J) else {}
def ledge(h,k,it):  # take the stair steps of the grid out of cliff edges: even them along the edge, never across it
    g=nd.gaussian_filter(h,SIG,mode='wrap'); gx=(np.roll(g,-1,1)-np.roll(g,1,1))/40; gz=(np.roll(g,-1,0)-np.roll(g,1,0))/40; m=nd.gaussian_filter(nd.maximum_filter(ss(.45,1.1,np.hypot(gx,gz)),5,mode='wrap'),1.,mode='wrap')*SOFT; h=h*(1-m)+g*m
    Z,X=np.mgrid[0:n,0:n].astype(np.float64)
    for _ in range(it):
        g=nd.gaussian_filter(h,1.3,mode='wrap'); gx=(np.roll(g,-1,1)-np.roll(g,1,1))/40; gz=(np.roll(g,-1,0)-np.roll(g,1,0))/40; sl=np.hypot(gx,gz)+1e-6; tx,tz=-gz/sl,gx/sl; a=h*.28
        for s,w in ((1.,.22),(2.,.14)):
            for q in (1,-1): a+=w*nd.map_coordinates(h,[Z+q*s*tz,X+q*s*tx],order=1,mode='grid-wrap')
        m=ss(.55,1.3,sl)*k; h=h*(1-m)+a*m
    return h
SOFT=.0; SIG=1.
LEDGE=dict(canyon=(.7,2),rockies=(.35,3),redrock=(.45,1),slick=(1.,4))
def go(name,lo,veg,dep,q0=.25,q1=1.0):
    if sys.argv[1:] and name not in sys.argv[1:]: return
    h=ld(f'out/{name}.f32').astype(np.float64); globals().__setitem__('SIG',dict(canyon=1.05,rockies=.9,redrock=1.05,slick=2.0)[name]); globals().__setitem__('SOFT',dict(canyon=.6,rockies=.25,redrock=.6,slick=1.)[name]); h=ledge(h,*LEDGE[name]); sky=ld(f'out/{name}.sky'); 
    c=np.round((h[::2,::2]-lo)/q0); base=c*q0+lo; pr=up2(base); r=np.round((h-pr)/q1); r[::2,::2]=0; rec=pr+r*q1; err=np.abs(rec-h).max()
    A=planes(c,'',0); R=planes(r,'',1); wrap(zlib.decompress(A),f'../../land/{name}.a.png'); wrap(zlib.decompress(R),f'../../land/{name}.b.png')
    gx=(np.roll(h,-1,1)-np.roll(h,1,1))/40; gz=(np.roll(h,-1,0)-np.roll(h,1,0))/40; sl=np.hypot(gx,gz)
    f=ld(f'out/{name}.flow'); d=ld(f'out/{name}.dep'); rg=ld(f'out/{name}.ridge')
    V=np.clip(veg(h,sl,f,rg),0,1); D=np.clip(dep(h,sl,f,d,rg),0,1)
    im=np.stack([np.clip(sky,0,1),V,D],-1); Image.fromarray((im*255+.5).astype(np.uint8)).save(f'../../land/{name}.webp',quality=84,method=6)
    info[name]=dict(n=n,lo=lo,q0=q0,q1=q1,min=float(h.min()),max=float(h.max())); print(name,'a',len(A)//1024,'b',len(R)//1024,'mask',os.path.getsize(f'../../land/{name}.webp')//1024,'KB err %.2f'%err, 'veg %.2f'%V.mean())
    Image.fromarray((im*255).astype(np.uint8)).resize((700,700)).save(f'out/{name}.mask.jpg')
N1=fbm(10,5,1); N2=fbm(40,4,2); N3=fbm(160,3,3)
go('canyon',700,lambda h,s,f,r: ss(2236,2262,h)*ss(.75,.35,s)*ss(-1.3,.2,N1*.7+N2*.5)+ss(1118,1128,h)*ss(1290,1215,h)*ss(.6,.25,s)*.30*ss(-1,.6,N2)+ss(1.0,.5,s)*ss(9,13,f)*.45*(h<1500)+.10*ss(.9,.4,s)*ss(-.3,1,N2),
   lambda h,s,f,d,r: ss(1,14,d)*.8+ss(760,728,h)*.9+ss(.55,.3,s)*ss(1560,1600,h)*ss(2250,2235,h)*.35)
go('rockies',2650,lambda h,s,f,r: ss(3590,3430,h+60*N2+25*N3)*ss(1.95,1.30,s)*ss(2682,2702,h)*np.clip(ss(-2.0,-.7,N2*.6+N1*.5)-ss(.35,.8,-r)*.5*ss(2950,3400,h)-ss(.25,.08,s)*ss(2790,2720,h)*.75*ss(-.6,.6,N2),0,1),
   lambda h,s,f,d,r: ss(1,16,d)*.8+ss(.5,.2,s)*ss(3650,3500,h)*.25+ss(2700,2680,h)*.5)
go('redrock',1450,lambda h,s,f,r: ss(2236,2262,h)*ss(.8,.4,s)*ss(-1.4,.1,N1*.6+N2*.6)+ss(.75,.35,s)*ss(1475,1500,h)*(h<1720)*(.16+.30*ss(-.2,1.2,N2)+.32*ss(0,1.4,N1))+ss(1720,1760,h)*(h<2236)*ss(.7,.4,s)*.6*ss(-1,.5,N2),
   lambda h,s,f,d,r: ss(1,14,d)*.8+ss(.12,.04,s)*(h<1560)*(.5+.5*ss(-.6,.8,N1)))
go('slick',1040,lambda h,s,f,r: ss(.4,.15,s)*ss(1200,1300,h)*(1-ss(.1,.5,ld('out/slick.dep')))*(.10+.38*ss(.2,1.6,N2)+.2*ss(.5,1.6,N1)),
   lambda h,s,f,d,r: np.maximum(d, ss(.3,.05,s)*ss(1380,1420,h)*(h<1470)*.35*ss(0,1.2,N1)))
json.dump(info,open(J,'w'))
