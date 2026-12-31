from kit import *; import soundfile as sf, json
# noise that joins its own tail: built from a circle of frequencies
def circ(secs,shape,seed): n=int(secs*sr); r=np.random.default_rng(seed); f=np.fft.rfftfreq(n,1/sr); z=np.exp(1j*r.uniform(0,PI2,len(f)))*shape(np.maximum(f,1)); z[0]=0; x=np.fft.irfft(z,n); return x/x.std()
G=lambda f,c,w: np.exp(-(np.log(f/c)/w)**2)
C=343.
def pas(src,v,miss,tc,secs,gain=1.): # a real fly-past: sound leaves the jet, takes its time, arrives squeezed or stretched
    te=np.arange(len(src))/sr; x=(te-tc)*v; r=np.sqrt(x*x+miss*miss); tr=te+r/C; tr-=tr[0]; t=np.arange(int(secs*sr))/sr; o0=np.interp(tc,te,tr)-secs*.42; q=t+max(0,o0); e=np.interp(q,tr,te); a=miss/np.interp(e,te,r); s=np.interp(e*sr,np.arange(len(src)),src); return s*a**1.05*gain
out={}; loops={}
L=4.
eng=circ(L,lambda f:G(f,170,1.1)*1.0+G(f,2300,.55)*.16+G(f,520,.5)*.35,1); t=T(L); wh=sum(a*np.sin(PI2*round(f*L)/L*t+b*np.sin(PI2*3/L*t)+i) for i,(f,a,b) in enumerate(((1184,.10,2),(2371,.07,3),(3122,.05,3),(592,.09,1)))); eng=nz(eng*.24+wh*.55,.7); loops['eng']=eng
rn=circ(L,lambda f:f**-.35*G(f,115,1.35)+G(f,900,.8)*.05,2); cr=circ(L,lambda f:G(f,420,.9),3); cr=np.sign(cr)*np.maximum(0,np.abs(cr)-1.6)**1.4; md=1+.35*circ(L,lambda f:(f<9)*1.,4); loops['roar']=nz(np.tanh((rn*.5*md+cr*.55)*.9),.92)
w=circ(L,lambda f:G(f,620,.75)+G(f,2600,.5)*.12,6)*(1+.30*circ(L,lambda f:(f<3)*1.,7)); loops['wind']=nz(w,.6)
# the cannon: a hundred small explosions a second heard as one long tear
n=int(.6*sr); g=np.zeros(n); p=int(sr/82); r=np.random.default_rng(3); tt=T(.03); 
for i in range(n//p): one=(r.normal(size=len(tt))*np.exp(-tt*330)*.9+np.sin(PI2*np.cumsum(70+260*np.exp(-tt*210))/sr)*np.exp(-tt*95)*1.2)*(.82+.36*r.random()); k=(i*p+np.arange(len(tt)))%n; g[k]+=one
n2=(n//p)*p; g=g[:n2]; body=np.fft.irfft(np.fft.rfft(g)*(1+1.6*G(np.maximum(np.fft.rfftfreq(n2,1/sr),1),260,.7)+.7*G(np.maximum(np.fft.rfftfreq(n2,1/sr),1),2600,.6)),n2); loops['gun']=nz(np.tanh(body/np.abs(body).max()*3.2),.9)
t=T(.55); out['gunt']=nz((bp(N(.55,5),180,1800)*np.exp(-t*11)+np.sin(PI2*np.cumsum(420*np.exp(-t*3.2)+60)/sr)*np.exp(-t*8)*.35),.62)
def crack(s,lo,dec,seed,body=70,dirt=1.): t=T(s); a=N(s,seed)*np.exp(-t*160)*1.4; b=lp(N(s,seed+1),lo)*np.exp(-t*dec)*3.4; c=np.sin(PI2*np.cumsum(28+body*np.exp(-t*9))/sr)*np.exp(-t*dec*.62)*1.5; d=bp(N(s,seed+2),500,4200)*np.exp(-t*(dec*1.5))*dirt*(np.random.default_rng(seed+3).random(len(t))<.12).astype(float)*2.2; return a+b+c+d
for i,sd in enumerate((10,20,30)): x=crack(3.1,900+200*i,2.5+.3*i,sd,75+10*i); out[f'boom{i}']=nz(sat(x+verb(x*.5,2.2,2600)[0][:len(x)]*.8,1.9)*np.minimum(1,(3.1-T(3.1))*2),.96)
for i,sd in enumerate((40,50)): x=lp(crack(3.6,420,1.7,sd,40,.3),620); t=T(3.6); out[f'far{i}']=nz(sat((x*np.minimum(1,t*26)+verb(x*.6,3.2,900)[0][:len(x)])*np.minimum(1,(3.6-t)*1.4),1.5),.8)
x=crack(3.8,700,1.8,60,60); t=T(3.8); deb=bp(N(3.8,65),900,5200)*np.exp(-np.maximum(0,t-.35)*1.7)*np.minimum(1,np.maximum(0,t-.12)*5)*(np.random.default_rng(7).random(len(t))<.03)*3.2; out['gnd']=nz(sat(x+lp(deb,3600)*.8+verb(x*.5,2.6,1800)[0][:len(x)]*.7,1.8)*np.minimum(1,(3.8-t)*1.6),.95)
# a missile leaves: clunk, spark, and a long tearing breath
t=T(2.3); cl=sum(np.sin(PI2*f*t)*np.exp(-t*d) for f,d in ((146,38),(331,55),(612,70)))*.8+N(2.3,8)*np.exp(-t*240)*.5; u=np.maximum(0,t-.13); wh=flt(N(2.3,9),500+3300*np.exp(-u*1.9)*np.minimum(1,u*26),.8,1)*np.minimum(1,u*34)*np.exp(-u*1.55)*1.5+lp(N(2.3,12),320)*np.minimum(1,u*30)*np.exp(-u*1.9)*3.6; ig=N(2.3,13)*np.exp(-u*70)*(u>0)*1.1; out['msl']=nz(sat(cl+wh+ig,1.7)*np.minimum(1,(2.3-t)*3),.93)
for i in range(3): t=T(.45); fs=np.array([212,397,688,1130,1830])*(1+.13*i); x=sum(np.sin(PI2*f*t+j)*np.exp(-t*(15+j*9)) for j,f in enumerate(fs))*.6+N(.45,70+i)*np.exp(-t*130)*1.2+np.sin(PI2*np.cumsum(60+120*np.exp(-t*40))/sr)*np.exp(-t*14)*1.2; out[f'hit{i}']=nz(sat(x,2.2),.9)
t=T(.06); out['tick']=nz(np.sin(PI2*2450*t)*np.exp(-t*95)+N(.06,80)*np.exp(-t*420)*.7,.55)
for i in range(3): t=T(.34); out[f'zip{i}']=nz(flt(N(.34,90+i),6200*np.exp(-t*(7+i))+700,3.2,1)*np.exp(-((t-.05)/.05)**2*.6)*1.+N(.34,95+i)*np.exp(-t*320)*.8,.7)
# fly-pasts
def src(s,sd,cr=1.): 
    t=T(s); a=lp(N(s,sd),2400)*.9+bp(N(s,sd+1),60,420)*2.0; q=bp(N(s,sd+2),200,1500); q=np.sign(q)*np.maximum(0,np.abs(q)-.9)**1.3*cr; w=sum(g*np.sin(PI2*f*t+.6*np.sin(PI2*5*t)) for f,g in ((1480,.35),(2960,.22),(740,.28))); return np.tanh((a+q+w)*.8)
out['pass']=nz(pas(src(9,100),235,46,4.6,4.2),.97); x=pas(src(7,110,.6),300,52,3.5,2.6); out['fpass']=nz(x*np.minimum(1,T(2.6)*5)*np.minimum(1,(2.6-T(2.6))*4),.9)
t=T(1.1); out['mpass']=nz(pas(flt(N(5,120),2600,.7,1)+bp(N(5,121),90,500)*1.5,290,20,2.5,1.1)*np.minimum(1,t*9)*np.minimum(1,(1.1-t)*6),.9)
x=np.zeros(int(1.7*sr)); 
for i in range(9): q=T(.5); o=(np.sin(PI2*np.cumsum(90+260*np.exp(-q*60))/sr)*np.exp(-q*30)+bp(N(.5,130+i),700,5200)*np.exp(-q*26)*.8); k=int((i*.058+.004*(i%3))*sr); x[k:k+len(o)]+=o*(.75+.25*(i%2))
t=T(1.7); x+=hp(N(1.7,140),2600)*np.exp(-t*2.6)*np.minimum(1,t*6)*.22; out['flare']=nz(sat(x*np.minimum(1,(1.7-t)*3),1.6),.85)
# instruments in the cockpit
t=T(.10); e=np.minimum(1,t*900)*np.minimum(1,(.10-t)*400); out['beep']=lp(sqr(np.full(len(t),1240.),sr),5200)*e*.42
n=int(1.*sr); t=np.arange(n)/sr; out_g=np.tanh(saw(np.full(n,96.),sr)*1.4)*(.55+.45*sqr(np.full(n,24.),sr)); loops['growl']=nz(flt(np.tile(out_g,2),620,2.4,1)[n:],.42); y=sqr(np.full(n,880.),sr)*.5+sqr(np.full(n,1320.),sr)*.35; loops['tone']=nz(lp(np.tile(y,2),3600)[n:]*(.72+.28*np.sin(PI2*18*t)),.30)
def blip(fs,d=.07,g=.5,dec=22): o=[]; 
def seq(ns,g=.5): 
    s=sum(d for _,d in ns)+.25; x=np.zeros(int(s*sr)); p=0
    for f,d in ns: q=T(d+.2); y=(np.sin(PI2*f*q)+.35*np.sin(PI2*f*2*q)+.12*np.sin(PI2*f*3*q))*np.minimum(1,q*600)*np.exp(-q*17); k=int(p*sr); m=min(len(y),len(x)-k); x[k:k+m]+=y[:m]; p+=d
    return nz(x,g)
out['utick']=seq([(1320,.03)],.34); out['no']=seq([(220,.09),(175,.12)],.5); out['on']=seq([(660,.08),(990,.10)],.46); out['off']=seq([(990,.08),(620,.10)],.42); out['ready']=seq([(784,.08),(1175,.08),(1568,.14)],.42)
t=T(1.5); out['go']=nz(np.sin(PI2*np.cumsum(60+230*t**1.6)/sr)*np.minimum(1,t*4)*np.exp(-np.maximum(0,t-1.)*7)*.5+flt(N(1.5,150),300+2600*(t/1.5)**2,1.6,1)*np.minimum(1,t*2)*np.exp(-np.maximum(0,t-1.05)*8)*.5+(t<.25)*sum(np.sin(PI2*f*t)*np.exp(-t*40) for f in (190,430,880))*.8,.8)
t=T(1.1); out['spec']=nz(sat(np.sin(PI2*np.cumsum(38+210*np.exp(-t*6))/sr)*np.exp(-t*3.2)*1.4+sum(np.sin(PI2*f*t)*np.exp(-t*(5+i))*.18 for i,f in enumerate((587,880,1174,1760)))+hp(N(1.1,160),3000)*np.exp(-t*9)*.3,1.6),.8)
t=T(1.6); out['ghost']=nz(flt(N(1.6,170),400+5200*np.abs(np.sin(PI2*.31*t)),5.,1)*np.sin(np.pi*t/1.6)**.7*.9+sum(np.sin(PI2*f*(1+.02*np.sin(PI2*7*t))*t) for f in (311,466,622))*np.sin(np.pi*t/1.6)*.16,.72)
t=T(.8); out['scrape']=nz(sat(flt(N(.8,180),1500+900*np.sin(PI2*31*t)+500*np.sin(PI2*13*t),6.,1)*np.exp(-t*4)*1.2+lp(N(.8,181),260)*np.exp(-t*7)*2.4,2.4),.92)
t=T(5.2); x=lp(crack(5.2,260,.8,190,22,.2),420)*np.minimum(1,t*5)*(1+.9*np.interp(t,np.linspace(0,5.2,24),np.random.default_rng(4).uniform(-.8,1,24))); out['thunder']=nz(sat(x*np.minimum(1,(5.2-t)*.8),1.5),.8)
# all on one strip. loops get a little of their own beginning at the end and end at the front, so the join can be anywhere
m0=np.zeros(int(.08*sr)); m0[int(.02*sr):int(.02*sr)+40]=.95; J={}; X=[m0]; pos=.08; g=.06
for k,x in loops.items(): pad=int(.12*sr); y=np.concatenate([x[-pad:],x,x[:pad]]); J[k]=[round(pos+.12,5),round(len(x)/sr,6),1]; X+=[y,np.zeros(int(g*sr))]; pos+=len(y)/sr+int(g*sr)/sr
for k,x in out.items(): J[k]=[round(pos,5),round(len(x)/sr,5),0]; X+=[x,np.zeros(int(g*sr))]; pos+=len(x)/sr+int(g*sr)/sr
X=np.concatenate(X); sf.write('out/fx.wav',X.astype(np.float32),sr); json.dump(J,open('out/fx.json','w')); print(len(J),'sounds',round(len(X)/sr,1),'s'); print({k:v[1] for k,v in J.items()})
