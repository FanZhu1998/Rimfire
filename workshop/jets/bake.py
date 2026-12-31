# bake.py: lay the skin out flat (from above, below, the side, and the fins), paint it at true scale, work out the contact shade, thin out copies for the distance, and pack it all
import sys,json,base64,os,math,numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
from scipy import ndimage as nd
from jets import *
import bpy
from mathutils.bvhtree import BVHTree
from mathutils import Vector
KEY=['']; S=2048; OUT='../../jets'; os.makedirs(OUT,exist_ok=True)
FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def noise(n,cells,seed,o=5,g=.55,asp=1):
    r=np.random.default_rng(seed); t=np.zeros((n,n),np.float32); a=1; w=0
    for k in range(o):
        c=cells*2**k; q=r.normal(size=(max(2,int(c*asp))+3,c+3)).astype(np.float32); z=nd.zoom(q,(n/(q.shape[0]-3)*1.0,n/c),order=3)[:n+8,:n+8][4:4+n,4:4+n] if False else np.asarray(Image.fromarray(q).resize((int(n*(c+3)/c),int(n*q.shape[0]/(q.shape[0]-3))),Image.BICUBIC))[:n,:n]; t+=a*z; w+=a*a; a*=g
        if c*2>n: break
    return t/np.sqrt(w)
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
class Skin:
    def __init__(s,j):
        s.j=j; L=j.L; s.k=(S-8)/(L+.25); H=j.meta['span']/2+.12; s.R={}; y=4
        ys=np.concatenate([p['X'][:,1] for p in j.pieces if p['kind']=='skin' and p['proj'] in('body','S')]); lo,hi=ys.min()-.04,ys.max()+.04
        fh=fininfo(KEY[0])[0]['h']+(.92 if KEY[0]=='j16' else .15)+.1; s.k=min(s.k,(S-26)/(2*H+hi-lo+fh))
        for n,h,o in (('T',H,0),('B',H,0),('S',hi-lo,lo)): s.R[n]=(4,y,-.12,o); y+=int(h*s.k)+4
        s.fy=y; s.H=y; s.W=2 # two times finer while painting
        s.fin={}; x=4
        fins=[p for p in j.pieces if isinstance(p['proj'],tuple) and p['proj'][0]=='fin']
        return
    def px(s,r,a,b): x,y,z0,o=s.R[r]; return x+(a-z0)*s.k, y+(b-o)*s.k
class Paint:
    def __init__(p,sk): p.s=sk; p.f=2; n=S*2; p.line=Image.new('L',(n,n),0); p.tape=Image.new('L',(n,n),0); p.dia=Image.new('L',(n,n),0); p.dot=Image.new('L',(n,n),0); p.step=Image.new('L',(n,n),128); p.D={k:ImageDraw.Draw(getattr(p,k)) for k in('line','tape','dia','dot','step')}
    def P(p,r,pts): return [tuple(v*2 for v in p.s.px(r,a,b)) for a,b in pts]
    def L(p,r,pts,w=.014,v=255,close=False): q=p.P(r,pts); p.D['line'].line(q+(q[:1] if close else []),fill=v,width=max(2,int(round(w*p.s.k*2))),joint='curve')
    def fill(p,r,pts,v=255,ch='tape'): p.D[ch].polygon(p.P(r,pts),fill=v)
    def band(p,r,pts,w,v=255,ch='tape'): p.D[ch].line(p.P(r,pts),fill=v,width=max(2,int(round(w*p.s.k*2))),joint='curve')
    def saw(p,r,a,b,n,amp,w=.014,band=0,ends=True):
        a,b=np.array(a,float),np.array(b,float); d=b-a; l=np.hypot(*d); d/=l; o=np.array([-d[1],d[0]]); q=[a]; m=n*2
        for i in range(1,m): q.append(a+d*l*i/m+o*amp*(1 if i&1 else 0))
        q.append(b)
        if band: p.band(r,q,band)
        p.L(r,q,w); return q
    def door(p,r,z0,z1,x0,x1,n=3,amp=.10,w=.014,band=.0,tone=None,m=None):
        # a door with toothed ends; the long sides run straight
        q=[(z0,x0)]; k=n*2
        for i in range(1,k): q.append((z0-(amp if i&1 else 0),x0+(x1-x0)*i/k))
        q+=[(z0,x1),(z1,x1)]
        for i in range(1,k): q.append((z1+(amp if i&1 else 0),x1+(x0-x1)*i/k))
        q.append((z1,x0))
        if tone is not None: p.fill(r,q,tone,'step')
        if band: p.band(r,q+[q[0],q[1]],band)
        p.L(r,q,w,close=True)
    def hexa(p,r,z,x,a,b,w=.013,band=.0): q=[(z-a,x),(z-a*.55,x-b),(z+a*.55,x-b),(z+a,x),(z+a*.55,x+b),(z-a*.55,x+b)]; (p.band(r,q+q[:2],band) if band else None); p.L(r,q,w,close=True)
    def rect(p,r,z,x,a,b,w=.012,rnd=0): q=p.P(r,[(z-a,x-b),(z+a,x+b)]); p.D['line'].rounded_rectangle([min(q[0][0],q[1][0]),min(q[0][1],q[1][1]),max(q[0][0],q[1][0]),max(q[0][1],q[1][1])],radius=rnd*p.s.k*2,outline=255,width=max(2,int(round(w*p.s.k*2))))
    def rivets(p,r,pts,gap=.07,rad=.0075):
        P=np.array(p.P(r,pts)); g=gap*p.s.k*2; R=max(1.1,rad*p.s.k*2)
        for a,b in zip(P[:-1],P[1:]):
            l=np.hypot(*(b-a)); 
            for i in range(int(l/g)+1): c=a+(b-a)*(i*g/max(l,1)); p.D['dot'].ellipse([c[0]-R,c[1]-R,c[0]+R,c[1]+R],fill=255)
    def dots(p,r,pts,rad=.02):
        for a,b in pts: c=p.P(r,[(a,b)])[0]; R=rad*p.s.k*2; p.D['line'].ellipse([c[0]-R,c[1]-R,c[0]+R,c[1]+R],outline=230,width=2)
