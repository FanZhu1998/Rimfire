# Scanned ground (all CC0, from Poly Haven and ambientCG) made into what the game's ground shader wants:
#   color sheet: how much lighter or darker, redder or greener than its own average each point is (root scale, .5 = average)
#   data sheet, one under the other in grey: slope across, slope down, height, roughness, how open to the sky
import numpy as np, os, sys
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom
R='scans/'; rng=np.random.default_rng(5)
def rgb(f): return np.asarray(Image.open(R+f).convert('RGB'),float)/255
def one(f,c=0): a=np.asarray(Image.open(R+f).convert('RGBA'),float)/255; return a[...,c]
def lin(a): return np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
def fit(a,n): 
    if a.shape[0]==n and a.shape[1]==n: return a
    im=[Image.fromarray(a[...,k].astype(np.float32) if a.ndim==3 else a.astype(np.float32)).resize((n,n),Image.LANCZOS) for k in range(a.shape[2] if a.ndim==3 else 1)]; o=np.stack([np.asarray(i) for i in im],-1); return o if a.ndim==3 else o[...,0]
def blur(a,s): return gaussian_filter(a,(s,s)+((0,) if a.ndim==3 else ()),mode='wrap')
def stretch(h,lo=1,hi=99): a,b=np.percentile(h,[lo,hi]); return np.clip((h-a)/(b-a),0,1)
def solve(nx,ny): # height from slopes: the surface whose slopes come closest. nx,ny: -dh/dcol, -dh/drow
    n=nx.shape[0]; fx=np.fft.fftfreq(n)*2*np.pi; X,Y=np.meshgrid(fx,fx); A=np.fft.fft2(-nx); B=np.fft.fft2(-ny); d=X*X+Y*Y; d[0,0]=1; H=(-1j*X*A-1j*Y*B)/d; H[0,0]=0; return np.real(np.fft.ifft2(H))
def slopes(h,k): return -(np.roll(h,-1,1)-np.roll(h,1,1))*k,-(np.roll(h,-1,0)-np.roll(h,1,0))*k
def side(nx,ny,h): # which way round is the normal map? it must agree with the height
    gx,gy=slopes(blur(h,1.5),1); return np.sum(gx*blur(nx,1.5))/np.sqrt(np.sum(gx*gx)*np.sum(nx*nx)),np.sum(gy*blur(ny,1.5))/np.sqrt(np.sum(gy*gy)*np.sum(ny*ny))
def open_(h,k=1.): # how open to the sky: low places between high ones are dark
    o=np.ones_like(h)
    for s,w in ((2,.9),(5,1.),(12,1.),(28,.7)): o-=np.clip(blur(h,s)-h,0,1)*w*k
    return np.clip(o,0,1)
def make(name,n,col,nor=None,hei=None,rou=None,ao=None,even=.6,sat=1.,hk=None,steep=1.,rr=(.55,.95),con=1.):
    c=lin(fit(col,n)) if col is not None else np.full((n,n,3),.3); c=np.clip(c,1e-4,1); m=blur(c,n*.17); c=c/(m/m.mean((0,1)))**even; L=c@np.array([.25,.6,.15]); rel=c/c.mean((0,1)); g=(L/L.mean())[...,None]; rel=np.clip(g+(rel-g)*sat,.02,4); rel=rel**con; rel/=rel.mean((0,1))
    h=fit(hei,n) if hei is not None else None; msg=''
    if nor is not None:
        x=fit(nor[...,0]*2-1,n); y=fit(nor[...,1]*2-1,n)
        if h is not None:
            a,b=side(x,y,h); msg=f'agree {a:.2f} {b:.2f}'
            if b<0: y=-y
            if a<0: x=-x
        else: y=-y; h=solve(x,y); h=h-blur(h,n*.12)*.8
    else:
        if h is None: q=np.log(np.clip(L,1e-3,1)); h=blur(q,1.)*.55+(blur(q,3)-blur(q,40))*.9
        h=stretch(h,.5,99.5); x,y=slopes(blur(h,.7),hk or 6.)
    h=stretch(h,.3,99.7); l=np.sqrt(x*x+y*y); f=np.minimum(1,.96/np.maximum(l*steep,1e-6)); x=x*steep*f; y=y*steep*f
    o=fit(ao,n) if ao is not None else open_(h); o=np.clip(o*.65+open_(h)*.35,0,1)
    if rou is not None: r=fit(rou,n)
    else: q=stretch(-L); r=rr[0]+(rr[1]-rr[0])*q
    print(f'{name:9s} {msg} mean slope {np.mean(np.hypot(x,y)):.2f} rough {r.mean():.2f} open {o.mean():.2f} contrast {np.std(L/L.mean()):.2f}')
    A=np.clip(.5*np.sqrt(rel),0,1); return A,[x*.5+.5,y*.5+.5,h,r,o]
