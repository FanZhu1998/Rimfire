# paint.py: a painter for things that have been machined, moulded, screwed on and worn. it works in millimetres and keeps, for every point, how high it stands, its colour, how rough and how metallic it is,
# and whether it is lit from behind. height becomes a normal map and the shade in the corners
import numpy as np, scipy.ndimage as nd
from PIL import Image, ImageDraw, ImageFont
f4=np.float32; LS='/usr/share/fonts/truetype/liberation/LiberationSans%s.ttf'
def lin(c):
    if isinstance(c,str): c=[int(c[i:i+2],16)/255 for i in (1,3,5)]
    c=np.asarray(c,f4); return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4).astype(f4)
def srgb(c): c=np.clip(c,0,1); return np.where(c<=.0031308,c*12.92,1.055*c**(1/2.4)-.055)
sst=lambda a,b,x: (lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def fractal(h,w,cell,oct,seed,gain=.55):
    r=np.random.default_rng(seed); o=np.zeros((h,w),f4); a=1; s=0
    for k in range(oct): c=max(1.,cell/2**k); g=r.normal(size=(int(h/c)+4,int(w/c)+4)).astype(f4); y=(np.arange(h)+.5)/c+1; x=(np.arange(w)+.5)/c+1; o+=a*nd.map_coordinates(g,np.meshgrid(y,x,indexing='ij'),order=3,mode='mirror'); s+=a*a; a*=gain
    return o/np.sqrt(s)/.62
fonts={}; CJK='/usr/share/fonts/opentype/noto/NotoSansCJK-%s.ttc'
han=lambda t:any(ord(c)>0x2e80 for c in t)
def font(sz,b=1,n=1): k=(round(sz),b,n); fonts[k]=fonts.get(k) or ImageFont.truetype(LS%(('Narrow-' if n else '-')+('Bold' if b else 'Regular')),max(4,round(sz))); return fonts[k]
class Sheet:
    def __init__(s,N): s.N=N; s.H=np.zeros((N,N),f4); s.C=np.full((N,N,3),lin('#26282b'),f4); s.R=np.full((N,N),.7,f4); s.M=np.zeros((N,N),f4); s.G=np.zeros((N,N),f4); s.px=np.full((N,N),1.,f4); s.reg={}; s.names={'alt':'ALT\nx100 M','ias':'KM/H\nx100'}
    # a piece of the sheet. x, y, w, h in thousandths of its side; mm: how wide the piece is in the real world
    def region(s,name,x,y,w,h,mm): k=s.N/1000; r=Region(s,round(x*k),round(y*k),round(w*k),round(h*k),mm); s.reg[name]=r; s.px[r.y:r.y+r.h,r.x:r.x+r.w]=1/r.s; return r
class Region:
    def __init__(s,S,x,y,w,h,mm): s.S=S; s.x=x; s.y=y; s.w=w; s.h=h; s.s=w/mm; s.W=mm; s.T=h/s.s; q=(slice(y,y+h),slice(x,x+w)); s.H=S.H[q]; s.C=S.C[q]; s.R=S.R[q]; s.M=S.M[q]; s.G=S.G[q]
    def uv(s,x,y): return ((s.x+np.asarray(x)*s.s)/s.S.N,(s.y+np.asarray(y)*s.s)/s.S.N)
    def win(s,x,y,rx,ry): m=2/s.s+.4; a=max(0,int((x-rx-m)*s.s)); b=min(s.w,int((x+rx+m)*s.s)+2); c=max(0,int((y-ry-m)*s.s)); d=min(s.h,int((y+ry+m)*s.s)+2); X=(np.arange(a,b)+.5)/s.s-x; Y=(np.arange(c,d)+.5)/s.s-y; return (slice(c,d),slice(a,b)),X[None,:].astype(f4),Y[:,None].astype(f4)
    def fill(s,col,rough=.7,metal=0.): s.C[:]=lin(col); s.R[:]=rough; s.M[:]=metal; return s
    # the shape under everything: d is how far outside, in mm. z: how high it stands, bev: over what width it rises
    def lay(s,q,d,z=0,bev=.5,col=None,rough=None,metal=None,glow=None,k=1.):
        a=np.clip(.5-d*s.s,0,1)*k
        if z: s.H[q]+=z*sst(0,max(bev,.6/s.s),-d+.3/s.s)*k
        if col is not None: s.C[q]+=(lin(col)-s.C[q])*a[...,None]
        if rough is not None: s.R[q]+=(rough-s.R[q])*a
        if metal is not None: s.M[q]+=(metal-s.M[q])*a
        if glow is not None: s.G[q]+=(glow-s.G[q])*a
    def rect(s,x,y,w,h,r=1.,**k): q,X,Y=s.win(x,y,w/2,h/2); r=min(r,w/2,h/2); dx=np.abs(X)-w/2+r; dy=np.abs(Y)-h/2+r; s.lay(q,np.hypot(np.maximum(dx,0),np.maximum(dy,0))+np.minimum(np.maximum(dx,dy),0)-r,**k)
    def disc(s,x,y,d,**k): q,X,Y=s.win(x,y,d/2,d/2); s.lay(q,np.hypot(X,Y)-d/2,**k)
    def line(s,x0,y0,x1,y1,w,**k): cx,cy=(x0+x1)/2,(y0+y1)/2; q,X,Y=s.win(cx,cy,abs(x1-x0)/2+w,abs(y1-y0)/2+w); X=X+cx-x0; Y=Y+cy-y0; vx,vy=x1-x0,y1-y0; t=np.clip((X*vx+Y*vy)/max(vx*vx+vy*vy,1e-6),0,1); s.lay(q,np.hypot(X-t*vx,Y-t*vy)-w/2,**k)
    def ring(s,x,y,d,w,**k): q,X,Y=s.win(x,y,d/2+w,d/2+w); s.lay(q,np.abs(np.hypot(X,Y)-d/2)-w/2,**k)
    def text(s,x,y,t,sz=2.4,col='#d8dcdc',al='c',rough=.6,glow=.8,b=1,n=1,rot=0):
        q=4; z=round(sz*1.38*s.s*q); f=font(z,b,n)
        if han(t): sz*=1.2; z=round(z*1.2); k=('z',z,b); f=fonts[k]=fonts.get(k) or ImageFont.truetype(CJK%('Bold' if b else 'Medium'),max(4,round(z*.98)),index=2)
        L=t.split('\n'); bx=[f.getbbox(l) for l in L]; w=max(b_[2] for b_ in bx)+8; lh=int(sz*1.32*s.s*q); im=Image.new('L',(w,lh*len(L)+lh//2),0); dr=ImageDraw.Draw(im)
        for i,l in enumerate(L): dr.text(((w-bx[i][2])/2 if al=='c' else 4,i*lh),l,font=f,fill=255)
        if rot: im=im.rotate(rot,expand=True)
        W,H=im.size; im=im.resize((max(1,W//q),max(1,H//q)),Image.LANCZOS); a=np.asarray(im,f4)/255; h,w=a.shape; X=int(round(x*s.s-(w/2 if al=='c' else 0))); Y=int(round(y*s.s-h/2+sz*.10*s.s)); x0,y0=max(0,X),max(0,Y); x1,y1=min(s.w,X+w),min(s.h,Y+h)
        if x1<=x0 or y1<=y0: return
        a=a[y0-Y:y1-Y,x0-X:x1-X]; k=(slice(y0,y1),slice(x0,x1)); s.C[k]+=(lin(col)-s.C[k])*a[...,None]; s.R[k]+=(rough-s.R[k])*a; s.M[k]*=1-a; s.G[k]=np.maximum(s.G[k],a*glow); s.H[k]+=a*.03
    # ---- the parts
    def screw(s,x,y,d=4.4,kind='x',a=None):
        a=(x*13.7+y*7.3)%3.1416 if a is None else a; s.disc(x,y,d+1.1,z=-.35,bev=.4,rough=.8); s.disc(x,y,d,z=.45,bev=.5,col='#7d7f80',rough=.38,metal=.9); r=d*.30
        for t in ((a,a+1.5708) if kind=='x' else (a,)): s.line(x-np.cos(t)*r,y-np.sin(t)*r,x+np.cos(t)*r,y+np.sin(t)*r,d*.17,z=-.55,bev=.15,col='#1b1c1d',rough=.8,metal=.4)
    def screws(s,x,y,w,h,m=4.2,d=4.2,mid=False):
        for a in (-1,1):
            for b in (-1,1): s.screw(x+a*(w/2-m),y+b*(h/2-m),d)
        if mid:
            for b in (-1,1): s.screw(x,y+b*(h/2-m),d)
    def plate(s,x,y,w,h,col='#4a4e51',r=2.2,z=1.6,rough=.62,screws=True,gap=1.0,**k): s.rect(x,y,w+gap*2,h+gap*2,r+gap,z=-.9,bev=.5,col='#0b0c0d',rough=.95); s.rect(x,y,w,h,r,z=.9+z,bev=.7,col=col,rough=rough,metal=0,**k); screws and s.screws(x,y,w,h)
    def key(s,x,y,w=9.5,h=8,t='',col='#2b2d30',ink='#dfe3e3',sz=2.3,sub=None,r=1.3): s.rect(x,y,w+1.3,h+1.3,r+.6,z=-1.0,bev=.35,col='#070808',rough=.9); s.rect(x,y,w,h,r,z=2.3,bev=1.0,col=col,rough=.50); s.rect(x,y,w-2.8,h-2.8,r,z=-.30,bev=1.4,rough=.44); t and s.text(x,y-(1.2 if sub else 0),t,sz,ink); sub and s.text(x,y+2.0,sub,1.5,ink)
    def lamp(s,x,y,w,h,t,col='#3a3426',ink='#c9a04a',sz=2.1,on=0): s.rect(x,y,w+1,h+1,.8,z=-.6,bev=.3,col='#060707',rough=.9); s.rect(x,y,w,h,.7,z=.8,bev=.5,col=col,rough=.22); s.text(x,y,t,sz,ink,glow=1.4 if on else .5)
    def knob(s,x,y,d=15,ticks=7,t='',span=2.4): # the top of it; its body stands out as a solid
        for i in range(ticks): a=-np.pi/2+(i/(ticks-1)-.5)*2*span/1.2; s.line(x+np.cos(a)*(d*.62),y+np.sin(a)*(d*.62),x+np.cos(a)*(d*.74),y+np.sin(a)*(d*.74),.45,col='#d8dcdc',glow=.7,rough=.6)
        s.disc(x,y,d+1.4,z=-.6,bev=.4,col='#08090a',rough=.9); s.disc(x,y,d,z=2.2,bev=1.1,col='#1c1e20',rough=.46); s.disc(x,y,d*.66,z=-.35,bev=.8,rough=.40); s.line(x,y-d*.10,x,y-d*.44,.9,col='#eef1f0',glow=.9,rough=.5); t and s.text(x,y+d*.5+4.4,t,2.7)
    def base(s,x,y,up='',dn='',t='',d=8.4): s.disc(x,y,d+.8,z=-.4,bev=.3,col='#0a0b0b'); s.disc(x,y,d,z=1.4,bev=.7,col='#8b8d8e',rough=.34,metal=.95); s.disc(x,y,d*.56,z=-1.2,bev=.5,col='#1a1b1c',rough=.6,metal=.5); up and s.text(x,y-d*.5-2.7,up,2.2); dn and s.text(x,y+d*.5+2.8,dn,2.2); t and s.text(x,y-d*.5-6.0,t,2.6)
    def guard(s,x,y,w=11,h=20,col='#8f1b12',t=''): s.rect(x,y,w+1.5,h+1.5,1.2,z=-.5,bev=.3,col='#090909'); s.rect(x,y,w,h,1.4,z=4.0,bev=1.6,col=col,rough=.42); s.rect(x,y+h*.12,w*.55,h*.42,1.0,z=-1.3,bev=.8,rough=.5); t and s.text(x,y-h/2-3.1,t,2.6)
    def grille(s,x,y,w,h,n=9): s.rect(x,y,w,h,1.2,z=-.8,bev=.4,col='#141516',rough=.8); [s.rect(x,y-h/2+(i+.5)*h/n,w-3,h/n*.46,.5,z=1.0,bev=.5,col='#35383a',rough=.55,metal=.3) for i in range(n)]
    def gauge(s,x,y,d,kind='alt'):
        s.rect(x,y,d+13,d+13,5,z=2.0,bev=.8,col='#1c1e20',rough=.5); s.screws(x,y,d+13,d+13,4.6,4.0); s.disc(x,y,d+3.5,z=1.2,bev=.7,col='#141516',rough=.34); s.disc(x,y,d,z=-3.2,bev=1.4,col='#08090a',rough=.16); w='#e9ecea'
        if kind=='adi': s.disc(x,y,d*.78,col='#23618f',rough=.2); q,X,Y=s.win(x,y,d*.39,d*.39); m=np.maximum(np.hypot(X,Y)-d*.39,-Y); s.lay(q,m,col='#5a3a22',rough=.2); s.line(x-d*.38,y,x+d*.38,y,.6,col=w,glow=.6); [s.line(x-d*.09*(1+i%2),y+j*i*d*.075,x+d*.09*(1+i%2),y+j*i*d*.075,.4,col=w,glow=.5) for i in (1,2,3) for j in (-1,1)]; s.line(x-d*.30,y,x-d*.12,y,1.3,col='#e8a62a',glow=.7); s.line(x+d*.30,y,x+d*.12,y,1.3,col='#e8a62a',glow=.7); s.disc(x,y,1.8,col='#e8a62a',glow=.7)
        else:
            for i in range(50): a=i/50*2*np.pi-np.pi/2; L=.10 if i%5==0 else .055; s.line(x+np.cos(a)*d*.47,y+np.sin(a)*d*.47,x+np.cos(a)*d*(.47-L),y+np.sin(a)*d*(.47-L),.62 if i%5==0 else .32,col=w,glow=.6)
            for i in range(10): a=i/10*2*np.pi-np.pi/2; s.text(x+np.cos(a)*d*.30,y+np.sin(a)*d*.30,str(i if kind=='alt' else i*1),d*.075,w,glow=.6)
            for a,l,t in (((2.1,.40,1.1),(4.4,.26,1.7)) if kind=='alt' else ((3.7,.40,1.2),)): s.line(x-np.cos(a)*d*.08,y-np.sin(a)*d*.08,x+np.cos(a)*d*l,y+np.sin(a)*d*l,t,z=.4,bev=.3,col='#f3f4f0',glow=.6)
            s.disc(x,y,d*.09,z=.7,bev=.4,col='#17181a'); s.text(x,y+d*.14,s.S.names.get(kind,''),d*.05,w,glow=.4)
    # the frame of a screen with its keys. the screen itself is not painted: it is live. b: how wide the frame is
    def bezel(s,x,y,w,h,b=17,keys=(5,5,5,5),col='#1d1f21',names=None,knobs=True):
        W,H=w+2*b,h+2*b; s.rect(x,y,W+2,H+2,5,z=-.8,bev=.5,col='#060707',rough=.95); s.rect(x,y,W,H,4.5,z=3.0,bev=1.2,col=col,rough=.52); s.rect(x,y,w+3.4,h+3.4,1.8,z=-2.6,bev=2.4,col='#0c0d0e',rough=.45); s.rect(x,y,w,h,.8,z=-1.2,bev=.3,col='#020303',rough=.10); s.screws(x,y,W,H,4.8,4.0); K=[]
        for i in range(keys[0]): K.append((x-w/2+(i+.5)*w/keys[0],y-h/2-b*.52,0))
        for i in range(keys[2]): K.append((x-w/2+(i+.5)*w/keys[2],y+h/2+b*.52,0))
        for i in range(keys[3]): K.append((x-w/2-b*.52,y-h/2+(i+.5)*h/keys[3],1))
        for i in range(keys[1]): K.append((x+w/2+b*.52,y-h/2+(i+.5)*h/keys[1],1))
        for a,c,v in K: q=(7.6,9.6) if v else (9.6,7.6); s.key(a,c,q[0],q[1],col='#33363a'); s.line(a-(1.6 if not v else 0),c-(1.6 if v else 0),a+(1.6 if not v else 0),c+(1.6 if v else 0),.55,col='#c9cfce',glow=.8)
        return [(a,c,(7.6,9.6) if v else (9.6,7.6)) for a,c,v in K]
    def wrinkle(s,amp=.012,cell=.55,seed=1): s.H+=amp*fractal(s.h,s.w,max(1.2,cell*s.s),2,seed)
    # cloth and leather: threads or grain
    def cloth(s,p=1.1,amp=.10,seed=3): y=np.arange(s.h)[:,None]/s.s; x=np.arange(s.w)[None,:]/s.s; n=fractal(s.h,s.w,9*s.s,3,seed)*.25; w=np.sin((x+n)*2*np.pi/p)*np.sin((y+n)*2*np.pi/p); s.H+=amp*w; s.C*=(1+.10*w)[...,None]
    def leather(s,cell=1.6,amp=.09,seed=5): n=fractal(s.h,s.w,cell*s.s,3,seed); s.H-=amp*np.exp(-(n/.30)**2); s.C*=(1-.12*np.exp(-(n/.30)**2))[...,None]
    def stitch(s,x0,y0,x1,y1,p=4.2,col='#55585a'): L=np.hypot(x1-x0,y1-y0); ux,uy=(x1-x0)/L,(y1-y0)/L; s.line(x0,y0,x1,y1,2.6,z=-.45,bev=1.2); n=int(L/p); [s.line(x0+ux*(i+.18)*p,y0+uy*(i+.18)*p,x0+ux*(i+.80)*p,y0+uy*(i+.80)*p,.75,z=.42,bev=.35,col=col,rough=.8) for i in range(n)]
# age it, and work out normals and shade. returns colour, normals, and shade, roughness, metal, light from behind
def finish(S,seed=7,wear=1.):
    N=S.N; k=N/2048; H=S.H; px=S.px; mm=lambda v: v*2.0*k # most of the sheet has about two points to a millimetre
    big=fractal(N,N,150*k,4,seed); mid=fractal(N,N,24*k,3,seed+1); fine=fractal(N,N,3*k,2,seed+2); C=S.C.copy(); R=S.R.copy(); M=S.M.copy()
    b1=nd.gaussian_filter(H,mm(.7)); b2=nd.gaussian_filter(H,mm(2.2)); b3=nd.gaussian_filter(H,mm(6.)); edge=np.clip((H-b1)*2.6,0,1); e=edge*(.10+.90*sst(.2,1.7,mid*.55+big*.85+fine*.10))*.62*wear*(1-S.G.clip(0,1)); bare=lin('#8d9092')
    C+=(np.where(M[...,None]>.5,C*1.35,C*.35+bare*.42)-C)*(e*.85)[...,None]; R+=(.34-R)*e*.6; M+=(.55-M)*e*.35*(M<.5)
    # dust in the corners, the grease of fingers on what is touched, scratches
    pit=np.clip((b2-H)*.55,0,1)*sst(-1.2,1.4,big); C+=(C*.75+lin('#6b665c')*.05-C)*pit[...,None]; R+=(.85-R)*pit*.6; C*=(1+.055*big+.035*mid+.02*fine)[...,None]; R=np.clip(R+.045*big+.04*mid+.02*fine,.05,1)
    r=np.random.default_rng(seed); im=Image.new('L',(N,N),0); d=ImageDraw.Draw(im)
    for i in range(int(1100*wear)): x,y=r.uniform(0,N,2); a=r.uniform(0,6.3); l=r.exponential(11)*k; d.line((x,y,x+np.cos(a)*l,y+np.sin(a)*l),fill=int(r.uniform(10,70)))
    sc=nd.gaussian_filter(np.asarray(im,f4)/255,.45)*(1-S.G.clip(0,1)); C+=(bare*.35)*sc[...,None]; R-=.12*sc; H=H-.02*sc
    ao=np.exp(-(np.clip(b1-H,0,9)*.55+np.clip(b2-H,0,9)*.34+np.clip(b3-H,0,9)*.20)); gy,gx=np.gradient(H); gx/=px; gy/=px; n=np.stack([-gx,-gy,np.ones_like(gx)],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True)
    return np.clip(C,0,1),n,np.clip(ao,0,1),np.clip(R,.04,1),np.clip(M,0,1),np.clip(S.G,0,1.5)
