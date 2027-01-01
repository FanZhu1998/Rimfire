# tiles.py world... : cuts clouds out of what the weather model has grown, lights them for the sun of a battlefield, hangs them in its sky, and packs it all for the game
import numpy as np, json, os, sys, math, subprocess, hashlib, scipy.ndimage as nd
from PIL import Image
f4=np.float32; H=os.path.dirname(os.path.abspath(__file__)); OUT=f'{H}/out'; DST=f'{H}/../../cloud'; TMP=f'{OUT}/tmp'; os.makedirs(TMP,exist_ok=True)
LW=40960; CS=640; SIG=.065
# how thick, 0 to 1, from grams of water in a kilo of air
def thick(C,lo=.02,hi=.40): return np.clip((C-lo)/(hi-lo),0,1)
def grown(name): n,t=name.rsplit('_',1); J=json.load(open(f'{OUT}/{n}.json')); return np.load(f'{OUT}/{name}.npy').astype(f4),J
# one cloud, or several, out of a grown box. v: how wide a cell shall be. part: which of the clouds in the box, the biggest first (None: all of them together)
def cut(name,v=None,part=None,hi=.40,crop=None,mask=None,least=60):
    key=hashlib.md5(repr((name,v,part,hi,crop,mask,least,os.path.getmtime(f'{OUT}/{name}.npy'),5)).encode()).hexdigest()[:12]; fn=f'{TMP}/{key}.npz'
    if os.path.exists(fn): z=np.load(fn); return dict(name=f'{name}.{part}',r=z['r'],v=float(z['v']),y=float(z['y']))
    C,J=grown(name); h=J['h']; v=v or h; R=thick(C,hi=hi)
    if mask: # an island out of an endless sheet: where, how wide, how ragged
        x0,z0,rx,rz,sd=mask; ny,nz,nx=R.shape; R=np.roll(R,(nz//2-int(z0/h),nx//2-int(x0/h)),(1,2)); g=np.random.default_rng(sd).normal(size=(nz,nx)); F=np.fft.fft2(g); k=np.fft.fftfreq(nx)*nx; g=np.fft.ifft2(F*np.exp(-.5*(900./h*2*np.pi)**2*((k[:,None]/nz)**2+(k[None,:]/nx)**2)*.35)).real; g/=g.std(); X=(np.arange(nx)+.5-nx/2)*h; e=np.hypot(X[None,:]/rx,X[:,None]/rz)+g*.16; R=np.clip(R-np.clip((e-.72)/.30,0,1)[None]*1.15,0,1)
    if not mask: # the box repeats sideways: turn it until its clouds stand in the middle and none is cut by the edge
        w=R.sum(0); mid=lambda m:int(np.angle((m*np.exp(2j*np.pi*(np.arange(len(m))+.5)/len(m))).sum())/2/np.pi*len(m))%len(m); R=np.roll(R,(R.shape[1]//2-mid(w.sum(1)),R.shape[2]//2-mid(w.sum(0))),(1,2))
    B=nd.binary_dilation(R>.05,iterations=2); L,n=nd.label(B)
    if part is not None and not mask:
        up=list(range(n+1)); 
        def root(i):
            while up[i]!=i: i=up[i]
            return i
        for a,b in ((L[:,0],L[:,-1]),(L[:,:,0],L[:,:,-1])):
            for i,j in set(zip(a[(a>0)&(b>0)].tolist(),b[(a>0)&(b>0)].tolist())): up[root(i)]=root(j)
        L=np.array([root(i) for i in range(n+1)])[L]; size=np.bincount(L.ravel()); size[0]=0; size[np.unique(L[-3:])]=0; k=np.argsort(-size)[part]; R=np.where(L==k,R,0); w=R.sum(0); R=np.roll(R,(R.shape[1]//2-mid(w.sum(1)),R.shape[2]//2-mid(w.sum(0))),(1,2)); part_=part; L=(R>0).astype(int); part=0; n=1
    else: part_=part
    if part is None: size=np.bincount(L.ravel()); bad=np.nonzero(size<least*8)[0]; R[np.isin(L,bad[bad>0])]=0
    elif mask: size=np.bincount(L.ravel()); size[0]=0; o=np.argsort(-size); R[L!=o[part]]=0
    q=np.nonzero(R>.02); lo=[int(a.min()) for a in q]; hi_=[int(a.max())+1 for a in q]; pad=int(np.ceil(4*v/h)); f=v/h
    P=np.pad(R,pad+2)[tuple(slice(lo[a]+2,hi_[a]+2*pad+2) for a in range(3))]; dims=[max(8,2*math.ceil(s/f/2)) for s in P.shape]
    if f>1.02: P=nd.gaussian_filter(P,.36*f)
    g=np.meshgrid(*[(np.arange(d)+.5)*f-.5 for d in dims],indexing='ij'); r=nd.map_coordinates(P,g,order=1,mode='constant').astype(f4); y=(lo[0]-pad+.5)*h+J['y0']-h*.5
    np.savez(fn,r=r,v=v,y=y); return dict(name=f'{name}.{part_}',r=r,v=float(v),y=float(y))
def code(r,v,far=40): d=np.maximum(nd.distance_transform_edt(r<.02).astype(f4)*v-.5*v,0); return np.where(r>=.02,.5+.5*r,np.minimum(.498,.5-.5*np.sqrt(np.minimum(1,d/(far*v)))))
def light(t,el,az,paths,wrap=0):
    r=t['r']; key=hashlib.md5(r.tobytes()+repr((el,az,paths,t['v'],SIG,5)).encode()).hexdigest()[:12]; fn=f'{TMP}/{key}.lit.npy'
    if not os.path.exists(fn): r.astype(f4).tofile(f'{TMP}/a.f32'); ny,nz,nx=r.shape; s=subprocess.run([f'{OUT}/bake.bin',f'{TMP}/a.f32',str(nx),str(ny),str(nz),str(t['v']),str(el),str(az),str(paths),str(wrap),f'{TMP}/b.f32',str(SIG)],capture_output=True,text=True,check=True).stdout.strip(); print('  ',t['name'],r.shape,s,flush=True); q=np.fromfile(f'{TMP}/b.f32','<f4').reshape(3,ny//2,nz//2,nx//2); q[1:]=[nd.gaussian_filter(a,.6) for a in q[1:]]; np.save(fn,q.astype(np.float16))
    return np.load(fn).astype(f4)
# boxes side by side in one big box, as tight as can be. each: (nx, nz, ny)
def pack(S):
    best=None; order=sorted(range(len(S)),key=lambda i:-S[i][0]*S[i][1]*S[i][2]); mx=[max(s[a] for s in S) for a in range(3)]
    for AX in range(128,641,32):
        if AX<mx[0]: continue
        for AZ in range(96,641,32):
            if AZ<mx[1]: continue
            free=[(0,0,0,AX,AZ,4000)]; at={}; top=0
            for i in order:
                x,z,y=S[i]; c=None
                for k,(a,b,e,p,q,r) in enumerate(free):
                    if x<=p and z<=q and y<=r: s=(e+y,min(p-x,q-z)); 
                    else: continue
                    if c is None or s<c[0]: c=(s,k)
                if c is None: break
                a,b,e,p,q,r=free.pop(c[1]); at[i]=(a,b,e); top=max(top,e+y); free+=[(a+x,b,e,p-x,q,r),(a,b+z,e,x,q-z,r),(a,b,e+y,x,z,r-y)]
            if len(at)<len(S): continue
            top+=top&1; n=AX*AZ*top; col=max(1,4096//AX)
            if math.ceil(top/col)*AZ>4096 or top>400: continue
            if best is None or n<best[0]: best=(n,(AX,AZ,top),[at[i] for i in range(len(S))])
    return best[1],best[2]
def sheet(v,cols=None): m,a,b=v.shape; c=cols or max(1,min(4096//b,math.ceil(math.sqrt(m*a/b)))); r=-(-m//c); o=np.zeros((r*a,c*b),v.dtype); [o.__setitem__((slice((i//c)*a,(i//c+1)*a),slice((i%c)*b,(i%c+1)*b)),v[i]) for i in range(m)]; return o,c
# ---- hanging them up. a field of the map can only belong to one cloud
class Hang:
    def __init__(s,tiles,seed): s.T=tiles; s.M=np.zeros((64,64),bool); s.B=[]; s.r=np.random.default_rng(seed)
    def size(s,t,sh,sv): ny,nz,nx=s.T[t]['r'].shape; v=s.T[t]['v']; return nx*v*sh,ny*v*sv,nz*v*sh
    def fields(s,x,z,X,Z,m=0): a=np.arange(math.floor((x-m)/CS),math.ceil((x+X+m)/CS))%64; b=np.arange(math.floor((z-m)/CS),math.ceil((z+Z+m)/CS))%64; return np.ix_(b,a)
    # x, z: where its middle shall be. base: how high its foot is
    def put(s,t,x,z,base,sh=1.,sv=None,lum=1.,gap=0):
        sv=sv or sh; X,Y,Z=s.size(t,sh,sv); x=(x-X/2)%LW; z=(z-Z/2)%LW
        if s.M[s.fields(x,z,X,Z,gap)].any(): return False
        s.M[s.fields(x,z,X,Z)]=True; s.B.append([t,round(x,1),round(z,1),round(base+(s.T[t]['y']-s.T[t].get('foot',70))*sv,1),round(sh,3),round(sv,3),round(lum,3)]); return True
def build(id,el,az,tiles,hang,paths=96,base=None,q=78):
    print(id,len(tiles),'clouds to choose from',flush=True); S=[(t['r'].shape[2],t['r'].shape[1],t['r'].shape[0]) for t in tiles]; A,at=pack(S); print('  box',A,f'{A[0]*A[1]*A[2]/1e6:.1f} million cells, {100*sum(a*b*c for a,b,c in S)/(A[0]*A[1]*A[2]):.0f}% used',flush=True)
    D=np.zeros((A[2],A[1],A[0]),f4); E=np.zeros((3,A[2]//2,A[1]//2,A[0]//2),f4); E[0]=1; E[1]=.6; E[2]=.6; T=[]
    for t,(ox,oz,oy) in zip(tiles,at):
        r=t['r']; ny,nz,nx=r.shape; D[oy:oy+ny,oz:oz+nz,ox:ox+nx]=code(r,t['v']); l=light(t,el,az,paths); w=(slice(oy//2,(oy+ny)//2),slice(oz//2,(oz+nz)//2),slice(ox//2,(ox+nx)//2)); E[0][w]=np.clip(l[0],0,1); E[1][w]=np.sqrt(np.clip(l[1]/4,0,1)); E[2][w]=np.clip(l[2],0,1); T.append([ox,oz,oy,nx,nz,ny,round(t['v'],3),round(40*t['v'],1)])
    g=Hang(tiles,1); hang(g); B=g.B; lo=min(b[3] for b in B); hi=max(b[3]+S[b[0]][2]*tiles[b[0]]['v']*b[5] for b in B); base=base if base is not None else lo+60
    d,c=sheet(np.rint(D*255).astype(np.uint8)); Image.fromarray(d).save(f'{DST}/{id}.d.webp',quality=q,method=6); P=[sheet(np.rint(e*255).astype(np.uint8)) for e in E]; Image.fromarray(np.concatenate([p[0] for p in P],1)).save(f'{DST}/{id}.l.webp',quality=80,method=6)
    s=shade(tiles,B,el,az,base,hi); Image.fromarray(np.rint(np.clip(s,0,1)*255).astype(np.uint8)).save(f'{DST}/{id}.s.webp',quality=84,method=6)
    J=f'{DST}/cloud.json'; info=json.load(open(J)); info[id]=dict(A=list(A),c=c,lc=P[0][1],T=T,B=B,y=round(lo,1),h=round(hi-lo,1),base=round(base,1)); json.dump(info,open(J,'w'),separators=(',',':')); print('  ',len(B),'hung up, from',round(lo),'to',round(hi),'m, sun on the ground',f'{s.mean()*100:.0f}%, picture',d.shape,'KB',[os.path.getsize(f'{DST}/{id}.{e}.webp')//1024 for e in 'dls'],flush=True)
# the sun that is left at the foot of the clouds, over the whole country
def shade(tiles,B,el,az,base,top,n=1024,h=60.):
    dx=LW/n; ny=int(math.ceil((top-base)/h)); W=np.zeros((ny,n,n),f4)
    for b in B:
        t=tiles[b[0]]; r=t['r']; v=t['v']; sh,sv=b[4],b[5]; f=(h/(v*sv),dx/(v*sh),dx/(v*sh)); P=nd.uniform_filter(r,[max(1,int(round(a))) for a in f],mode='constant'); j0=max(0,int(math.floor((b[3]-base)/h))); j1=min(ny,int(math.ceil((b[3]+r.shape[0]*v*sv-base)/h))); i0=int(math.floor(b[1]/dx)); i1=int(math.ceil((b[1]+r.shape[2]*v*sh)/dx)); k0=int(math.floor(b[2]/dx)); k1=int(math.ceil((b[2]+r.shape[1]*v*sh)/dx))
        g=np.meshgrid(((np.arange(j0,j1)+.5)*h+base-b[3])/(v*sv)-.5,((np.arange(k0,k1)+.5)*dx-b[2])/(v*sh)-.5,((np.arange(i0,i1)+.5)*dx-b[1])/(v*sh)-.5,indexing='ij'); q=nd.map_coordinates(P,g,order=1,mode='constant'); ix=np.ix_(np.arange(j0,j1),np.arange(k0,k1)%n,np.arange(i0,i1)%n); W[ix]=np.maximum(W[ix],q)
    e,a=math.radians(el),math.radians(az); sx,sy,sz=math.cos(e)*math.cos(a),math.sin(e),math.cos(e)*math.sin(a); ds=h/sy; m=max(2,int(math.ceil(max(abs(sx),abs(sz))*ds/dx/1.0))); T=np.zeros((n,n),f4)
    for j in range(ny-1,-1,-1):
        T=nd.shift(T,(-sz*ds/dx,-sx*ds/dx),order=1,mode='grid-wrap'); w=np.zeros((n,n),f4); F=W[j]
        if F.any():
            for p in range(m): u=(p+.5)/m; w+=nd.shift(F,(-sz*ds*u/dx,-sx*ds*u/dx),order=1,mode='grid-wrap')
            T=T+w*(ds/m*SIG)
    return np.exp(-T*.8)
WORLDS={}
exec(open(f'{H}/skies.py').read())
if __name__=='__main__':
    for w in sys.argv[1:]: WORLDS[w]()
