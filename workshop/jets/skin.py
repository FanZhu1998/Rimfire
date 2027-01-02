# skin.py: the coat on the jets. Panels that differ a little from one to the next, joints with dirt in them, fasteners, worn edges, bare metal round the engines, stencils, and oil that has run back in the wind.
# Two pictures to each jet. p: how light (.5 as painted), which coat (0 paint, .45 edge, 1 radome), how rough. n: which way the surface leans (two channels), and where bare metal shows
import sys,os,math,numpy as np
from PIL import Image,ImageDraw,ImageFilter
from scipy import ndimage as nd
import bake as bk
from bake import *
WING={'f22':([(1.9,8.28),(6.75,12.6)],[(1.9,15.72),(5.88,14.5),(6.75,13.62)]),'f35':([(1.70,7.0),(2.2,7.9),(5.35,10.0)],[(1.70,12.45),(5.35,11.6)]),'j20':([(2.04,9.35),(2.65,12.3),(6.42,16.85)],[(1.85,19.02),(6.5,18.05)]),'j35':([(1.75,8.2),(5.55,11.32)],[(1.75,13.68),(5.25,12.85),(5.75,12.3)]),'j16':([(1.90,10.27),(6.95,15.08)],[(1.90,15.72),(6.95,16.95)])}
class Coat(bk.Paint):
    def __init__(p,sk):
        super().__init__(sk); n=S*2; p.rg=np.random.default_rng(sum(map(ord,KEY[0]))*7); p.box=[]
        for k,v in (('ink',0),('bare',0),('hot',0),('lead',0),('mesh',0),('patch',128)): setattr(p,k,Image.new('L',(n,n),v)); p.D[k]=ImageDraw.Draw(getattr(p,k))
    # what the older painter draws tells this one where the doors and the leading edges are
    def door(p,r,z0,z1,x0,x1,*a,**k): super().door(r,z0,z1,x0,x1,*a,**k); p.box.append((r,z0,z1,x0,x1))
    def hexa(p,r,z,x,a,b,*c,**k): super().hexa(r,z,x,a,b,*c,**k); p.box.append((r,z-a,z+a,x-b,x+b))
    def rect(p,r,z,x,a,b,*c,**k): super().rect(r,z,x,a,b,*c,**k); p.box.append((r,z-a,z+a,x-b,x+b))
    def fill(p,r,pts,v=255,ch='tape'):
        super().fill(r,pts,v,ch)
        if ch=='tape' and len(pts) in(40,48): p.band(r,pts[:len(pts)//2],.05,255,'lead')
    def L(p,r,pts,w=.014,v=255,close=False):
        super().L(r,pts,w,v,close)
        if KEY[0]=='j16' and w==.012 and len(pts) in(20,24): p.band(r,[(z-.142,x) for z,x in pts],.07,255,'lead')
    def q(p,r,a,b): return p.P(r,[(a,b)])[0]
    # two or three lines of lettering too small to read
    def memo(p,r,z,x,rows=2,w=.30,h=.024):
        for i in range(rows):
            a=z; e=z+w*(1 if i==0 else p.rg.uniform(.45,.95)); y=x+i*h*1.9
            while a<e: l=p.rg.uniform(.035,.11); p.D['ink'].rectangle([*p.q(r,a,y),*p.q(r,min(a+l,e),y+h)],fill=255); a+=l+.022
    def tri(p,r,z,x,s): c=[p.q(r,z-s,x-s*.6),p.q(r,z+s,x-s*.6),p.q(r,z,x+s*1.05)]; p.D['ink'].line(c+c[:2],fill=255,width=max(3,int(.016*p.s.k*2)),joint='curve'); p.memo(r,z-s*.28,x-.02,1,s*.56)
    def ring(p,r,z,x,s): a,b=p.q(r,z-s,x-s),p.q(r,z+s,x+s); w=max(3,int(.012*p.s.k*2)); p.D['ink'].ellipse([*a,*b],outline=255,width=w); p.D['ink'].line([p.q(r,z-s*.55,x),p.q(r,z+s*.55,x)],fill=255,width=w); p.D['ink'].line([p.q(r,z,x-s*.55),p.q(r,z,x+s*.55)],fill=255,width=w)
    def dash(p,r,a,b,on=.20,off=.10,w=.016):
        a,b=np.array(a,float),np.array(b,float); l=np.hypot(*(b-a)); d=(b-a)/l; t=0
        while t<l: p.band(r,[tuple(a+d*t),tuple(a+d*min(l,t+on))],w,255,'ink'); t+=on+off
    def grid(p,r,z0,z1,x0,x1): p.fill(r,[(z0,x0),(z1,x0),(z1,x1),(z0,x1)],255,'mesh')
def more(k,p,sk,fins):
    j=sk.j; rg=p.rg; L=j.L; st=k!='j16'; u=rg.uniform; nz=j.meta['noz'][0]; ze=nz['z0']
    # the big areas are made of smaller panels: seams that run along the body, offset from bay to bay
    Z={'f22':[2.25,3.4,4.6,5.9,7.35,8.5,9.6,10.7,11.7,12.6,13.4,14.5,15.3],'f35':[1.75,2.7,3.7,4.7,5.6,6.4,7.2,8.05,8.9,9.75,10.6,11.4,12.2,13.2],'j20':[1.95,3.1,4.3,5.5,6.9,8.4,9.4,10.4,11.5,12.6,13.6,14.6,15.6,16.6,17.8,19.1],'j35':[1.85,2.8,3.8,4.9,5.7,6.5,7.4,8.35,9.3,10.2,11.1,12.0,12.9,13.7,14.7],'j16':[2.0,2.9,4.1,5.2,6.3,7.4,8.5,9.6,10.8,12.0,13.2,14.4,15.6,16.3]}[k]
    for r in 'TBS':
        for a,b in zip(Z[:-1],Z[1:]):
            lo,hi=(.12,1.85) if r!='S' else (-.62,.62); c=[]
            for _ in range(3 if r!='S' else 2):
                x=u(lo,hi)
                if all(abs(x-y)>.30 for y in c): c.append(x); p.L(r,[(a,x),(b,x)],.010,190 if st else 215); p.rivets(r,[(a+.05,x+.04),(b-.05,x+.04)],.055,.0075)
            if r!='S' or not st: p.L(r,[(a,lo-.1),(a,hi)],.010,170); p.rivets(r,[(a+.045,lo),(a+.045,hi)],.055,.0075)
    le,te=WING[k]; x0,x1=le[0][0],le[-1][0]
    for r in 'TB':
        for i in range(13 if st else 18): # covers over pipes, pumps and hinges
            x=u(x0+.25,x1-.5); q=rg.choice([.24,.34,.50,.60,.74,.84])+u(-.03,.03); z=zz(le,x)+(zz(te,x)-zz(le,x))*q; a,b=u(.10,.26),u(.05,.11)
            if st: p.hexa(r,z,x,a,b,.010,.022 if i%3==0 else 0)
            else: p.rect(r,z,x,a,b,.012,.03)
        for q in (.10,.90): # the hinge line of the flaps, and the joint behind the leading edge
            l=[(zz(le,x)+(zz(te,x)-zz(le,x))*q,x) for x in np.linspace(x0+.1,x1-.2,12)]; p.L(r,l,.011,200); p.rivets(r,[(z+.04,x) for z,x in l],.05,.0075)
    for f in fins:
        for r in 'VW':
            for i in range(5): s=u(.25,f['h']-.35); a=zz(f['le'],s); b=zz(f['te'],s); z=a+(b-a)*u(.25,.75); (p.hexa(r,z,s,u(.10,.2),u(.05,.09),.010) if st else p.rect(r,z,s,u(.10,.22),u(.05,.10),.011,.02))
            l=[(zz(f['le'],s)+(zz(f['te'],s)-zz(f['le'],s))*.66,s) for s in np.linspace(.1,f['h']-.2,10)]; p.L(r,l,.012,220); p.rivets(r,[(z-.04,s) for z,s in l],.05,.0075)
    for i in range(34): # touched up: pieces of coat that were laid on later, each a little off in tone
        r='TTTBBSVW'[rg.integers(8)]
        if r in 'VW': f=fins[0]; x=u(.2,f['h']-.5); z=zz(f['le'],x)+u(.3,1.2)
        elif r=='S': z,x=u(2.4,L*.85),u(-.55,.5)
        elif u(0,1)<.5: x=u(x0,x1-.6); z=zz(le,x)+(zz(te,x)-zz(le,x))*u(.15,.75)
        else: z,x=u(2.4,L*.8),u(.1,1.7)
        a,b=u(.12,.55),u(.08,.32); t=int(128+rg.choice([-1,1])*u(18,62)); m=3 if st else 1; c=[(z,x)]+[(z-(.05 if i&1 else 0),x+b*i/(2*m)) for i in range(1,2*m)]+[(z,x+b),(z+a,x+b)]+[(z+a+(.05 if i&1 else 0),x+b-b*i/(2*m)) for i in range(1,2*m)]+[(z+a,x)]; p.D['patch'].polygon(p.P(r,c),fill=t)
    for r,a,b,c,d in list(p.box): # fasteners just inside every cover, lettering beside most
        e=.030; w=(.05,.0085) if d-c>.12 else (.06,.007); p.rivets(r,[(a+e,c+e),(b-e,c+e)],*w); p.rivets(r,[(a+e,d-e),(b-e,d-e)],*w); p.rivets(r,[(a+e,c+e),(a+e,d-e)],*w); p.rivets(r,[(b-e,c+e),(b-e,d-e)],*w)
        if u(0,1)<.62 and r in 'TBS': p.memo(r,(a if u(0,1)<.5 else max(a,b-.34)),d+.03 if u(0,1)<.6 else c-.10,int(rg.integers(1,4)),min(b-a,u(.18,.42)))
    ey=j.meta['eye'][2] if len(j.meta['eye'])==3 else 4; ez={'f22':4.0,'f35':3.25,'j20':4.85,'j35':3.55,'j16':4.65}[k]
    p.tri('S',ez+.1,.40,.11); p.memo('S',ez+.35,.36,3,.36); p.memo('S',ez-.95,.30,2,.30); p.tri('S',ez+1.9,-.02,.13); p.memo('S',ez+2.2,-.04,3,.42); p.ring('S',ez+2.9,.34,.075); p.memo('S',ez+3.1,.32,2,.25)
    for z,x in ((ez+2.4,.5),(L*.52,1.2),(L*.66,.6)): p.ring('B',z,x,.085); p.memo('B',z+.14,x-.02,2,.26)
    p.ring('T',L*.42,.20,.07); p.memo('T',L*.42+.12,.18,2,.24)
    # where a boot may step and where it may not
    a,b=ez+2.3,L*.70; p.dash('T',(a,.62),(b,.62)); p.dash('T',(a,1.62),(b,1.62)); p.dash('T',(b,.62),(b,1.62)); [p.memo('T',z,1.50,1,.34,.030) for z in np.arange(a+.4,b,1.25)]; [p.memo('T',z,.67,1,.34,.030) for z in np.arange(a+.9,b,1.25)]
    for r in 'T': l=[(zz(te,x)-(zz(te,x)-zz(le,x))*.13,x) for x in (x0+.2,x1-.5)]; p.dash(r,l[0],l[1]); [p.memo(r,zz(te,x)-(zz(te,x)-zz(le,x))*.13-.10,x,1,.30,.028) for x in np.arange(x0+.5,x1-.6,.9)]
    # bare metal and baked coats where it gets hot
    nx,r0=nz['x'],nz['r0']
    if k=='j16':
        for r,c in (('T',(.52,1.93)),('B',(.44,1.96)),('S',(-.80,.62))):
            p.fill(r,[(16.3,c[0]),(18.3,c[0]),(18.3,c[1]),(16.3,c[1])],255,'bare')
            for z in (16.3,16.75,17.2,17.62,18.0): p.L(r,[(z,c[0]),(z,c[1])],.013,235); p.rivets(r,[(z+.04,c[0]),(z+.04,c[1])],.05,.009); p.rivets(r,[(z-.04,c[0]),(z-.04,c[1])],.05,.009)
            for x in np.linspace(c[0],c[1],5): p.L(r,[(16.3,x),(18.1,x)],.012,215); p.rivets(r,[(16.35,x+.04),(18.05,x+.04)],.05,.008)
        for r in 'VW': p.fill(r,[(14.4,0),(18.2,0),(18.2,.16),(14.4,.16)],255,'bare')
    else:
        d={'f22':.85,'f35':.62,'j20':.85,'j35':.72}[k]
        for r,c in (('T',(0 if nx<.1 else max(0,nx-r0*1.35),nx+r0*1.45)),('B',(0,nx+r0*1.45)),('S',(-.8,.75))): p.fill(r,[(ze-d,c[0]),(ze+.4,c[0]),(ze+.4,c[1]),(ze-d,c[1])],255,'hot'); p.fill(r,[(ze-.13,c[0]),(ze+.4,c[0]),(ze+.4,c[1]),(ze-.13,c[1])],255,'bare'); [p.L(r,[(ze-q,c[0]),(ze-q,c[1])],.012,225) for q in (.13,d*.55,d)]; p.rivets(r,[(ze-.17,c[0]),(ze-.17,c[1])],.05,.009)
        if k=='f22': p.fill('T',[(14.3,1.15),(16.6,1.15),(16.6,1.9),(14.3,1.9)],255,'hot'); p.grid('T',6.58,7.22,.36,.75); p.grid('T',8.62,9.28,.10,.50)
        if k=='j20': p.grid('T',10.95,12.15,.20,.52)
        if k=='j35': p.grid('T',6.8,7.85,.50,.80)
def smear(e,q,g=1): # carried tailwards by the wind, fading as it goes
    o=np.empty_like(e); a=np.zeros(len(e),np.float32); q=np.float32(q)
    for x in range(e.shape[1]): a=a*q+e[:,x]; o[:,x]=a
    return o*g
def coat(k,p,sk):
    n=S*2; f=lambda im,b=0:np.asarray(im.filter(ImageFilter.GaussianBlur(b)) if b else im,np.float32)/255; line,dot,ink=f(p.line),f(p.dot),f(p.ink); tape,dia=f(p.tape,1.2),f(p.dia,1.5); step=(f(p.step)-128/255.)*255; bare,hot,lead,mesh=f(p.bare,1.2),f(p.hot,16),f(p.lead,2.5),f(p.mesh); patch=(f(p.patch)-128/255.)*2; st=k!='j16'
    seed=sum(map(ord,k)); a=noise(n,6,seed); b=noise(n,40,seed+1,4); c=noise(n,160,seed+2,3); g=noise(n,620,seed+4,2); run=noise(n,5,seed+3,5,.6,asp=22); brush=noise(n,14,seed+6,5,.7,asp=40); rg=np.random.default_rng(seed+5)
    # every panel has its own tone, shine and lean: no two were painted on the same day, and none is perfectly flat
    lab,m=nd.label(line<.45); ar=np.bincount(lab.ravel(),minlength=m+1); big=(ar>n*n*.10)|(ar<60); R=lambda s:(np.where(big,0,np.clip(rg.normal(size=m+1),-1.7,1.7))*s).astype(np.float32)[lab]
    wk={'f22':.85,'f35':.75,'j20':.75,'j35':.62,'j16':1.2}[k]; tone=R({'f22':.040,'f35':.032,'j20':.034,'j35':.030,'j16':.048}[k]); shine=R(.075); lx,ly=R(.016 if st else .040),R(.016 if st else .040)
    soft=nd.gaussian_filter(line,4.5); soot=nd.gaussian_filter(line,15); dirt=np.clip(.45+.55*b,0,1.6)
    tr=smear(soft,.980,.062)*dirt; src=((line>.5)&(rg.random(line.shape)<.0040)).astype(np.float32)*rg.random(line.shape).astype(np.float32); s1=smear(nd.gaussian_filter(src,(1.7,1)),.9945,2.6); s2=smear(nd.gaussian_filter((src>.80)*1.,(3.2,1)).astype(np.float32),.9975,3.4); lt=smear(nd.gaussian_filter(((src>.45)&(src<.60))*1.,(2.,1)).astype(np.float32),.995,3.0)
    wear=ss(.62,1.05,lead*1.05+g*.17+c*.17+.12*b-(.18 if st else 0)); chip=ss(.95,1.12,soft*(1.15 if st else 1.6)+g*.26+c*.24-(.16 if st else 0))*(1-dia); chip=np.maximum(chip*(.55 if st else .9),wear)
    shade=.5+wk*(.022*a+.018*b+.011*c+.020*np.clip(run,-2,2)+.006*g)+tone+patch*.125-wk*(.11*tr+.24*np.clip(s1,0,1)+.18*np.clip(s2,0,1))+wk*.085*np.clip(lt,0,1)-.075*soot-.34*line-dot*(.11 if st else .18)+step*.0016-.135*ink
    shade+={'f22':.055,'f35':.075,'j20':.0,'j35':.0,'j16':0}[k]*tape*(1+.4*b)
    x,y,z0,o=sk.R['B']; Y0,Y1=int(y*2),int((y+bk.j_span(sk))*2); bl=noise(n,9,seed+9,5,.6,asp=16)[:Y1-Y0]; shade[Y0:Y1]-=wk*.060*np.clip(bl-.35,0,2)
    gx,gy=np.meshgrid(np.arange(n),np.arange(n)); net=((gx%11<5)&(gy%11<5)).astype(np.float32); shade=shade*(1-mesh)+mesh*(.19+.16*(1-net))
    shade=shade*(1-bare)+bare*(.50+.045*brush+.03*a+R(.05)-.17*line-.16*dot-.10*np.clip(s1,0,1)); shade-=hot*(1-bare)*(.05+.05*np.clip(brush,-1,1))
    rough={'f22':.43,'f35':.50,'j20':.46,'j35':.43,'j16':.50}[k]+.035*a+.030*b+.022*g+shine+.09*tr-.13*np.clip(s1,0,1)-.07*tape*(k in('f22','j20'))+.13*line+.05*np.abs(patch)+.06*ink-.10*wear+.18*mesh
    rough=rough*(1-bare)+bare*(.40+.075*brush+.5*shine+.15*line+.05*b); rough+=hot*(1-bare)*.07
    metal=np.clip(bare*(.93+.07*g)+chip*(1-bare)*.85+hot*(1-bare)*(.24+.10*brush)+(0 if st else dot*.35*(c>.2)),0,1)*(1-.8*line)*(1-mesh)
    h=-line*1.0-dot*.34+tape*({'f35':.55}.get(k,.22))*(1-line)+.022*c+.012*g+step*.004+nd.gaussian_filter(patch,1.)*.20-chip*.14*(1-bare)-mesh*net*.6; h=nd.gaussian_filter(h,.8)
    lo=noise(n,24,seed+11,2,.5)*(7 if st else 16)*n/4096; h+=lo*.05*(1-dia) # metal skin is never quite flat between its ribs
    q=1.45; nx=np.clip(-(np.roll(h,-1,1)-np.roll(h,1,1))*q*.5+lx,-.8,.8); ny=np.clip(-(np.roll(h,-1,0)-np.roll(h,1,0))*q*.5+ly,-.8,.8)
    zone=np.where(dia>.5,1.,np.clip(tape*.45,0,1)); dn=lambda A:np.asarray(Image.fromarray((np.clip(A,0,1)*255+rg.random(A.shape)*.999).astype(np.uint8)).resize((S,S),Image.LANCZOS))
    return dn(np.stack([shade,zone,np.clip(rough,.05,1)],-1)),dn(np.stack([nx*.5+.5,ny*.5+.5,metal],-1))
def go(k):
    KEY[0]=k; j=ALL[k](); sk=Skin(j); fx,fy,fa,fz=FR[k]; h=fininfo(k)[0]['h']; bot=.92 if k=='j16' else .15; sk.R['V']=(4,sk.fy+2,fz-.7,-bot); sk.R['W']=(4+S//2,sk.fy+2,fz-.7,-bot)
    bk.Paint=Coat; p=paint(k,j,sk,fininfo(k)); more(k,p,sk,fininfo(k)); P,N=coat(k,p,sk)
    for s in (2048,1024):
        for A,t in ((P,'p'),(N,'n')): Image.fromarray(A).resize((s,s),Image.LANCZOS).save(f'{OUT}/{k}.{t}{s//1024}.jpg',quality=86 if s>1024 else 84,subsampling=0,optimize=True,progressive=True)
    print(k,[os.path.getsize(f'{OUT}/{k}.{a}.jpg')//1024 for a in('p2','n2','p1','n1')],'KB',flush=True)
if __name__=='__main__':
    for k in sys.argv[1:] or ALL: go(k)