def save(name,n,A,P,qa,qd,out):
    os.makedirs(out,exist_ok=True); a=f'{out}/{name}.c.webp'; b=f'{out}/{name}.d.webp'; P=[fit(p,n) for p in P[:3]]+[fit(blur(p,1.),n//2) for p in P[3:]]; P[0]=blur(P[0],.55); P[1]=blur(P[1],.55); D=np.concatenate(P[:3]+[np.concatenate(P[3:],1)],0); g=lambda q:np.clip(q*255,0,255).round().astype(np.uint8)
    Image.fromarray(g(fit(A,n))).save(a,quality=qa,method=6); Image.fromarray(g(D)).convert('RGB').save(b,quality=qd,method=6); return os.path.getsize(a),os.path.getsize(b)
def relief(G,n,k): h=blur(solve(G[...,1]*2-1,G[...,2]*2-1),.8); return h-blur(h,n*k)*.92
def old(i,n,con=1.): # two layers of the drawn set stay: wind-packed snow, and a forest seen from above
    G=np.asarray(Image.open('drawn/ground.webp').convert('RGB'),float)[i*512:(i+1)*512]/255; Q=np.asarray(Image.open('drawn/rough.webp').convert('RGB'),float)[i*512:(i+1)*512,:,0]/255; G=fit(G,n); L=G[...,0]; rel=np.clip(.25+1.5*L if con>1 else 1+(L-L.mean())*con,.05,4); rel=rel/rel.mean(); return np.repeat((.5*np.sqrt(rel))[...,None],3,2),[G[...,1],G[...,2],(stretch(L,.3,99.7) if i==7 else stretch(relief(G,n,.045 if i==4 else .12),.3,99.7)),fit(Q,n),np.clip(.35+.9*L,0,1) if con>1 else open_(L)]
def layers(n):
    y={}
    y['face']=make('face',n,rgb('ph_rock_face_03_diff.jpg'),rgb('ph_rock_face_03_nor.jpg'),rr=(.62,.96),even=.75,steep=1.15,con=1.15)
    y['beds']=make('beds',n,rgb('rock023_alb_ht.png'),rgb('rock023_nrm_rgh.png'),one('rock023_alb_ht.png',3),one('rock023_nrm_rgh.png',3),even=.7,steep=1.1,con=1.2)
    y['crag']=make('crag',n,rgb('acg_rock020_Color.jpg'),rgb('acg_rock020_Normal.jpg'),one('acg_rock020_Displacement.jpg'),one('acg_rock020_Roughness.jpg'),one('acg_rock020_AmbientOcclusion.jpg'),even=.6,steep=1.2,con=1.1)
    y['scree']=make('scree',n,rgb('ht_rocks07_col.png'),rgb('ht_rocks07_nrm.jpg'),one('ht_rocks07_disp.jpg'),one('ht_rocks07_rgh.jpg'),even=.6,sat=.8,steep=1.1,con=1.15)
    y['gravel']=make('gravel',n,rgb('ph_rocky_trail_diff.jpg'),hk=3.6,even=.75,rr=(.6,.97),con=1.1)
    A,P=make('sand',n,rgb('ht_sand_albedo.png'),rgb('ht_sand_normal.png'),one('ht_sand_depth.png'),None,even=.85,rr=(.80,.97),con=.8); B,Q=old(4,n,.8); g=blur(rng.random((n,n)),1.2); L=B[...,:1]/.5; A=np.clip(A*L,0,1); h=Q[2]*.86+P[2]*.14; y['sand']=(A,[np.clip(Q[0]+(P[0]-.5)*.35,0,1),np.clip(Q[1]+(P[1]-.5)*.35,0,1),h,P[3],np.clip(Q[4]*.7+P[4]*.3,0,1)])
    y['snow']=old(6,n,.35); y['canopy']=old(7,n,2.)
    y['meadow']=make('meadow',n,rgb('ph_aerial_grass_rock_diff.jpg'),rgb('ph_aerial_grass_rock_nor.jpg'),even=.65,rr=(.6,.95),steep=1.4,sat=.26)
    y['dry']=make('dry',n,rgb('ph_sparse_grass_diff.jpg'),rgb('ph_sparse_grass_nor.jpg'),even=.95,rr=(.7,.97),sat=.6,steep=.9)
    # shrubs and tufts, drawn ones, stand in the scanned dry grass
    A,P=y['dry']; G=np.asarray(Image.open('drawn/ground.webp').convert('RGB'),float)[5*512:6*512]/255; G=fit(G,n); hh=stretch(relief(G,n,.03),6,99.7); bu=np.clip((hh-.52)/.22,0,1)[...,None]; near=np.clip(blur(bu[...,0],6)*2.2,0,1)[...,None]; tint=np.array([.60,.80,.56]); A=A*(1-.30*near*(1-bu)); A=A*(1-bu)+bu*np.clip(np.sqrt(tint)*.5*(.55+.75*hh[...,None])+(A-.5)*.5,0,1); b=bu[...,0]; A=np.clip(A,0,1); A=A/np.sqrt((A*A*4).mean((0,1))); y['dry']=(np.clip(A,0,1),[P[0]*(1-b)+G[...,1]*b,P[1]*(1-b)+G[...,2]*b,np.clip(P[2]*.34+hh*.66,0,1),P[3],np.clip(P[4]*(1-.55*near[...,0]*(1-b)),0,1)])
    y['slab']=make('slab',n,rgb('ph_rock_boulder_cracked_diff.jpg'),hk=4.4,even=.8,rr=(.55,.92),con=1.1,sat=.9)
    y['leaves']=make('leaves',n,rgb('ht_leaves_albedo.png'),rgb('ht_leaves_normal.png'),one('ht_leaves_depth.png'),one('ht_leaves_roughness.png'),even=.7,sat=1.)
    return y
if __name__=='__main__':
    y=layers(1024); os.system('rm -rf scan/1024 scan/512')
    for n in (1024,512):
        t=0
        for k,(A,P) in y.items(): a,b=save(k,n,A,P,70 if n==1024 else 76,44 if n==1024 else 56,f'scan/{n}'); t+=a+b; print(n,k,a//1024,b//1024)
        print(n,'all',t//1024,'KB')
    S=200; o=Image.new('RGB',(S*6,S*len(y)))
    for i,(k,(A,P)) in enumerate(y.items()):
        for j,p in enumerate([A]+[np.repeat(p[...,None],3,2) for p in P]): o.paste(Image.fromarray((np.clip(p,0,1)*255).astype(np.uint8)).crop((0,0,600,600)).resize((S,S),Image.LANCZOS),(j*S,i*S))
    o.save('sheet.jpg',quality=85)
