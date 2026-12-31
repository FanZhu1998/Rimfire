# 36 of the 64 moments: every one at first, when things happen fast, then every third
import numpy as np, json
from PIL import Image
fr=list(range(0,21))+[23,26,29,32,35,38,41,44,47,50,53,56,58,60,62]; assert len(fr)==36; print(fr)
for k,n in (('air2','air'),('gnd2','gnd')):
    for t in 'ab':
        a=np.asarray(Image.open(f'out/{k}.{t}.ppm')); S=a.shape[0]//8; o=np.zeros((6*S,6*S,3),np.uint8)
        al=np.asarray(Image.open(f'out/{k}.a.ppm'))[...,0]
        for i,f in enumerate(fr):
            y,x=(f//8)*S,(f%8)*S; q=a[y:y+S,x:x+S].astype(np.float32); A=al[y:y+S,x:x+S].astype(np.float32)/255
            # spread colours into the empty parts so that nothing bleeds in at the edges
            from scipy.ndimage import gaussian_filter as G
            ch=(1,2) if t=='a' else (0,1)
            w=np.clip(A*4,0,1)
            for c in ch:
                b=G(q[...,c]*w,9)/(G(w,9)+1e-4); q[...,c]=q[...,c]*w+b*(1-w)
            o[(i//6)*S:(i//6+1)*S,(i%6)*S:(i%6+1)*S]=np.clip(q,0,255)
        Image.fromarray(o).save(f'../../fx/{n}.{t}.webp',quality=82,method=6)