zz=lambda T,x:np.interp(x,[q[0] for q in T],[q[1] for q in T])
def inset(le,te,d,x0,x1,n=24): return [(zz(le,x)+d*1.35,x) for x in np.linspace(x0,x1,n)],[(zz(te,x)-d*1.1,x) for x in np.linspace(x0,x1,n)]
def paint(k,j,sk,fins):
    p=Paint(sk); L=j.L; stealth=k!='j16'
    def wing(le,te,x0,x1,r='TB',tape=.17,spars=(.18,.42,.66),ribs=5,skip=()):
        a,b=inset(le,te,tape,x0,x1); e0=[(zz(le,x),x) for x in np.linspace(x0,x1,24)]; e1=[(zz(te,x),x) for x in np.linspace(x0,x1,24)]
        for q in r:
            if stealth: p.fill(q,e0+a[::-1]); p.fill(q,e1+b[::-1]); p.fill(q,[(zz(le,x1),x1+.05),(zz(te,x1),x1+.05),(zz(te,x1-tape*.8),x1-tape*.8),(zz(le,x1-tape*.8),x1-tape*.8)])
            p.L(q,a,.012); p.L(q,b,.010)
            for s in spars: l=[(zz(le,x)+(zz(te,x)-zz(le,x))*s,x) for x in (x0,x1-.25)]; p.L(q,l,.009,170); p.rivets(q,[(z+.05,x) for z,x in l],.085,.006); p.rivets(q,[(z-.05,x) for z,x in l],.085,.006)
            for i in range(1,ribs): x=x0+(x1-x0)*i/ribs; p.L(q,[(zz(le,x)+tape*1.5,x),(zz(te,x)-tape*1.3,x)],.007,130); p.rivets(q,[(zz(le,x)+tape*1.6,x+.04),(zz(te,x)-tape*1.4,x+.04)],.10,.0055)
    def frames(zs,lo=.0,hi=1.9,teeth=0,r='TBS',v=210):
        for z in zs:
            for q in r:
                a,b=(lo,hi) if q!='S' else (-1.0,1.7)
                if teeth and q!='S': p.saw(q,(z,a),(z,b),max(2,int((b-a)/.30)),.09,.010)
                else: p.L(q,[(z,a),(z,b)],.010,v); p.rivets(q,[(z+.045,a),(z+.045,b)],.08,.006)
    for f in fins: # tape round the fin edges, a hinge line, a few access lines
        for r in ('V','W'):
            le,te=f['le'],f['te']; h=f['h']; n=20; E0=[(zz(le,s)+f['o'],s) for s in np.linspace(0,h,n)]; E1=[(zz(te,s)+f['o'],s) for s in np.linspace(0,h,n)]; T=.15 if stealth else .10; I0=[(z+T*1.5,s) for z,s in E0]; I1=[(z-T*1.1,s) for z,s in E1]
            if stealth: p.fill(r,E0+I0[::-1]); p.fill(r,E1+I1[::-1]); p.fill(r,[(zz(le,h)+f['o']-.3,h+.05),(zz(te,h)+f['o']+.3,h+.05),(zz(te,h-T)+f['o']+.3,h-T),(zz(le,h-T)+f['o']-.3,h-T)])
            p.L(r,I0,.012); p.L(r,[(z+(zz(te,s)-zz(le,s))*.35,s) for z,s in E0[1:-2]],.009,170)
            for q in (.28,.55,.8): s=h*q; p.L(r,[(zz(le,s)+f['o']+T*1.6,s),(zz(te,s)+f['o']-T*1.3,s)],.008,150); p.rivets(r,[(zz(le,s)+f['o']+T*1.8,s-.035),(zz(te,s)+f['o']-T*1.5,s-.035)],.08,.0055)
            if not stealth: 
                for q in (.12,.42,.68,.92): s=h*q; p.rivets(r,[(zz(le,s)+f['o']+.12,s),(zz(te,s)+f['o']-.1,s)],.06,.006)
    if k=='f22':
        wing([(1.9,8.28),(6.75,12.6)],[(1.9,15.72),(5.88,14.5),(6.75,13.62)],2.0,6.7,tape=.20); wing([(1.92,14.95),(4.38,17.05)],[(1.92,18.12),(2.78,18.93),(4.38,18.4)],1.95,4.3,tape=.17,spars=(.4,),ribs=3)
        frames([2.25],teeth=1,hi=.9,r='TB'); p.band('S',[(2.25,-.6),(2.25,.8)],.05); frames([7.35,9.6,11.7,13.4],hi=2.05,teeth=1)
        for r in 'TB': p.fill(r,[(4.7,.80),(5.7,1.95),(5.9,1.95),(4.9,.80)]); p.fill(r,[(0,0),(.55,.0),(.55,.4),(0,.1)],255,'dia')
        p.fill('S',[(0,-.4),(2.16,-.62),(2.16,.72),(0,.3)],255,'dia'); p.fill('T',[(0,0),(2.16,0),(2.16,.75),(0,.1)],255,'dia'); p.fill('B',[(0,0),(2.16,0),(2.16,.75),(0,.1)],255,'dia')
        p.door('T',6.55,7.25,.33,.78,3,.05,band=.035); p.door('T',8.55,9.35,-.55,.55,5,.07,band=.03); p.door('T',9.75,10.9,.12,.95,4,.07); p.hexa('T',10.75,1.6,.27,.20,band=.05); p.hexa('T',12.6,.62,.32,.2); p.hexa('T',13.9,1.35,.35,.16)
        p.door('T',14.05,14.9,.10,1.10,2,.22,band=.05); p.saw('T',(5.95,.0),(5.95,1.1),4,.06)
        p.door('B',7.1,11.0,.05,.50,2,.12,band=.05,tone=122); p.door('B',7.1,11.0,.52,1.02,2,.12,band=.05,tone=126); p.door('S',6.9,10.3,-.70,-.18,2,.12,band=.05,tone=124); p.door('B',12.0,13.7,1.05,1.75,3,.09,band=.035,tone=125); p.door('B',3.3,5.0,-.25,.25,2,.08,band=.03); p.door('B',11.5,13.2,.1,.8,3,.08); p.hexa('S',5.0,-.30,.32,.16,band=.03); p.hexa('S',11.4,-.38,.45,.15,band=.03); p.hexa('S',3.7,.0,.30,.13); p.hexa('S',12.8,-.35,.35,.12); p.door('S',2.6,3.1,-.35,-.1,1,.05)
        p.L('S',[(2.3,.18),(5.6,.18)],.012); p.band('T',[(5.7,1.86),(8.4,2.06)],.10); p.band('B',[(5.7,1.86),(8.4,2.06)],.10)
    if k=='f35':
        wing([(1.70,7.0),(1.95,7.45),(2.2,7.9),(5.35,10.0)],[(1.70,12.45),(5.35,11.6)],1.8,5.33,tape=.19); wing([(1.0,12.75),(3.67,14.15)],[(1.0,15.67),(3.67,15.0)],1.02,3.62,tape=.16,spars=(.4,),ribs=3)
        frames([1.75],teeth=1,hi=.7,r='TB'); p.band('S',[(1.75,-.7),(1.75,.7)],.06); frames([5.6,7.2,8.9,10.6,12.2],hi=1.8,teeth=1)
        for r,q in (('T',[(0,0),(1.70,0),(1.70,.65),(0,.1)]),('B',[(0,0),(1.70,0),(1.70,.65),(0,.1)]),('S',[(0,-.4),(1.70,-.65),(1.70,.65),(0,.3)])): p.fill(r,q,255,'dia')
        # the F-35's raised seams: broad bands of coating over every joint
        for z in (5.6,7.2,8.9,10.6,12.2):
            for r in 'TBS': p.band(r,[(z,-1),(z,1.85)],.085)
        for x in (.45,1.05,1.62): p.band('T',[(5.2,x),(12.6,x*.92)],.075); p.band('B',[(5.4,x),(12.4,x*.80)],.075)
        p.band('S',[(2.0,.12),(4.4,.18)],.07); p.band('S',[(5.2,-.05),(12.4,-.10)],.07)
        p.door('T',5.9,6.9,-.42,.42,4,.07,band=.05); p.hexa('T',8.0,.75,.35,.2,band=.05); p.hexa('T',9.8,1.35,.42,.22,band=.05); p.hexa('T',11.4,.25,.4,.18,band=.05); p.hexa('S',3.55,-.10,.28,.30,band=.05); p.hexa('S',5.95,-.28,.30,.18,band=.05); p.door('S',6.5,8.0,-.45,.0,2,.12,band=.05); p.door('S',8.3,10.0,-.55,-.05,2,.12,band=.05); p.hexa('S',11.1,-.32,.45,.2,band=.05); p.hexa('S',2.35,-.1,.12,.12)
        p.door('B',6.6,10.6,.12,.62,2,.14,band=.06,tone=122); p.door('B',6.6,10.6,.66,1.20,2,.14,band=.06,tone=125); p.door('B',10.9,12.4,.75,1.25,3,.09,band=.05); p.door('B',2.6,4.4,-.24,.24,2,.08,band=.05); p.hexa('B',11.6,.0,.6,.3,band=.05)
    if k=='j20':
        wing([(1.85,8.9),(2.04,9.35),(2.65,12.3),(6.42,16.85),(6.5,16.95)],[(1.85,19.02),(6.5,18.05)],2.05,6.48,tape=.21); wing([(2.0,6.62),(3.86,8.42),(3.96,8.55)],[(2.0,9.18),(3.80,9.42),(3.96,9.22)],2.06,3.94,tape=.17,spars=(.45,),ribs=3)
        frames([1.95],teeth=1,hi=.85,r='TB'); p.band('S',[(1.95,-.7),(1.95,.8)],.05); frames([8.4,10.4,12.6,14.6,16.6],hi=2.05,teeth=1)
        for r,q in (('T',[(0,0),(1.90,0),(1.90,.80),(0,.1)]),('B',[(0,0),(1.90,0),(1.90,.80),(0,.1)]),('S',[(0,-.4),(1.90,-.7),(1.90,.8),(0,.3)])): p.fill(r,q,255,'dia')
        for r in 'TB': p.fill(r,[(5.72,1.72),(6.55,2.12),(6.75,2.12),(6.02,1.62)]); p.band(r,[(6.6,2.0),(9.2,2.0)],.12); p.band(r,[(17.0,2.05),(21.2,2.05)],.14)
        p.door('T',8.8,9.9,-.5,.5,5,.08,band=.035); p.hexa('T',9.2,1.35,.34,.2,band=.04); p.door('T',10.9,12.2,.15,.95,4,.08); p.hexa('T',12.0,1.55,.3,.2,band=.04); p.hexa('T',13.6,.9,.4,.22); p.hexa('T',15.6,1.3,.38,.2,band=.035); p.door('T',17.2,18.3,.35,1.25,3,.12,band=.04)
        p.door('B',8.9,13.4,.05,.62,2,.15,band=.06,tone=121); p.door('B',8.9,13.4,.65,1.22,2,.15,band=.06,tone=125); p.door('S',8.6,12.1,-.72,-.16,2,.13,band=.055,tone=124); p.door('B',14.2,16.2,.8,1.55,3,.1,band=.04); p.door('B',3.6,5.6,-.26,.26,2,.08,band=.035); p.hexa('B',17.4,.45,.5,.25); p.hexa('S',4.5,-.12,.34,.18,band=.035); p.hexa('S',13.4,-.32,.5,.16,band=.035); p.hexa('S',15.6,-.28,.42,.14); p.hexa('S',3.1,-.05,.22,.12); p.L('S',[(2.1,.15),(5.8,.21)],.012)
    if k=='j35':
        wing([(1.75,8.2),(5.55,11.32),(5.75,11.75)],[(1.75,13.68),(5.25,12.85),(5.75,12.3)],1.95,5.7,tape=.20); wing([(1.5,14.25),(4.1,15.85)],[(1.5,16.97),(1.95,17.3),(3.62,17.05),(4.1,16.6)],1.55,4.05,tape=.17,spars=(.4,),ribs=3)
        frames([1.85],teeth=1,hi=.75,r='TB'); p.band('S',[(1.85,-.7),(1.85,.7)],.05); frames([6.5,8.35,10.2,12.0,13.7],hi=1.95,teeth=1)
        for r,q in (('T',[(0,0),(1.80,0),(1.80,.70),(0,.1)]),('B',[(0,0),(1.80,0),(1.80,.70),(0,.1)]),('S',[(0,-.4),(1.80,-.7),(1.80,.7),(0,.3)])): p.fill(r,q,255,'dia')
        for r in 'TB': p.fill(r,[(4.80,1.56),(5.4,1.02),(5.62,1.10),(5.05,1.70)]); p.band(r,[(5.1,1.60),(8.3,1.84)],.11)
        p.door('T',6.0,6.45,.10,.95,3,.05,band=.04); p.door('T',6.75,7.9,.45,1.15,3,.08,band=.035); p.hexa('T',9.8,1.15,.12,.1); p.hexa('T',8.3,1.35,.3,.18,band=.035); p.door('T',11.3,11.75,.18,.85,3,.06); p.door('T',12.0,12.45,.15,1.15,4,.06,band=.03); p.hexa('T',10.6,.55,.4,.2,band=.035); p.hexa('T',13.2,1.4,.4,.16)
        p.door('B',7.2,11.3,.05,.55,2,.14,band=.06,tone=122); p.door('B',7.2,11.3,.58,1.10,2,.14,band=.06,tone=126); p.door('S',8.6,9.7,-.62,-.16,2,.09,band=.05); p.door('S',9.8,11.0,-.60,-.16,2,.09,band=.05); p.door('B',11.9,13.4,.9,1.5,3,.09,band=.035); p.door('B',2.9,4.7,-.25,.25,2,.08,band=.035); p.hexa('S',3.85,-.15,.28,.32,band=.035); p.hexa('S',2.75,.12,.5,.09); p.hexa('S',6.3,-.3,.4,.16,band=.03); p.L('S',[(2.0,.12),(4.9,.15)],.012)
    if k=='j16':
        wing([(1.90,10.27),(6.95,15.08)],[(1.90,15.72),(6.95,16.95)],2.1,6.93,tape=.10,spars=(.14,.30,.46,.62),ribs=8); wing([(2.12,16.55),(4.72,19.12)],[(2.12,19.82),(4.22,20.05),(4.72,19.45)],2.16,4.68,tape=.09,spars=(.3,.6),ribs=4)
        frames([1.98,2.9,4.1,5.2,6.3,7.4,8.5,9.6,10.8,12.0,13.2,14.4,15.6,16.8,18.0,19.2,20.4],hi=2.08)
        for r,q in (('T',[(0,0),(1.95,0),(1.95,.62),(0,.1)]),('B',[(0,0),(1.95,0),(1.95,.62),(0,.1)]),('S',[(0,-.4),(1.95,-.45),(1.95,.95),(0,.35)])): p.fill(r,q,255,'dia')
        for x in (.32,.62,1.02,1.45,1.85): p.L('T',[(8.4,x*.9),(17.6,x)],.010,190); p.rivets('T',[(8.4,x*.9+.04),(17.6,x+.04)],.07,.006); p.L('B',[(10.4,x),(18.0,x)],.010,190); p.rivets('B',[(10.4,x+.04),(18.0,x+.04)],.07,.006)
        for y in (-.62,-.35,-.05,.25,.52,.8,1.05): p.L('S',[(2.0,y),(18.0,y)],.009,150); p.rivets('S',[(2.0,y+.035),(18.0,y+.035)],.07,.006)
        p.door('T',9.2,11.7,-.42,.42,1,.0,tone=124); p.rect('T',11.6,1.35,.52,.45,.02,.1); p.rect('T',13.4,.95,.5,.22,.014,.06); p.rect('T',15.0,1.3,.45,.3,.014,.06); p.rect('T',12.7,1.6,.28,.16,.012,.05); p.rect('T',17.0,1.25,.5,.26,.014,.08); p.rect('T',18.8,.0,.7,.22,.014,.05)
        for z in (17.3,17.7,18.1,18.5,18.9,19.3): p.rect('T',z,.30,.13,.055,.012,.01) # flare boxes
        p.rect('S',3.6,.35,.32,.16,.014,.05); p.rect('S',4.9,.30,.42,.17,.014,.05); p.rect('S',6.2,.38,.36,.14,.014,.05); p.rect('S',12.4,-.2,.6,.26,.016,.05); p.rect('S',14.2,-.15,.5,.24,.014,.05); p.rect('S',16.0,-.05,.5,.26,.014,.05); p.rect('B',12.8,1.2,1.1,.42,.018,.05); p.rect('B',15.4,1.2,.7,.4,.016,.05); p.rect('B',4.6,0,1.1,.26,.016,.04)
        for i in range(7): p.L('S',[(10.6+i*.10,-.55),(10.6+i*.10,-.25)],.016) # louvres by the intake
        p.dots('T',[(z,x) for z in (11.0,12.5,14.0,15.4) for x in (.45,1.7)],.035)
    return p
