# pack.py ids...: the grown clouds, made small. .d: how far from a cloud, slice beside slice. .l: light inside, three pictures side by side. .s: shade on the ground
import numpy as np, sys, os, json, math
from PIL import Image
D='../../cloud'; os.makedirs(D,exist_ok=True); J=f'{D}/cloud.json'; info=json.load(open(J)) if os.path.exists(J) else {}
def tiles(v):  # slices laid out in rows and columns, as square as can be
    m,n=v.shape[0],v.shape[1]; c=math.ceil(math.sqrt(m)); r=-(-m//c); o=np.zeros((r*n,c*n),v.dtype); 
    for i in range(m): o[(i//c)*n:(i//c+1)*n,(i%c)*n:(i%c+1)*n]=v[i]
    for i in range(m,r*c): o[(i//c)*n:(i//c+1)*n,(i%c)*n:(i%c+1)*n]=v[-1]
    return o,c
def fill(v,ok):  # let the light seep out into the empty air, smoothly
    a=np.where(ok,v,v[ok].mean()).astype(np.float32); f=a.copy()
    for k in range(60):
        s=(np.roll(f,1,1)+np.roll(f,-1,1)+np.roll(f,1,2)+np.roll(f,-1,2)+np.concatenate([f[:1],f[:-1]])+np.concatenate([f[1:],f[-1:]]))/6; f=np.where(ok,a,s)
    return f
for w in sys.argv[1:]:
    L,nx,ny,y0,H=[float(x) for x in open(f'out/{w}.txt').read().split()]; nx=int(nx); ny=int(ny); lx,ly=nx//2,ny//2
    v=np.rint(np.fromfile(f'out/{w}.sdf','<f4')*255).astype(np.uint8).reshape(ny,nx,nx); t,c=tiles(v); Image.fromarray(t).save(f'{D}/{w}.d.webp',quality=80,method=6)
    g=lambda n:np.fromfile(f'out/{w}.{n}','<f4').reshape(ly,lx,lx); b=v.reshape(ly,2,lx,2,lx,2).max((1,3,5)); ok=b>112
    A=np.clip(g('ls'),0,1); B=np.sqrt(np.clip(fill(g('lm'),ok)/4,0,1)); C=np.clip(fill(g('lu'),ok),0,1); P=[tiles(np.rint(x*255).astype(np.uint8)) for x in(A,B,C)]; Image.fromarray(np.concatenate([p[0] for p in P],1)).save(f'{D}/{w}.l.webp',quality=82,method=6)
    s=np.fromfile(f'out/{w}.cs','<f4').reshape(512,512); Image.fromarray(np.rint(np.clip(s,0,1)*255).astype(np.uint8)).save(f'{D}/{w}.s.webp',quality=86,method=6)
    info[w]=dict(L=L,n=nx,m=ny,y=y0,h=H,c=c,lc=P[0][1]); print(w,t.shape,'KB',[os.path.getsize(f'{D}/{w}.{e}.webp')//1024 for e in 'dls'])
json.dump(info,open(J,'w'))
