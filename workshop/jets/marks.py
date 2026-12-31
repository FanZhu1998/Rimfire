# marks.py: insignia and numbers, drawn once on one sheet and laid on the wings and fins as thin patches that follow the surface
import numpy as np, json, base64, math
from PIL import Image, ImageDraw, ImageFont
import jets; from kit import *
W,H,Q=1024,1024,3
A1=Image.new('L',(W*Q,H*Q),0); B1=Image.new('L',(W*Q,H*Q),0); a=ImageDraw.Draw(A1); b=ImageDraw.Draw(B1)
F=lambda s:ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf',int(s*Q))
def star(d,cx,cy,r,v=255,k=.382): d.polygon([(Q*(cx+math.sin(i*math.pi/5)*(r if i%2==0 else r*k)),Q*(cy-math.cos(i*math.pi/5)*(r if i%2==0 else r*k))) for i in range(10)],fill=v)
def rect(d,x0,y0,x1,y1,v=255): d.rectangle([Q*x0,Q*y0,Q*x1,Q*y1],fill=v)
T={}
# star and bars, low contrast
x,y=0,0; cx,cy=256,128; R=104; rect(a,x+16,cy-52,x+496,cy+52); rect(a,x+26,cy-42,x+486,cy+42,0); rect(a,x+26,cy-14,x+486,cy+14,255); a.ellipse([Q*(cx-R-8),Q*(cy-R-8),Q*(cx+R+8),Q*(cy+R+8)],fill=0); a.ellipse([Q*(cx-R),Q*(cy-R),Q*(cx+R),Q*(cy+R)],fill=255); star(a,cx,cy,R-1,0); T['us']=(0,0,512,256)
# star with bars and the two characters' place held by a small gap
cx,cy=768,128; rect(a,528,cy-46,1008,cy+46); rect(a,540,cy-34,996,cy+34,0); star(a,cx,cy,128,0); star(a,cx,cy,112,255); star(a,cx,cy,84,0); star(a,cx,cy,72,255); star(a,cx,cy,22,0); T['cn']=(512,0,512,256)
def text(d,s,x,y,w,h,size,v=255): f=F(size); q=d.textbbox((0,0),s,font=f); d.text((Q*x+(Q*w-(q[2]-q[0]))/2-q[0],Q*y+(Q*h-(q[3]-q[1]))/2-q[1]),s,font=f,fill=v)
for i,(k,s) in enumerate((('f22t','FF'),('f35t','HL'),('j20t','62001'),('j35t','78112'),('j16t','61287'))): text(a,s,(i%3)*340,260+(i//3)*150,340,140,112 if len(s)<3 else 92); T[k]=((i%3)*340,260+(i//3)*150,340,140)
text(a,'AF 09 184',680,410,340,60,44); T['f22s']=(680,410,340,60); text(a,'AF 17 5241',680,470,340,60,44); T['f35s']=(680,470,340,60)
# the other side: big outlined numbers, and four badges for the aces
for i,s in enumerate(('07','23','41','58')): 
    x=i*256; f=F(150); q=b.textbbox((0,0),s,font=f); px=Q*x+(Q*256-(q[2]-q[0]))/2-q[0]; py=Q*570+(Q*180-(q[3]-q[1]))/2-q[1]; b.text((px,py),s,font=f,fill=255,stroke_width=8*Q,stroke_fill=255); a.text((px,py),s,font=f,fill=255); T['n%d'%i]=(x,560,256,200)
c=(128,890); a.ellipse([Q*(c[0]-60),Q*(c[1]-60),Q*(c[0]+60),Q*(c[1]+60)],fill=255); [a.polygon([(Q*(c[0]+math.cos(t-.13)*70),Q*(c[1]+math.sin(t-.13)*70)),(Q*(c[0]+math.cos(t)*108),Q*(c[1]+math.sin(t)*108)),(Q*(c[0]+math.cos(t+.13)*70),Q*(c[1]+math.sin(t+.13)*70))],fill=255) for t in np.arange(12)*math.pi/6]; T['b0']=(0,768,256,248)
P=lambda d,v,*p:d.polygon([(Q*x,Q*y) for x,y in p],fill=v); P(a,255,(276,990),(352,800),(392,880),(420,836),(496,990)); P(b,255,(330,858),(352,800),(378,852),(364,872),(350,852),(338,874)); T['b1']=(256,768,256,248)
P(a,255,(540,990),(566,850),(600,850),(604,800),(676,800),(680,850),(716,850),(740,990)); [rect(a,540,y0,740,y0+7,0) for y0 in (868,900,934)]; T['b2']=(512,768,256,248)
a.ellipse([Q*790,Q*784,Q*996,Q*990],fill=255); a.ellipse([Q*834,Q*768,Q*1024,Q*958],fill=0); star(a,930,868,38,255); T['b3']=(768,768,256,248)
S=lambda i:np.asarray(i.resize((W,H),Image.LANCZOS)); Image.fromarray(np.stack([S(A1),S(B1),S(B1)*0],-1)).save('../../jets/marks.webp',quality=88,method=6)
zz=lambda T,x:np.interp(x,[q[0] for q in T],[q[1] for q in T])
def patch(j,surf,s,z,w,h,rot,tile,flipu=False,nx=7,ny=5):
    # surf: ('wing'|'fin'); s: along the span, z: along the body; the picture's right runs along rot (0: towards the tail for fins, outwards for wings)
    pt,LE,TE,sg=surf; X=[];U=[];c,sn=math.cos(rot),math.sin(rot); x0,y0,tw,th=T[tile]
    for v in np.linspace(0,1,ny):
        for u in np.linspace(0,1,nx):
            a=(u-.5)*w; b=(.5-v)*h; ds=a*sn+b*c; dz=a*c-b*sn; ss,zc=s+ds,z+dz; q=(zc-zz(LE,ss))/(zz(TE,ss)-zz(LE,ss)); p=A(pt(ss,q,sg)); e=A(pt(ss,min(.98,q+.02),sg))-p; f=A(pt(ss+.02,q,sg))-p; n=nrm(np.cross(e,f)); up=A(pt(ss,q,sg))-A(pt(ss,q,-sg)); n=n*np.sign(np.dot(n,up)); X.append(np.concatenate([p+n*.006,n])); U.append(((x0+(1-u if flipu else u)*tw)/W,1-(y0+v*th)/H))
    F=[]
    for i in range(ny-1):
        for k in range(nx-1): p=i*nx+k; F+=[(p,p+1,p+nx),(p+1,p+nx+1,p+nx)]
    return A(X),A(U),F
def mir(P): X,U,F=P; X=X.copy(); X[:,0]*=-1; X[:,3]*=-1; return X,U,[f[::-1] for f in F]
def fix(P): # make sure it faces outwards
    X,U,F=P; a,b,c=[X[i,:3] for i in F[0]]; return (X,U,F) if np.dot(np.cross(b-a,c-a),X[F[0][0],3:])>0 else (X,U,[f[::-1] for f in F])
def flatw(y0,y1,x0,x1): return flat(y0,y1,x0,x1)
def surfpt(le,te,th,at):
    def prof(c): c=np.clip(c,0,1); return float(1-((.42-c)/.42)**2.1) if c<.42 else float(1-((c-.42)/.58)**1.75)
    return lambda x,c,sg:at(x,zz(le,x)+(zz(te,x)-zz(le,x))*c,sg*(prof(c)*th(x)*.5+.0035))
D={'f22':dict(w=([(1.9,8.28),(6.75,12.6)],[(1.9,15.72),(5.88,14.5),(6.75,13.62)],lambda x:.31-.045*(x-1.9),flat(.03,-.23,1.9,6.75)),f=([(0,13.0),(2.98,14.42)],[(0,17.0),(2.98,15.65)],lambda s:.21-.035*s,cant(1.47,.40,28))),
 'f35':dict(w=([(1.70,7.0),(1.95,7.45),(2.2,7.9),(5.35,10.0)],[(1.70,12.45),(5.35,11.6)],lambda x:.29-.05*(x-1.7),flat(.255,.22,1.7,5.35)),f=([(0,11.5),(2.40,13.45)],[(0,13.95),(2.40,14.90)],lambda s:.19-.035*s,cant(1.42,.36,20))),
 'j20':dict(w=([(1.85,8.9),(2.04,9.35),(2.65,12.3),(6.42,16.85),(6.5,16.95)],[(1.85,19.02),(6.5,18.05)],lambda x:.33-.053*(x-1.85),flat(.255,.03,1.85,6.5)),f=([(0,17.05),(2.52,19.25)],[(0,19.75),(2.30,20.55),(2.52,20.35)],lambda s:.20-.045*s,cant(1.97,.24,27))),
 'j35':dict(w=([(1.75,8.2),(5.55,11.32),(5.75,11.75)],[(1.75,13.68),(5.25,12.85),(5.75,12.3)],lambda x:.27-.05*(x-1.75),flat(.20,.05,1.75,5.75)),f=([(0,11.75),(2.42,14.3)],[(0,14.62),(2.22,15.62),(2.42,15.45)],lambda s:.19-.035*s,cant(1.66,.40,25))),
 'j16':dict(w=([(1.90,10.27),(6.95,15.08)],[(1.90,15.72),(6.95,16.95)],lambda x:.30-.040*(x-1.9),flat(.665,.665,1.9,6.95)),f=([(0,14.55),(3.38,17.42)],[(0,17.98),(3.16,18.24),(3.38,17.95)],lambda s:.20-.03*s,cant(1.96,.72,0)))}
P0=math.pi/2
def go(k):
    j=jets.ALL[k](); d=D[k]; w,f=d['w'],d['f']; wt=(surfpt(*w),w[0],w[1],1); wb=(surfpt(*w),w[0],w[1],-1); fo=(surfpt(*f),f[0],f[1],1); us=k[0]=='f'; ins='us' if us else 'cn'
    sp={'f22':(4.7,12.9),'f35':(3.9,10.5),'j20':(4.6,16.35),'j35':(3.9,11.35),'j16':(4.7,14.35)}[k]; fp={'f22':(1.45,15.0,1.35),'f35':(1.30,13.35,1.05),'j20':(1.35,19.2,1.10),'j35':(1.30,13.75,1.15),'j16':(1.75,16.95,1.25)}[k]
    real=[];foe=[]; s,z=sp; W1=1.7 if k!='j16' else 2.0
    # wing pictures read from behind; the span runs to the right on the right wing
    top=lambda sgn,g,S,ht,t:fix(patch(j,wt,s,z,S,ht,P0,t,nx=9)) if sgn>0 else fix((lambda q:mir(q))(patch(j,wt,s,z,S,ht,P0,t,flipu=True,nx=9))); bot=lambda sgn,g,S,ht,t:fix(patch(j,wb,s,z,S,ht,P0,t,flipu=True,nx=9)) if sgn>0 else fix(mir(patch(j,wb,s,z,S,ht,P0,t,nx=9)))
    if us: real+=[top(-1,0,W1,W1/2,ins),bot(1,0,W1,W1/2,ins)]
    else: real+=[top(1,0,W1,W1/2,ins),top(-1,0,W1,W1/2,ins),bot(1,0,W1,W1/2,ins),bot(-1,0,W1,W1/2,ins)]
    ty,tz,tw=fp; th=tw*140/340
    # on the right fin the tail is to the left of someone looking at it
    real+=[fix(patch(j,fo,ty,tz,tw,th,0,k+'t',flipu=True)),fix(mir(patch(j,fo,ty,tz,tw,th,0,k+'t')))]
    if us: real+=[fix(patch(j,fo,ty-.42,tz,tw*.85,tw*.85*60/340,0,k+'s',flipu=True)),fix(mir(patch(j,fo,ty-.42,tz,tw*.85,tw*.85*60/340,0,k+'s')))]
    out={'real':real}
    for i in range(4): out['n%d'%i]=[top(1,0,1.75,1.37,'n%d'%i),bot(-1,0,1.75,1.37,'n%d'%i),fix(patch(j,fo,ty,tz,tw*1.05,tw*.82,0,'n%d'%i,flipu=True)),fix(mir(patch(j,fo,ty,tz,tw*1.05,tw*.82,0,'n%d'%i)))]; out['b%d'%i]=[top(1,0,2.1,2.03,'b%d'%i),top(-1,0,2.1,2.03,'b%d'%i),bot(1,0,2.1,2.03,'b%d'%i),fix(patch(j,fo,ty,tz,1.25,1.21,0,'b%d'%i,flipu=True)),fix(mir(patch(j,fo,ty,tz,1.25,1.21,0,'b%d'%i)))]
    b64=lambda a:base64.b64encode(a.tobytes()).decode(); res={}
    for g,L in out.items():
        X=[];U=[];F=[];n=0
        for x,u,f2 in L: X.append(x);U.append(u);F+=[[i+n for i in t] for t in f2];n+=len(x)
        X=np.concatenate(X);X[:,:3]-=j.cg;U=np.concatenate(U);res[g]=dict(x=b64((X[:,:3]*1000).round().astype('<i2')),n=b64((X[:,3:]*127).round().astype('<i1')),u=b64((U*65535).round().astype('<u2')),i=b64(A(F).astype('<u2')))
    p=f'../../jets/{k}.json'; J=json.load(open(p)); J['marks']=res; json.dump(J,open(p,'w'))
for k in D: go(k)
print('marked')
