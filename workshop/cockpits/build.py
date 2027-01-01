# build.py jets... : the pilot's place in each jet. paints everything on one sheet, builds the solids it goes on, works out what shades what, and packs it for the game
import numpy as np, sys, os, json, base64, math
from PIL import Image
from paint import Sheet, finish, lin, srgb, fractal
from solid import Solid, Board, rrect, circle, nrm
A=np.asarray; OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../pit'); os.makedirs(OUT,exist_ok=True); W,H=760,500
GREY,DARK,BLACK='#54595c','#33373a','#1a1c1e'
ZH={'LDG GEAR':'起落架','UP':'收','DOWN':'放','NOSE':'前','LEFT':'左','RIGHT':'右','ON':'开','OFF':'关','FLOOD':'泛光','CONSOLE':'操纵台','DISPLAY':'显示','ANTI G':'抗荷','DEFOG':'除雾','CABIN':'座舱','ENG START':'发动机起动','FUEL':'燃油','EXT LT':'外部灯','COMM 1':'电台一','IFF':'敌我识别','OXYGEN':'氧气','AVIONICS':'航电','ECS':'环控','NAV':'导航','COMM 2':'电台二','INT LT':'内部灯','SEAT':'座椅','DO NOT TOUCH LENS':'严禁触摸镜面'}
class Pit:
    def __init__(s,id,N=2048,**o):
        s.id=id; s.o=o; S=s.S=Sheet(N); s.zh=o.get('zh',0); S.names=dict(alt='高度\nx100 米',ias='表速\nx100') if s.zh else S.names; s.V=Solid(); s.scr=[]; r=S.region
        s.p=r('panel',0,0,645,424,W); s.hood=r('hood',650,0,350,250,880); s.hud=r('hud',650,255,350,165,270); s.wall=r('wall',0,430,645,170,1300); s.cl=r('conL',0,605,480,120,960); s.cr=r('conR',485,605,480,120,960)
        s.rail=r('rail',0,730,800,45,1600); s.frame=r('frame',0,780,800,40,1600); s.ped=r('ped',650,425,120,170,180); s.suit=r('suit',775,425,225,175,360); s.kb=r('board',0,825,130,175,140); s.floor=r('floor',650,825,350,175,600); s.grip=r('grip',500,825,140,175,120)
        s.sw={}; 
        for i,(n,c,ro,me) in enumerate((('plastic','#1b1d1f',.50,0),('knurl','#1d1f21',.48,0),('metal','#9a9c9d',.30,.95),('red','#8f1b12',.42,0),('yellow','#c79a1c',.45,0),('rubber','#111213',.82,0),('dark','#08090a',.92,0),('steel','#4c4f52',.44,.7),('white','#c9cbc6',.55,0),('lens','#0a0b12',.06,0),('grey',o.get('grey',GREY),.62,0),('green','#3a5a40',.5,0))): q=r(n,140+(i%8)*43,825+(i//8)*43,40,40,20); q.fill(c,ro,me); s.sw[n]=q
        k=s.sw['knurl']; [k.line(x,0,x,20,.8,z=.8,bev=.4) for x in np.arange(.5,20,1.6)]
        s.b=Board((0,-.160,-.705),o.get('tilt',14),o.get('xb',232),o.get('turn',15),s.p)
    # a word in the language of the jet
    def say(s,t): return ZH.get(t,t) if s.zh else t
    def spot(s,n): u,v=s.sw[n].uv(10,10); return A((u,v),float)
    def spots(s,n,m): return np.repeat(s.spot(n)[None],m,0)
    # ---- the board and what is on it. x, y: millimetres from the middle and from the top
    def screen(s,kind,x,y,w,h,b=17,keys=(5,5,5,5),z=8.5,**k):
        K=s.p.bezel(x+W/2,y,w,h,b,keys,**k); s.b.out(s.V,x,y,w+2*b,h+2*b,4.5,((0,0),(0,z-1.4),(1.4,z),(b-3.2,z),(b-.4,2.6)),False); s.scr.append((kind,x,y,w,h))
        for a,c,q in K: s.b.out(s.V,a-W/2,c,q[0],q[1],1.4,((0,-.5),(0,1.7),(.9,2.5)),True,z0=z,seg=1)
    def knob(s,x,y,d=15,z=15,t='',ticks=7,z0=0): s.p.knob(x+W/2,y,d,ticks,t); n=18; L=[(0,0),(0,z-1.4),(1.3,z)]; q=[circle(d-2*i,n) for i,_ in L]; P=[s.b(x+c[:,0],y+c[:,1],z0+l[1]) for c,l in zip(q,L)]; k=s.sw['knurl']; T=[np.stack(k.uv(np.full(n,1.)+np.arange(n)/n*18,np.full(n,1+min(17,l[1]))),-1) for l in L[:2]]; s.V.rings(P[:2],T,False,20,True); s.V.rings(P[1:],[s.b.uv(x+c[:,0]*.98,y+c[:,1]*.98) for c in q[1:]],True,30,True)
    def tog(s,x,y,up='',dn='',t='',dir=1,z0=0,L=17,col='metal'): s.p.base(x+W/2,y,up,dn,t); s.b.out(s.V,x,y,7.6,7.6,0,((0,0),(0,3.2),(.6,3.8)),True,z0=z0,round_=6,seg=1); a=np.radians(24*dir); o=s.b(x,y,z0+3.); d=s.b.O*np.cos(a)-s.b.D*np.sin(a); t_=np.linspace(0,1,5); s.V.tube([o+d*L*1e-3*e for e in t_],A([1.35,1.5,1.9,2.5,1.9])*1e-3,lambda l,e:s.spot(col),8,70,up=(1,0,0))
    def guard(s,x,y,w=11,h=20,t='',col='red',z=9): s.p.guard(x+W/2,y,w,h,'#8f1b12' if col=='red' else '#b88d18',t); s.b.out(s.V,x,y,w,h,1.4,((0,0),(.4,z-2),(1.8,z)),True)
    def plate(s,x,y,w,h,z=3.2,**k): s.p.plate(x+W/2,y,w,h,**k); s.b.out(s.V,x,y,w,h,2.2,((0,0),(0,z-1),(1,z)),True); return z
    def gauge(s,x,y,d,kind): s.p.gauge(x+W/2,y,d,kind); q=((0,0),(0,5),(1.2,6)); s.b.out(s.V,x,y,d+13,d+13,5,q,True); s.b.out(s.V,x,y,d+5,d+5,0,((0,6),(.6,8),(2.2,8),(3.4,6.1)),False,round_=26)
    def keys(s,x,y,nx,ny,L,w=11,h=9.5,g=2.4,z0=3.2,sz=2.9,**k): 
        for i,t in enumerate(L):
            if t is None: continue
            a=x+(i%nx-(nx-1)/2)*(w+g); c=y+(i//nx-(ny-1)/2)*(h+g); t=t.split('|'); s.p.key(a+W/2,c,w,h,t[0],sz=sz,sub=t[1] if len(t)>1 else None,**k); s.b.out(s.V,a,c,w,h,1.4,((0,-.5),(0,1.9),(1.,2.8)),True,z0=z0,seg=1)
    def lamps(s,x,y,nx,L,w=17,h=8,**k):
        for i,t in enumerate(L): on=t[0]=='!'; t=t.lstrip('!'); s.p.lamp(x+W/2+(i%nx-(nx-1)/2)*(w+1.6),y+(i//nx)*(h+1.6),w,h,t,on=on,**k)
    # the landing gear lever: a wheel on a stick
    def gear(s,x,y):
        z=s.plate(x,y,44,96,col=DARK); s.p.text(x+W/2,y-41,s.say('LDG GEAR'),2.8); s.p.rect(x+W/2,y+4,9,62,3,z=-2.6,bev=1.,col='#070808',rough=.9); s.p.text(x+W/2+14,y-24,s.say('UP'),2.6); s.p.text(x+W/2+14,y+32,s.say('DOWN'),2.6); s.lamps(x,y+42,3,tuple(map(s.say,('NOSE','LEFT','RIGHT'))),12,6,col='#1f2b22',ink='#7bbf8c',sz=1.7)
        o=s.b(x,y-20,z); e=s.b(x,y-24,z+34); s.V.tube([o,e],2.3e-3,lambda l,q:s.spot('metal'),8); c=s.b(x,y-24,z+37); r=A((1,0,0),float); n=16
        for a,b,rr in ((-6.5,6.5,13.),): p=[c+r*q*1e-3 for q in (a,a+2,0,b-2,b)]; s.V.tube(p,A([9.5,12.6,13.2,12.6,9.5])*1e-3,lambda l,q:s.spot('rubber'),18,50,up=(0,1,0)); s.V.tube([c+r*(a-.6)*1e-3,c+r*(b+.6)*1e-3],6e-3,lambda l,q:s.spot('red'),14,50)
    # ---- everything around the board
    def shell(s):
        o=s.o; V=s.V; r=s.p; y=np.linspace(0,H,3); xs=np.array([-W/2,-o.get('xb',232),0,o.get('xb',232),W/2]); G=s.b(xs[:,None],y[None,:],0.); V.sheet(G,s.b.uv(np.repeat(xs[:,None],3,1),np.repeat(y[None],5,0)),1,flip=True)
        # the hood: a soft brow of cloth over the instruments, flat in the middle, falling away to both sides
        q=s.hood; col=o.get('hood','#17181a'); q.fill(col,.93); q.cloth(1.5,.10) if o.get('soft','cloth')=='cloth' else q.leather(2.2,.10); 
        for x in (.27,.73): q.stitch(880*x,4,880*x*.72+880*.14,634)
        q.stitch(6,16,874,16); q.stitch(6,24,874,24)
        hw=.425; drop=o.get('drop',.105); lift=o.get('lift',0.); u=np.linspace(-1,1,45); hy=lambda x:-.140+lift-drop*np.maximum(0,(np.abs(x)-.42)/.58)**2.1; v=np.linspace(0,1,15); zz=lambda e:-.632-e*.70; P=np.zeros((45,15,3)); T=np.zeros((45,15,2))
        for j,e in enumerate(v): P[:,j,0]=u*hw*(1-.30*e); P[:,j,1]=hy(u)+.012*math.sin(e*3.1)-.085*e*e; P[:,j,2]=zz(e)-.018*(1-u*u); a,b=q.uv((u*.5+.5)*880*(1-.24*e)+880*.12*e,np.full(45,8+e*620)); T[:,j]=np.stack([a,b],-1)
        V.sheet(P,T,60); s.hy=hy
        # its rounded lip, and the dark underside that runs back to the board
        n=9; R=.0085; P=np.zeros((45,n+2,3)); T=np.zeros((45,n+2,2))
        for i in range(n): a=np.pi*i/(n-1); P[:,i,0]=u*hw; P[:,i,1]=hy(u)-R+R*math.cos(a); P[:,i,2]=-.632-.018*(1-u*u)+R*math.sin(a); t=q.uv((u*.5+.5)*880,np.full(45,8.-6*i/(n-1))); T[:,i]=np.stack(t,-1)
        for i,(z,dy) in enumerate(((-.68,-.018),(-.735,-.018))): P[:,n+i,0]=u*hw; P[:,n+i,1]=hy(u)+dy; P[:,n+i,2]=z; T[:,n+i]=s.spot('dark')
        V.sheet(P,T,60,flip=True)
        # cheeks: from the ends of the hood down past the board to the consoles
        for g in (1,-1):
            x0=g*hw; a=np.linspace(0,1,6); P=np.zeros((6,3,3)); T=np.zeros((6,3,2)); top=hy(1.)-.012
            for j,(x,z) in enumerate(((g*.352,-.612),(g*.400,-.600),(g*.432,-.70))): P[:,j,0]=x; P[:,j,1]=top+(-.60-top)*a; P[:,j,2]=z+.09*a*(j<2); t=s.wall.uv(np.full(6,30.+j*50),20+a*290); T[:,j]=np.stack(t,-1)
            V.sheet(P,T,30,flip=g>0)
        # walls, sills with their seals, consoles
        s.sides(); s.shut()
    def sides(s):
        V=s.V; o=s.o; w=s.wall; g0=o.get('grey',GREY); w.fill(g0,.66); w.wrinkle(.02,.7); q=lambda x,y,W_,H_,**k: w.plate(x,y,W_,H_,**k)
        w.rect(650,14,1300,26,1,z=1.4,bev=1,col=DARK); [w.screw(25+i*50,14,5) for i in range(26)]
        for i in range(5): x=150+i*250; w.rect(x,185,232,270,10,z=-2.4,bev=2.2); w.rect(x,185,206,244,8,z=1.6,bev=2.6,col=o.get('pad','#3b3f41'),rough=.86); w.screws(x,185,232,270,8,5.5,True)
        for x in (275,525,775,1025): w.rect(x,180,15,300,2,z=2.4,bev=1.2); [w.screw(x,50+k*52,5) for k in range(6)]
        q(395,110,150,84,col=DARK); [w.knob(345+i*50,112,22,7,s.say(t)) for i,t in enumerate(('FLOOD','CONSOLE','DISPLAY'))]; q(640,110,120,64,col=DARK); [w.base(603+i*37,112,s.say('ON'),s.say('OFF'),s.say(t)) for i,t in enumerate(('ANTI G','DEFOG','CABIN'))]; w.grille(890,120,150,90,11); w.line(60,310,1240,300,16,z=7,bev=8,col='#17181a',rough=.7); w.line(60,328,1240,322,10,z=5,bev=5,col='#2a2c2e',rough=.6); [w.rect(x,314,14,42,2,z=3,bev=1.4,col='#6d7072',rough=.4,metal=.8) for x in range(140,1240,220)]
        for n,c in (('L',s.cl),('R',s.cr)): s.console(c,n)
        r=s.rail; r.fill(DARK,.55); r.wrinkle(.012,.8); r.rect(800,22,1600,30,2,z=1.2,bev=1,col=g0); [r.screw(20+i*40,22,6) for i in range(40)]; r.rect(800,60,1600,26,12,z=7,bev=9,col='#101112',rough=.8); r.line(0,42,1600,42,1.4,z=-1.2,bev=.6,col='#060606')
        f=s.frame; f.fill(DARK,.5); f.wrinkle(.012,.8); f.rect(800,40,1600,78,4,z=1.6,bev=1.6); f.rect(800,40,1600,30,3,z=-.8,bev=1.2,rough=.42); [(f.screw(16+i*32,12,6),f.screw(16+i*32,68,6)) for i in range(50)]
        X=lambda z:np.interp(z,(-1.36,-1.0,-.70,-.45,.60),(.30,.372,.418,.432,.440)); z=np.linspace(-1.36,.60,26)
        for g in (1,-1):
            P=np.zeros((26,5,3)); T=np.zeros((26,5,2))
            for j,(dy,dx) in enumerate(((-.172,0),(-.25,.010),(-.37,.012),(-.47,.0),(-.565,-.022))): P[:,j]=np.stack([g*(X(z)+dx),np.full(26,dy)-.05*np.clip((-z-.70)/.6,0,1),z],-1); T[:,j]=np.stack(w.uv((z+1.36)/1.96*1290+5,np.full(26,3+(-.172-dy)*850)),-1)
            V.sheet(P,T,50,flip=g>0)
            P=np.zeros((26,7,3)); T=np.zeros((26,7,2)); sec=((0,0,2),(.004,.010,8),(.046,.010,46),(.050,.018,52),(.066,.022,66),(.080,.012,80),(.082,-.05,88))
            for j,(dx,dy,t) in enumerate(sec): P[:,j]=np.stack([g*(X(z)+dx),np.full(26,-.172+dy)-.05*np.clip((-z-.70)/.6,0,1),z],-1); T[:,j]=np.stack(r.uv((z+1.36)/1.96*1590+4,np.full(26,float(t))),-1)
            V.sheet(P,T,45,flip=g<0)
            c=s.cr if g>0 else s.cl; z2=np.linspace(-.66,.60,12); x2=np.array([.198,.205,.32,.445]); P=np.zeros((12,4,3)); T=np.zeros((12,4,2))
            for j,x in enumerate(x2): P[:,j]=np.stack([np.full(12,g*x),np.full(12,-.552-(.006 if j==0 else 0)),z2],-1); xx=(x-.205)/.24*236+2; T[:,j]=np.stack(c.uv((z2+.66)/1.26*950+5,np.full(12,np.clip(xx if g>0 else 240-xx,1,239))),-1)
            V.sheet(P,T,30,flip=g<0); P=np.zeros((12,3,3)); T=np.zeros((12,3,2))
            for j,y in enumerate((-.558,-.75,-1.06)): P[:,j]=np.stack([np.full(12,g*(.198+.004*j)),np.full(12,y),z2],-1); T[:,j]=np.stack(w.uv((z2+.66)/1.26*1200+40,np.full(12,60.+j*120)),-1)
            V.sheet(P,T,30,flip=g>0)
        # between the knees
        q=s.ped; q.fill(DARK,.6); q.wrinkle(.015,.7); q.plate(90,58,160,100,col=GREY); [q.base(40+i*33,46,s.say('ON'),s.say('OFF')) for i in range(4)]; [q.knob(48+i*42,86,18,5) for i in range(3)]; q.plate(90,180,160,130,col='#2b2e31'); q.grille(90,180,130,96,12)
        G=np.zeros((2,4,3)); T=np.zeros((2,4,2)); 
        for i,g in enumerate((-1,1)):
            for j,(y,z) in enumerate(((-.60,-.60),(-.63,-.535),(-.80,-.525),(-1.06,-.60))): G[i,j]=(g*.082,y,z); T[i,j]=q.uv(90+g*84,4+j*82)
        V.sheet(G,T,20,flip=True)
        for g in (1,-1): V.sheet(A([[(g*.082,-.60,-.60),(g*.082,-.63,-.535),(g*.082,-.80,-.525),(g*.082,-1.06,-.60)],[(g*.082,-.60,-1.2),(g*.082,-.63,-1.2),(g*.082,-.80,-1.2),(g*.082,-1.06,-1.2)]]),np.repeat(s.spot('grey')[None,None],2,0).repeat(4,1),20,flip=g>0)
        # floor, pedals
        q=s.floor; q.fill('#1c1e20',.82); n=fractal(q.h,q.w,3.2*q.s,2,8); q.H+=np.clip(n,0,1.4)*.55; q.C*=(1+.18*np.clip(n,0,1.4))[...,None]; V.sheet(A([[(-.46,-1.06,-1.36),(.46,-1.06,-1.36)],[(-.46,-1.06,.62),(.46,-1.06,.62)]]),A([[q.uv(4,4),q.uv(596,4)],[q.uv(4,290),q.uv(596,290)]]),1,flip=True)
        for g in (1,-1): c=A((g*.155,-.86,-1.00)); d=nrm(A((0,-.80,.60))); n=A((0,.6,.8)); a=A((1,0,0.)); P=[[c+a*x+d*y+n*(.012*math.sin((y+.09)/.18*3.14)) for y in np.linspace(-.09,.09,5)] for x in (-.052,.052)]; V.sheet(P,np.repeat(s.spot('steel')[None,None],2,0).repeat(5,1),40,flip=True); V.tube([c-n*.004-d*.05,c-n*.12-d*.10],.012,lambda l,e:s.spot('steel'),8)
    def console(s,c,n):
        c.fill(s.o.get('grey',GREY),.64); c.wrinkle(.018,.7); c.rect(480,120,956,236,3,z=1.,bev=1.); L=n=='L'
        T=(('ENG START','FUEL','EXT LT','COMM 1','IFF','OXYGEN'),('AVIONICS','ECS','NAV','COMM 2','INT LT','SEAT'))[0 if L else 1]; x=70
        for i,t in enumerate(T):
            w=(118,150,132,150,120,134)[i]; c.plate(x+w/2,120,w-6,214,col=(GREY,DARK)[i%2] if not L else (DARK,GREY)[i%2]); c.text(x+w/2,24,s.say(t),4.2); k=(i+(0 if L else 2))%3
            if k==0: [c.base(x+w*(a+.5)/3,72,s.say('ON'),s.say('OFF')) for a in range(3)]; [c.knob(x+w*(a+.5)/2,150,30,9) for a in range(2)]
            elif k==1: [c.key(x+w*(a+.5)/4,60+b*20,w/4-6,15,'%d'%(b*4+a),sz=4) for a in range(4) for b in range(4)]; c.rect(x+w/2,168,w-22,26,2,z=-1,bev=1,col='#050706',rough=.12); c.text(x+w/2,168,'127.500',8,'#59d98a',glow=1.3)
            else: c.knob(x+w*.5,84,44,11); [c.base(x+w*(a+.5)/3,160,'','') for a in range(3)]; c.guard(x+w*.84,60,13,24)
            x+=w
    # a closed dark box around it all, so that nothing of the world can be seen past the edges
    def shut(s):
        V=s.V; a=s.spot('dark'); X,Y0,Y1,Z0,Z1=.52,-1.07,-.185,-1.40,.63; q=lambda *p:V.tris(p,np.repeat(a[None],4,0),[(0,1,2),(0,2,3)],0,.25)
        q((-X,Y0,Z0),(X,Y0,Z0),(X,-.215,Z0),(-X,-.215,Z0)); q((X,Y0,Z1),(-X,Y0,Z1),(-X,Y1,Z1),(X,Y1,Z1)); q((-X,Y0,Z1),(-X,Y0,Z0),(-X,Y1-.03,Z0),(-X,Y1,Z1)); q((X,Y0,Z0),(X,Y0,Z1),(X,Y1,Z1),(X,Y1-.03,Z0)); q((-X,Y0,Z1),(X,Y0,Z1),(X,Y0,Z0),(-X,Y0,Z0)); q((-X,-.262,Z0),(-X,-.262,-.70),(X,-.262,-.70),(X,-.262,Z0)); 
        for g in (1,-1): V.tris(A([(g*.40,-.255,-.60),(g*.52,-.205,-.60),(g*.52,-.215,Z0),(g*.30,-.262,Z0)]),np.repeat(a[None],4,0),[(0,1,2),(0,2,3)] if g<0 else [(0,2,1),(0,3,2)],0,.3)
    # the box under the glass, let into the hood; the two arms; the lens
    def glass(s,w=.225,h=.165,z=-.86,y=-.128):
        V=s.V; q=s.hud; q.fill(BLACK,.55); q.wrinkle(.012,.7); q.plate(135,64,262,122,col='#1d2022',r=5); q.rect(135,60,168,74,8,z=-2.5,bev=2.5,col='#08080c',rough=.35); q.rect(135,60,150,58,20,z=1.6,bev=9,col='#0b0a14',rough=.05); [q.screw(22+i*28,112,5) for i in range(9)]; q.text(135,16,s.say('DO NOT TOUCH LENS'),3.4)
        a=w/2+.012; P=[(-a,y-.05,z+.10),(a,y-.05,z+.10),(a,y+.012,z+.085),(-a,y+.012,z+.085)]; f=lambda x,t:q.uv(x,t); V.tris(P,[f(8,122),f(262,122),f(262,92),f(8,92)],[(0,1,2),(0,2,3)]); P=[(-a,y+.012,z+.085),(a,y+.012,z+.085),(a,y+.004,z-.10),(-a,y+.004,z-.10)]; V.tris(P,[f(6,124),f(264,124),f(264,4),f(6,4)],[(0,1,2),(0,2,3)])
        for g in (1,-1): V.tris([(g*a,y-.05,z+.10),(g*a,y+.012,z+.085),(g*a,y+.004,z-.10),(g*a,y-.05,z-.10)],np.repeat(s.spot('plastic')[None],4,0),[(0,1,2),(0,2,3)] if g<0 else [(0,2,1),(0,3,2)])
        t=np.radians(33); up=A((0,math.cos(t),math.sin(t))); fw=A((0,-math.sin(t),math.cos(t))); o=A((0,y+.010,z-.055)); s.comb=dict(o=o.tolist(),u=(up*h).tolist(),w=w)
        for g in (1,-1): c=o+A((g*(w/2+.004),0,0)); L=[]; T=[]; 
        for g in (1,-1):
            c=o+A((g*(w/2+.0045),0,0)); r=[]; 
            for e,wd in ((-.12,.034),(0,.030),(.55,.017),(1.0,.011)): m=c+up*h*e; r.append([m+A((g*x,0,0))+fw*f_ for x,f_ in ((-.0035,-wd/2),(.0035,-wd/2),(.0035,wd/2),(-.0035,wd/2))])
            V.rings(r,[np.repeat(s.spot('steel')[None],4,0)]*4,True,20,flip=g>0 if False else False)
    def bow(s,z,w,h,y=-.20,d=.040,t=.026,mirrors=()):
        V=s.V; n=33; a=np.linspace(0,np.pi,n); f=s.frame; L=np.linspace(0,1590,n)+5; sec=((-t*.5,-d*.5,6),(-t*.5,d*.5,74),(t*.5,d*.62,74),(t*.5,-d*.62,6)); P=np.zeros((n,5,3)); T=np.zeros((n,5,2))
        for j in range(5): r,dz,v=sec[j%4]; P[:,j]=np.stack([np.cos(a)*(w+r),y+np.sin(a)*(h+r),z+dz-.05*(1-np.sin(a))],-1); T[:,j]=np.stack(f.uv(L,np.full(n,float(v) if j<4 else 6.)),-1)
        V.sheet(P,T,30,flip=True)
        for x in mirrors: e=math.acos(np.clip(x/w,-1,1)); c=A((math.cos(e)*(w-.035),y+math.sin(e)*(h-.035),z+.028)); r=A((math.sin(e),-math.cos(e),0)); u=A((math.cos(e),math.sin(e),.25)); u=nrm(u); m=np.cross(r,u); q=rrect(.105,.040,.010,4); V.rings([[c+r*p[0]+u*p[1]-m*(-.004) for p in q],[c+r*p[0]+u*p[1]+m*.012 for p in q],[c+r*p[0]*.94+u*p[1]*.86+m*.014 for p in q]],[np.repeat(s.spot('plastic')[None],len(q),0)]*2+[np.repeat(s.spot('lens')[None],len(q),0)],True,25,flip=False)
    # the pilot himself: knees in a flight suit, with a board of notes
    def knees(s):
        V=s.V; q=s.suit; q.fill('#4a5140',.88); n=fractal(q.h,q.w,60*q.s,3,4); q.H+=2.6*np.abs(n); q.cloth(1.15,.06); q.stitch(40,0,46,280,3.4,'#6a705c'); q.rect(230,120,110,130,6,z=1.6,bev=1.4); q.stitch(180,60,280,60,3.4,'#6a705c'); q.line(180,70,280,70,3,z=1.2,bev=.8,col='#7d7f80',rough=.4,metal=.8)
        k=s.kb; k.fill('#24272a',.6); k.rect(70,97,136,190,6,z=2,bev=1.5); k.rect(70,104,118,166,2,z=.6,bev=.4,col='#cfccbf',rough=.85); k.rect(70,14,60,14,3,z=4,bev=2,col='#8b8d8e',rough=.32,metal=.95); r=np.random.default_rng(3); [k.text(18,30+i*9.2,' '.join(''.join(r.choice(list('ABCDEFGHKLMNPRSTUVXYZ0123456789'),r.integers(2,6))) for _ in range(r.integers(2,5))),4.0,'#23252a',al='l',glow=0,b=0) for i in range(16)]
        for g in (1,-1):
            a,b,c=A((g*.115,-.70,.10)),A((g*.158,-.625,-.44)),A((g*.140,-1.04,-.70)); t=np.linspace(0,1,9); V.tube([a+(b-a)*e+A((0,.018*math.sin(e*3.1),0)) for e in t]+[b+A((0,-.03,-.045)),b+A((0,-.085,-.072))],[.092,.091,.089,.086,.083,.080,.078,.077,.075,.072,.066],lambda l,e:q.uv(20+(e*340)%340*.94,10+min(l,.7)*380),16,70,caps=False); t=np.linspace(0,1,6); V.tube([b+A((0,-.05,-.055))+(c-b)*e for e in t],np.linspace(.068,.052,6),lambda l,e:q.uv(20+e*320,10+l*560),14,70)
        c=A((.142,-.572,-.225)); n=nrm(A((.10,1,.06))); r=nrm(np.cross(n,A((0,0,1.)))); u=np.cross(r,n); f=lambda x,y,z:c+r*x-u*y*1.+n*z; P=[f(-.062,-.09,.016),f(.062,-.09,.016),f(.062,.09,.016),f(-.062,.09,.016)]; V.tris(P,[k.uv(2,2),k.uv(138,2),k.uv(138,190),k.uv(2,190)],[(0,2,1),(0,3,2)])
        Q=[f(-.062,-.09,.0),f(.062,-.09,.0),f(.062,.09,.0),f(-.062,.09,.0)]; V.tris(Q+P,np.repeat(s.spot('plastic')[None],8,0),[t for i in range(4) for t in ((i,(i+1)%4,(i+1)%4+4),(i,(i+1)%4+4,i+4))][::1])
    # the grip in the hand: a moulded body with a hat, buttons and a trigger
    def stick(s,x,y,z,lean=0.,tall=.10,rod=None):
        V=s.V; q=s.grip; q.fill('#17181a',.60); q.wrinkle(.05,1.1); [q.line(14,30+i*7,106,30+i*7,2.6,z=-.7,bev=1.2) for i in range(12)]; t=np.linspace(0,1,12); pr=((.030,.024),(.024,.020),(.021,.018),(.022,.019),(.024,.020),(.023,.0195),(.0225,.019),(.024,.020),(.027,.022),(.030,.024),(.029,.023),(.020,.016)); P=np.zeros((12,17,3)); T=np.zeros((12,17,2)); a=np.linspace(0,2*np.pi,17); f=lambda e:A((x-lean*tall*e,y+tall*1.25*e,z-.030*e*e))
        for i,e in enumerate(t): c=f(e); P[i]=np.stack([c[0]+np.cos(a)*pr[i][0]*.8,np.full(17,c[1])+np.sin(a)*pr[i][1]*.25*e,c[2]+np.sin(a)*pr[i][1]*1.15],-1); T[i]=np.stack(q.uv(8+a/6.283*104,np.full(17,138-e*130)),-1)
        V.sheet(P,T,60,flip=False); e=f(1.); V.rings([P[-1][:16],[p+A((0,.004,0)) for p in (P[-1][:16]-e)*.7+e]],[T[-1][:16],np.repeat(s.spot('plastic')[None],16,0)],True,40,flip=True); V.tube([e+A((-.007,0,.008)),e+A((-.007,.012,.010))],[.0055,.0065],lambda l,k:s.spot('knurl'),10); V.tube([e+A((.010,-.002,.010)),e+A((.010,.006,.012))],.0045,lambda l,k:s.spot('red'),10); V.tube([f(.82)+A((0,0,-.022)),f(.72)+A((0,-.004,-.031)),f(.60)+A((0,0,-.026))],[.004,.0052,.004],lambda l,k:s.spot('red'),8)
        b=A((x,y,z)); V.tube([b+A((0,.002,0)),b+A((0,-.022,.002)),b+A((0,-.060,.004))],[.026,.034,.044],lambda l,k:s.spot('rubber'),16,50)
        if rod: V.tube([b+A((0,-.03,0)),A(rod)],.017,lambda l,k:s.spot('steel'),12)
    def throttle(s,x=-.325,y=-.47,z=-.34): V=s.V; q=rrect(.052,.120,.014,4); f=lambda p,e,k:(x+p[0]*k,y+e,z+p[1]*k); V.rings([[f(p,-.075,.8) for p in q],[f(p,-.02,.9) for p in q],[f(p,.012,1.) for p in q],[f(p,.026,.9) for p in q],[f(p,.030,.7) for p in q]],[np.repeat(s.spot('plastic')[None],len(q),0)]*5,True,50,flip=True); [V.tube([(x+dx,y+.028,z+dz),(x+dx,y+.037,z+dz)],.0065,lambda l,k:s.spot(c),10) for dx,dz,c in ((-.012,-.035,'knurl'),(.012,-.035,'steel'),(0,.0,'red'),(-.012,.03,'steel'))]
    # what shades what: from every corner two hundred looks around, and how many of them end at something close
    def shade(s,rays=220):
        import bpy; from mathutils.bvhtree import BVHTree; from mathutils import Vector as Vec
        P,N,U,F,K=s.V.done(); T=BVHTree.FromPolygons(P.tolist(),F.tolist()); g=np.arange(rays)+.5; ph=g*2.399963; ct=np.sqrt(1-g/rays); st=np.sqrt(g/rays); L=np.stack([np.cos(ph)*st,np.sin(ph)*st,ct],-1); Q=np.concatenate([np.round(P,4),np.round(N,2)],1); _,i,inv=np.unique(Q,axis=0,return_index=True,return_inverse=True); o=np.zeros(len(i))
        for k,j in enumerate(i):
            n=N[j]; t=nrm(np.cross(n,(0,1,0) if abs(n[1])<.9 else (1,0,0))); b=np.cross(n,t); D=L@np.stack([t,b,n]); p=Vec(P[j]+n*.0022); a=0.
            for d in D: h=T.ray_cast(p,Vec(d),.85)[3]; a+=1. if h is None else min(1.,(h/.85)**1.4)*.55
            o[k]=a/rays
        return P,N,U,F,np.clip(o[inv.reshape(-1)],0,1)*K
    def save(s,preview=None):
        C,n,ao,R,M,G=finish(s.S,seed=sum(map(ord,s.id)),wear=s.o.get('wear',1.)); im=lambda a:Image.fromarray(np.rint(np.clip(a,0,1)*255).astype(np.uint8)); c=im(srgb(C)); nn=im(np.stack([n[...,0]*.5+.5,n[...,1]*.5+.5,np.clip(G/1.5,0,1)],-1)); k=im(np.stack([ao,R,M],-1))
        for q,z in ((2,s.S.N),(1,s.S.N//2)):
            for e,i,ql in (('c',c,80),('n',nn,84),('k',k,66)): i=i if z==s.S.N else i.resize((z,z),Image.LANCZOS); i.save(f'{OUT}/{s.id}.{e}{q}.webp',quality=ql,method=6)
        P,N,U,F,O=s.shade(); b64=lambda a:base64.b64encode(a.tobytes()).decode(); D=dict(n=len(P),p=b64((P*16000).round().astype('<i2')),m=b64((N*127).round().astype('i1')),u=b64((U*65535).round().clip(0,65535).astype('<u2')),i=b64(F.astype('<u2').reshape(-1)),o=b64((O*255).round().clip(0,255).astype('u1')),board=dict(o=s.b.o.tolist(),D=s.b.D.tolist(),O=s.b.O.tolist(),xb=s.b.xb,be=s.b.be),scr=s.scr,comb=getattr(s,'comb',None),**{k:v for k,v in s.o.items() if k in('tint','coat','bows')}); json.dump(D,open(f'{OUT}/{s.id}.json','w'),separators=(',',':')); print(s.id,len(P),'corners',len(F),'triangles, KB',{e:os.path.getsize(f'{OUT}/{s.id}.{e}')//1024 for e in ('json','c2.webp','n2.webp','k2.webp','c1.webp','n1.webp','k1.webp')},'shade',O.mean().round(2),flush=True); assert len(P)<65536
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'jets.py')).read())
if __name__=='__main__':
    for j in sys.argv[1:]: PITS[j]().save()