def finish(k,p,sk):
    n=S*2; f=lambda im:np.asarray(im,np.float32)/255; line=f(p.line); dot=f(p.dot); tape=f(p.tape.filter(ImageFilter.GaussianBlur(1.2))); dia=f(p.dia.filter(ImageFilter.GaussianBlur(1.5))); step=(f(p.step)-128/255.)*255
    seed=sum(map(ord,k)); a=noise(n,6,seed); b=noise(n,40,seed+1,4); c=noise(n,160,seed+2,3); st=noise(n,5,seed+3,5,.6,asp=22) # long streaks back along the flow
    soft=nd.gaussian_filter(line,5); soot=nd.gaussian_filter(line,14)
    # streaks behind joints: smear the lines tailwards
    e=soft.copy(); tr=np.zeros_like(e); acc=np.zeros(n,np.float32); q=np.float32(.982 if k!='j16' else .986)
    for x in range(n): acc=acc*q+e[:,x]*(1-q)*3.2; tr[:,x]=acc
    tr*=np.clip(.45+.55*b,0,1.6)
    w={'f22':.8,'f35':.7,'j20':.75,'j35':.55,'j16':1.25}[k]
    shade=.5+w*(.022*a+.018*b+.012*c+.030*np.clip(st,-2,2)*.55)-w*.11*tr-.05*soot-.17*line-.10*dot+step*.0016
    tapeTone={'f22':.055,'f35':.075,'j20':.0,'j35':.0,'j16':0}[k]; shade+=tapeTone*tape*(1+.4*b)
    # oil and hydraulic runs under the belly
    x,y,z0,o=sk.R['B']; Y0,Y1=int(y*2),int((y+(j_span(sk)))*2); bl=noise(n,9,seed+9,5,.6,asp=16)[:Y1-Y0]; shade[Y0:Y1]-=w*.055*np.clip(bl-.4,0,2)
    rough={'f22':.42,'f35':.50,'j20':.48,'j35':.44,'j16':.52}[k]+.05*a*.6+.04*b+.10*tr-.06*tape*(k=='f22')+.12*line
    h=-line*1.0-dot*.30+tape*({'f35':.55}.get(k,.22))*(1-line)+.02*c+step*.004; h=nd.gaussian_filter(h,.8)
    gx=(np.roll(h,-1,1)-np.roll(h,1,1)); gy=(np.roll(h,-1,0)-np.roll(h,1,0)); st2=.85; N=np.stack([-gx*st2,-gy*st2,np.ones_like(h)],-1); N/=np.linalg.norm(N,axis=-1,keepdims=True)
    zone=np.clip(tape*.45,0,1); zone=np.where(dia>.5,1.,zone) # 0 paint, .45 edge coating, 1 radome
    # radome gets no tape
    P=np.stack([np.clip(shade,0,1),zone,np.clip(rough,.05,1)],-1); dn=lambda A:np.asarray(Image.fromarray((np.clip(A,0,1)*255+.5).astype(np.uint8)).resize((S,S),Image.LANCZOS))
    P=dn(P); M=dn(np.stack([N[...,0]*.5+.5,N[...,1]*.5+.5,np.clip(.75-.5*line-.3*soft,0,1)],-1)); return P,M
def j_span(sk): return (sk.j.meta['span']/2+.1)*sk.k
def fininfo(k):
    d={'f22':[dict(le=[(0,13.0),(2.98,14.42)],te=[(0,17.0),(2.98,15.65)],h=2.98)],'f35':[dict(le=[(0,11.5),(2.40,13.45)],te=[(0,13.95),(2.40,14.90)],h=2.4)],'j20':[dict(le=[(0,17.05),(2.52,19.25)],te=[(0,19.75),(2.30,20.55),(2.52,20.35)],h=2.52)],'j35':[dict(le=[(0,11.75),(2.42,14.3)],te=[(0,14.62),(2.22,15.62),(2.42,15.45)],h=2.42)],'j16':[dict(le=[(0,14.55),(3.38,17.42)],te=[(0,17.98),(3.16,18.24),(3.38,17.95)],h=3.38)]}[k]
    for f in d: f['o']=0
    return d
FR={'f22':(1.47,.40,28,13.0),'f35':(1.42,.36,20,11.5),'j20':(1.97,.24,27,17.05),'j35':(1.66,.40,25,11.75),'j16':(1.96,.72,0,14.55)}
def bake(k,tex=True):
    KEY[0]=k; j=ALL[k](); sk=Skin(j); fx,fy,fa,fz=FR[k]; ca,sa=math.cos(math.radians(fa)),math.sin(math.radians(fa)); room=S-sk.fy-6; h=fininfo(k)[0]['h']; bot=.92 if k=='j16' else .15; assert (h+bot+.1)*sk.k<room+2,(k,(h+bot+.1)*sk.k,room)
    sk.R['V']=(4,sk.fy+2,fz-.7,-bot); sk.R['W']=(4+S//2,sk.fy+2,fz-.7,-bot)
    G={}; col=[]; o={}
    def add(part,X,N,UV,C,M,F,glass): g=G.setdefault((part,glass),dict(X=[],N=[],U=[],C=[],M=[],F=[],n=0)); g['X'].append(X);g['N'].append(N);g['U'].append(UV);g['C'].append(C);g['M'].append(M);g['F'].append(F+g['n']);g['n']+=len(X)
    u8=lambda c:np.clip(np.asarray(c)*255,0,255)
    for p in j.pieces:
        X,N,F=p['X'],p['N'],p['F']; pj=p['proj']; n=len(X); glass=p['kind']=='glass'
        if p['kind']=='skin':
            ax=np.abs(X[:,0])
            def uv(r): 
                a,b=(X[:,2],ax) if r in 'TB' else (X[:,2],X[:,1]) if r=='S' else (X[:,2],(ax-fx)*sa+(X[:,1]-fy)*ca)
                u,v=sk.px(r,a,b); return np.stack([u/S,1-v/S],1)
            if isinstance(pj,tuple): r={('wing',1):'T',('wing',-1):'B',('fin',1):'V',('fin',-1):'W'}[pj]; sets=[(r,np.ones(len(F),bool))]
            elif pj=='edge': sets=[('T' if p['part'][:3] not in('rud',) else 'V',np.ones(len(F),bool))]
            elif pj=='S': sets=[('S',np.ones(len(F),bool))]
            else:
                fn=np.cross(X[F[:,1]]-X[F[:,0]],X[F[:,2]]-X[F[:,0]]); fn=nrm(fn); t=fn[:,1]; sets=[('T',t>.50),('B',t<-.62),('S',(t<=.50)&(t>=-.62))]
            for r,m in sets:
                if not m.any(): continue
                f=F[m]; q,inv=np.unique(f,return_inverse=True); U=uv(r)[q]; C=np.tile([255,255,255,255],(len(q),1)); M=np.tile([0,0,0,255 if pj!='edge' else 200],(len(q),1)); add(p['part'],X[q],N[q],U,C,M,inv.reshape(-1,3),False)
        else:
            c1=np.array(p['col'],float); c=np.tile(c1,(n,1)); w=np.zeros(n)
            if p['tag'].startswith('petal') or p['tag']=='noz2':
                nz=j.meta['noz'][0]; z0,z1=(nz['z0'],nz['z']) if p['tag']!='noz2' else (15.25,16.7); w=np.clip((X[:,2]-z0)/(z1-z0),0,1); c2=np.array(p['col2'],float); r=np.random.default_rng(int(abs(X[:,0].sum()*1000)+abs(X[:,1].sum()*1000))%99999); c=c+(c2-c)*w[:,None]; c*=1+.18*(r.random()-.5)
                if p['tag']=='noz2': w*=0
            srgb=np.where(c<.0031308,c*12.92,1.055*np.clip(c,0,None)**(1/2.4)-.055); C=np.concatenate([u8(srgb),np.zeros((n,1))],1); M=np.stack([np.full(n,p['rough']*255),np.full(n,p['metal']*255),np.full(n,p['glow']*255),w*254],1); add(p['part'],X,N,np.zeros((n,2)),C,M,F,glass)
    # contact shade
    V=np.concatenate([p['X'] for p in j.pieces if p['kind']!='glass']); Fs=[];q=0
    for p in j.pieces:
        if p['kind']=='glass': continue
        Fs.append(p['F']+q); q+=len(p['X'])
    tree=BVHTree.FromPolygons([Vector(v) for v in V],[tuple(int(i) for i in f) for f in np.concatenate(Fs)]); rg=np.random.default_rng(1); D=nrm(rg.normal(size=(56,3)))
    cache={}
    def ao(X,N):
        o=np.empty(len(X))
        for i,(x,n) in enumerate(zip(X,N)):
            key=tuple(np.round(np.concatenate([x*[1,1,1],n]),2)); v=cache.get(key)
            if v is None:
                d=D*np.sign(D@n)[:,None]; w=d@n; b=Vector(x+n*.02); t=0
                for e,g in zip(d,w):
                    h=tree.ray_cast(b,Vector(e),3.0)
                    t+=g*(1 if h[0] is None else min(1,(h[3]/3.0))**.7)
                v=cache[key]=t/w.sum()
            o[i]=v
        return o
    parts=[];X=[];N=[];U=[];C=[];M=[];I=[];n=0;fi=0; cg=j.cg
    for (part,glass),g in sorted(G.items(),key=lambda a:(a[0][1],a[0][0]!='body',a[0][0])):
        x=np.concatenate(g['X']);nn=np.concatenate(g['N']);f=np.concatenate(g['F']); a=np.ones(len(x)) if glass else ao(x,nn); X.append(x-cg);N.append(np.concatenate([nn,a[:,None]],1));U.append(np.concatenate(g['U']));C.append(np.concatenate(g['C']));M.append(np.concatenate(g['M']));I.append(f+n)
        d=j.parts[part]; parts.append(dict(n=part+('.glass' if glass else ''),a=int(fi),c=int(f.size),p=[round(float(d['pivot'][i]-cg[i]),4) if part!='body' else 0 for i in range(3)],x=[round(v,5) for v in d['axis']])); n+=len(x); fi+=f.size
    X=np.concatenate(X);N=np.concatenate(N);U=np.concatenate(U);C=np.concatenate(C);M=np.concatenate(M);I=np.concatenate(I); print(k,'verts',len(X),'tris',len(I))
    sc=float(np.abs(X).max()*1.0001); b64=lambda a:base64.b64encode(a.tobytes()).decode(); pack=lambda X,N,U,C,M,I:dict(x=b64((X/sc*32767).round().astype('<i2')),n=b64(np.concatenate([(N[:,:3]*127).round(),(N[:,3:]*127).round()],1).astype('<i1')),u=b64((np.clip(U,0,1)*65535).round().astype('<u2')),c=b64(C.round().astype('<u1')),m=b64(M.round().astype('<u1')),i=b64(I.astype('<u2' if len(X)<65536 else '<u4')))
    # copies for the distance: the same skin on fewer points
    lods=[]
    ng=[i for i,p in enumerate(parts) if not p['n'].endswith('.glass')]; last=parts[ng[-1]]; ni=last['a']+last['c']; Fi=I[:ni].reshape(-1,3); gl=I[ni:].reshape(-1,3)
    for ratio in (.34,.10):
        me=bpy.data.meshes.new('m'); used=np.unique(np.concatenate([Fi,gl])); mp=np.zeros(len(X),int); mp[used]=np.arange(len(used)); F2=mp[np.concatenate([Fi,gl])]; me.from_pydata(X[used].tolist(),[],F2.tolist()); ob=bpy.data.objects.new('o',me); bpy.context.collection.objects.link(ob)
        ul=me.uv_layers.new(name='uv'); lv=np.zeros(len(me.loops),int); me.loops.foreach_get('vertex_index',lv); ul.data.foreach_set('uv',U[used][lv].astype(np.float32).ravel())
        for nm,A2 in (('c',C),('m',M)): at=me.attributes.new(nm,'FLOAT_COLOR','POINT'); at.data.foreach_set('color',(A2[used]/255.).astype(np.float32).ravel())
        at=me.attributes.new('ao','FLOAT','POINT'); at.data.foreach_set('value',N[used][:,3].astype(np.float32)); at=me.attributes.new('nn','FLOAT_VECTOR','POINT'); at.data.foreach_set('vector',N[used][:,:3].astype(np.float32).ravel())
        md=ob.modifiers.new('w','WELD'); md.merge_threshold=.0006; md=ob.modifiers.new('d','DECIMATE'); md.ratio=ratio; dg=bpy.context.evaluated_depsgraph_get(); ev=ob.evaluated_get(dg); m2=ev.to_mesh(); m2.calc_loop_triangles(); nl=len(m2.loops); nv=len(m2.vertices)
        co=np.zeros(nv*3,np.float32); m2.vertices.foreach_get('co',co); co=co.reshape(-1,3); lvi=np.zeros(nl,int); m2.loops.foreach_get('vertex_index',lvi); uvv=np.zeros(nl*2,np.float32); m2.uv_layers[0].data.foreach_get('uv',uvv); uvv=uvv.reshape(-1,2)
        g4=lambda nm:(lambda a:(m2.attributes[nm].data.foreach_get('color',a),a.reshape(-1,4)*255)[1])(np.zeros(nv*4,np.float32)); c4,m4=g4('c'),g4('m'); a1=np.zeros(nv,np.float32); m2.attributes['ao'].data.foreach_get('value',a1); n3=np.zeros(nv*3,np.float32); m2.attributes['nn'].data.foreach_get('vector',n3); n3=nrm(n3.reshape(-1,3))
        T=np.zeros(len(m2.loop_triangles)*3,int); m2.loop_triangles.foreach_get('loops',T); T=T.reshape(-1,3); v3=lvi[T]; fn=nrm(np.cross(co[v3[:,1]]-co[v3[:,0]],co[v3[:,2]]-co[v3[:,0]]))
        # a corner keeps the old normal unless the thinned face has turned away from it
        LN=n3[v3]; d=(LN*fn[:,None]).sum(-1); LN=np.where((d<.55)[...,None],nrm(fn[:,None]*.8+LN*.2),LN); LX=co[v3].reshape(-1,3); LN=LN.reshape(-1,3); LU=uvv[T].reshape(-1,2); LC=c4[v3].reshape(-1,4); LC[:,3]=np.where(LC[:,3]>128,255,0); LM=m4[v3].reshape(-1,4); LA=a1[v3].reshape(-1,1)
        key=np.concatenate([np.round(LX,3),np.round(LN,1),np.round(LU,3),LC[:,3:]],1); _,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.reshape(-1); lods.append(pack(LX[ix],np.concatenate([LN[ix],LA[ix]],1),LU[ix],LC[ix],LM[ix],inv)); print('  thinner',len(T),'tris',len(ix),'verts'); ev.to_mesh_clear(); bpy.data.objects.remove(ob)
    m=j.meta; q=lambda P:[[round(float(a-b),3) for a,b in zip(v,cg)] for v in P]
    meta=dict(name=j.name,L=j.L,span=m['span'],eye=q([m['eye']])[0],noz=[dict(x=round(v['x'],3),y=round(v['y']-cg[1],3),z=round(v['z']-cg[2],3),r=v['r'],r0=v['r0'],z0=round(v['z0']-cg[2],3),flat=v.get('flat',0)) for v in m['noz']],tips=q(m['tips']),lex=q(m['lex']),can=q(m.get('can',[])),gun=q([m['gun']])[0],bay=q([m['bay']])[0],rails=q(m['rails']),lamps=q(m['lamps']),sc=sc,cg=[float(x) for x in cg])
    hull=[]; 
    json.dump(dict(meta=meta,parts=parts,mesh=pack(X,N,U,C,M,I),lods=lods),open(f'{OUT}/{k}.json','w')); print('  json',os.path.getsize(f'{OUT}/{k}.json')//1024,'KB')
    if tex:
        p=paint(k,j,sk,fininfo(k)); P,Mx=finish(k,p,sk); 
        for s in (2048,1024): Image.fromarray(P).resize((s,s),Image.LANCZOS).save(f'{OUT}/{k}.p{s//1024}.jpg',quality=84,subsampling=0,optimize=True); Image.fromarray(Mx).resize((s,s),Image.LANCZOS).save(f'{OUT}/{k}.n{s//1024}.jpg',quality=84,subsampling=0,optimize=True)
        print('  paint',[os.path.getsize(f'{OUT}/{k}.{a}.jpg')//1024 for a in('p2','n2','p1','n1')])
if __name__=='__main__':
    for k in sys.argv[1:] or ALL: bake(k)
