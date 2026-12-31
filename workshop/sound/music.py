import sys; from kit import *; import soundfile as sf
# ------------------------------------------------------------------ fight: 138 beats a minute, D, dark and mechanical
def fight(bpm=138,bars=32,root=38,ace=False,name='fight'):
    b=60/bpm; s16=b/4; bar=4*b; total=bars*bar; D=Mix(total); B=Mix(total); H=Mix(total); W=Mix(total); K=[]; r=np.random.default_rng(5 if not ace else 9)
    Kk,Sn,Hc,Ho=kick(1.1),[snare(i) for i in range(3)],[hat(False,i) for i in range(4)],[hat(True,i) for i in range(2)]; Cl=[clank(i) for i in range(4)]
    # ---- drums
    pk=['x...x...x...x...','x...x..xx...x.x.','x...x...x..xx...','x..xx...x...x.xx'] if not ace else ['x.x.x...x.x.x..x','x...x.xxx...x.x.','x.x.x...x..xx.x.','xx.xx...x.xxx.xx']
    ps=['....x.......x...','....x.......x..o','....x.......x...','....x..o....x.oo'] if not ace else ['....x..o....x...','....x....o..x..o','....x..o....x...','....x.o.x...x.xx']
    quiet=(16,20)
    for n in range(bars):
        t0=n*bar; q=n%4; low=quiet[0]<=n<quiet[1]
        for i in range(16):
            t=t0+i*s16; 
            if not low or (i==0 and n%2==0):
                if pk[q][i]=='x': D.put(Kk,t,1.0); K.append(t)
            if not low:
                if ps[q][i]=='x': D.put(Sn[n%3],t,.80,.03)
                if ps[q][i]=='o': D.put(Sn[1]*.4,t,.55,-.2)
            sw=.0 if i%2==0 else s16*.06; ac=(.9,.35,.6,.42)[i%4]*(.9+.2*r.random())
            if n>=4 or i%2==0: H.put(Hc[(i+n)%4],t+sw,ac*(.30 if low else .42),(-.35,.3,.1,-.15)[i%4])
            if i%4==2 and not low and n>=8: H.put(Ho[n%2],t,.30,.2)
        if q==3 and not low: 
            for j,c in enumerate((10,13,14)): H.put(Cl[(j+n)%4],t0+c*s16,.34,(-.5,.5,.1)[j])
        if n%8==0: D.put(boom(),t0,.62); H.put(verb(fall(1.6),2.2,7000),t0,.34)
        if n%8==7: H.put(riser(bar*(1 if n!=19 else 1)),t0,.32)
    H.put(riser(bar*4,180,11000),quiet[0]*bar,.30)
    # ---- the machine underneath: sixteenth notes, each a small bite
    P=[[0,0,None,0,0,None,0,12,None,0,0,None,3,None,1,None],[0,0,None,0,0,None,0,12,None,0,0,None,-2,None,1,0],[0,0,None,0,0,None,0,12,None,0,5,None,3,None,1,None],[8,8,None,8,7,None,7,None,3,3,None,3,1,None,1,1]]
    if ace: P=[[0,12,0,0,None,0,12,0,1,None,0,12,0,None,3,1],[0,12,0,0,None,0,12,0,-1,None,0,12,0,None,6,5],[0,12,0,0,None,0,12,0,1,None,0,12,0,3,None,5],[8,20,8,8,None,8,7,19,6,None,6,18,5,3,1,0]]
    L=int(s16*sr*1.02)
    for n in range(bars):
        low=quiet[0]<=n<quiet[1]; op=.55+.45*np.sin(n/bars*PI2*2-1.2)+(.5 if n>=20 else 0)+(.35 if 8<=n<16 else 0)
        for i,m in enumerate(P[n%4]):
            if m is None: continue
            f=hz(root+m-12); t=T(s16*1.02); ff=np.full(len(t),f); x=saw(ff,sr,.1)*.6+saw(ff*1.007,sr,.6)*.5+sqr(ff*.5,sr,.3)*.55; ac=1.25 if i%4==0 else .9 if i%2==0 else .75; cut=(130+(900 if low else 2300)*op*ac*np.exp(-t*(26 if not ace else 20))+f*2); x=flt(sat(x,1.6),cut,2.6,0); x=sat(x*(1-np.exp(-t*900))*np.exp(-t*3.4)*np.minimum(1,(t[-1]-t)*260),2.6 if not low else 1.3)
            hi=hp(x,190); B.put(np.stack([np.roll(hi,0),np.roll(hi,int(.0085*sr))]),n*bar+i*s16,.50*ac); B.put(lp(x,190),n*bar+i*s16,.95*ac)
    # ---- a wall of detuned saws that breathes
    prog=[0,0,-4,1] if not ace else [0,1,-2,-4]
    for k in range(bars//4):
        for q,m in enumerate(prog):
            n=k*4+q; low=quiet[0]<=n<quiet[1]; t=T(bar+.3); e=np.minimum(1,t*5)*np.minimum(1,(t[-1]-t)*3.3); ch=[0,7,12] if not ace else [0,6,12]
            for c in range(2):
                x=sum(saw(np.full(len(t),hz(root+12+m+iv)*(1+(c-.5)*.006+.0035*np.sin(j*2.1))),sr,(j*.37+c*.21)%1) for j,iv in enumerate(ch*2)); lfo=.5+.5*np.sin(PI2*t/(b*(1.5 if not ace else .75))+c*.5); x=flt(x*.16,260+(700 if not low else 1500)*lfo*(.5+.5*(n%8)/8)+(500 if n>=20 else 0),1.8,0)*e; y=np.zeros((2,len(x))); y[c]=x; W.put(y,n*bar,.62 if not low else .95)
    # ---- the voice over the top
    mot=[(0,24,3),(3,27,3),(6,25,2),(8,24,5),(14,19,2),(16,24,3),(19,27,3),(22,29,2),(24,32,3),(27,31,2),(29,27,1.5),(30.5,25,1.5)] if not ace else [(0,24,2),(2,25,2),(4,24,2),(6,31,4),(10,30,2),(12,27,2),(14,25,2),(16,24,2),(18,25,2),(20,27,2),(22,36,5),(27,34,1.5),(28.5,33,1.5),(30,30,2)]
    lead=np.zeros((2,W.b.shape[1])); M=Mix(total)
    for st in ((8,12,24,28) if not ace else (4,12,20,24,28)):
        pf=None
        for j,(p,m,d) in enumerate(mot):
            f1=hz(root+m-(0 if not ace else 0)); t=T(d*s16*.98); f=f1*np.ones(len(t)); 
            if pf: f=f1*(pf/f1)**np.exp(-t*42)
            pf=f1; f*=1+.006*np.sin(PI2*5.6*t)*np.minimum(1,t*4); x=sqr(f,sr,.2,.34)*.5+saw(f*1.005,sr,.4)*.5+saw(f*.4985,sr,.1)*.35; x=flt(sat(x,2.4),900+3200*np.exp(-t*5)+f*1.5,1.5,0); x=x*np.minimum(1,t*260)*np.minimum(1,(t[-1]-t)*90)*np.exp(-t*.9); M.put(sat(x,1.8),st*bar+p*s16,.30,.0)
            if st>=24: x2=sqr(f*2,sr,.3,.25)*np.minimum(1,t*200)*np.minimum(1,(t[-1]-t)*90); M.put(flt(x2,2600,1.2,0),st*bar+p*s16,.07,.4)
    m=M.b; dl=int(b*.75*sr); e=np.zeros_like(m)
    for i,g in ((1,.36),(2,.20),(3,.10)): e[:,dl*i:]+=np.roll(m,i%2,axis=0)[:,:-dl*i]*g
    M.b=m+e+verb(m*.5,1.9,5200)[:,:m.shape[1]]*.55
    # ---- great metal chords at the turns
    X=Mix(total)
    for n in ([0,8,20,24] if not ace else [0,4,8,12,20,24,28]):
        t=T(bar*1.6); x=sum(saw(np.full(len(t),hz(root-12+iv)*(1+.004*j)),sr,j*.21) for j,iv in enumerate((0,.05,7,12,13 if not ace else 18))); x=flt(sat(x*.4,2.6),200+3400*np.exp(-t*2.2)*np.minimum(1,t*14),1.3,0)*np.exp(-t*1.5)*np.minimum(1,t*60); X.put(verb(x,2.4,3800),n*bar,.30); X.put(x,n*bar,.34)
    if ace: # voices without words, half a tone from comfort
        for n in range(bars):
            if quiet[0]<=n<quiet[1] or n%8>=4:
                t=T(bar+.4); e=np.minimum(1,t*3)*np.minimum(1,(t[-1]-t)*2.6); f0=hz(root+24+prog[n%4]); y=np.zeros((2,len(t)))
                for c in range(2): g=sum(saw(f0*2**(iv/12)*(1+.004*np.sin(PI2*(4.8+.3*j)*t+j+c*2)),sr,(.13*j+.4*c)%1) for j,iv in enumerate((0,.06,7,12))); y[c]=(bp(g,650,900,1)+bp(g,1000,1350,1)*.7+bp(g,2500,3100,1)*.25)*e
                W.put(verb(y*.12,2.2,5000)[:,:len(t)+sr],n*bar,.62)
    g=duck(D.L,K,.72,.15); mix=D.loop()*.98+H.loop()*(.55+.45*g)*.9+(B.loop()*.88+W.loop()*.75+X.loop()*.9)*g+M.loop()*(.45+.55*g)*.98
    mix=np.stack([hp(c,38)+hp(c,420)*.42 for c in mix]); out=master(mix,1.15 if not ace else 1.25); return out
# ------------------------------------------------------------------ cruise: the same machine, idling
def cruise(bpm=138,bars=16,root=38):
    b=60/bpm; s16=b/4; bar=4*b; total=bars*bar; D=Mix(total);B=Mix(total);W=Mix(total); K=[]
    for n in range(bars):
        for i in (0,8): D.put(kick(.7,.5),n*bar+i*s16,.52); K.append(n*bar+i*s16)
        for i in range(0,16,2): D.put(hat(False,i%4),n*bar+i*s16,.42*(1.4 if i%4==2 else .8),.3 if i%4 else -.3)
        for i,m in enumerate([0,None,0,None,None,0,None,12,0,None,0,None,None,3,None,1]):
            if m is None: continue
            t=T(s16*1.4); f=np.full(len(t),hz(root+m-12)); x=flt(saw(f,sr)*.7+sqr(f*.5,sr,.3)*.6,160+520*(1+.6*np.sin(n/bars*PI2))*np.exp(-t*20)+90,2.4,0)*np.exp(-t*6)*np.minimum(1,(t[-1]-t)*200); B.put(sat(x,1.8),n*bar+i*s16,.7)
    for n in range(0,bars,4):
        for q,m in enumerate((0,-4)):
            t=T(bar*2+1.5); e=np.minimum(1,t*.8)*np.minimum(1,(t[-1]-t)*.8); y=np.zeros((2,len(t)))
            for c in range(2): y[c]=flt(sum(saw(np.full(len(t),hz(root+24+m+iv)*(1+.003*j*(1 if c else -1))),sr,(j*.31+c*.5)%1) for j,iv in enumerate((0,3,7,10,14)))*.10,500+500*np.sin(PI2*t/(bar*2)+c)**2,1.,0)*e
            W.put(y,(n+q*2)*bar,.8)
    g=duck(D.L,K,.5,.2); mix=D.loop()*.9+B.loop()*g*.9+W.loop()*g*1.1; return master(np.stack([hp(c,38)+hp(c,500)*.7 for c in mix]),1.1)*.8
# ------------------------------------------------------------------ menu: evening over the rim. a slide guitar's worth of air, long chords, a slow heart
def menu(bpm=76,bars=16,root=38):
    b=60/bpm; bar=4*b; total=bars*bar; P=Mix(total,8);G=Mix(total,8);D=Mix(total,8); ch=[(0,7,12,15,22),(-4,3,8,12,19),(3,10,15,19,26),(-2,5,10,14,21)]
    for n in range(bars//2):
        c0=ch[n%4]; t=T(bar*2+3); e=np.minimum(1,t/2.2)*np.minimum(1,(t[-1]-t)/2.8); y=np.zeros((2,len(t)))
        for c in range(2):
            for j,iv in enumerate(c0): f=hz(root+12+iv); v=saw(np.full(len(t),f*(1.0025 if (j+c)%2 else .9975)),sr,(j*.27+c*.4)%1)*.5+np.sin(PI2*f*t+j)*.6; y[c]+=v*(.12 if j else .16)
            y[c]=flt(y[c],420+520*(.5+.5*np.sin(PI2*t/(bar*2)+c*.8-1.2)),.9,0)*e
        P.put(y,n*2*bar,.9); s=np.sin(PI2*hz(root-12+c0[0])*t)*e*.30; P.put(s,n*2*bar,.8)
    mel=[(0,74,3),(3,77,1),(4,76.5,.5),(4.5,74,2.5),(8,72,2),(10,70,2),(12,69,3.5),(16,70,2),(18,74,2),(20,72,1),(21,70,1),(22,69,2),(24,67,2),(26,69,1),(27,70,1),(28,69,3.5)]
    for rep in (0,32):
        for i,(p,m,d) in enumerate(mel):
            if rep==0 and p>=24: continue
            x=ks(hz(m-12),d*b*2.2,.42,seed=i+rep,pick=.17); t=np.arange(len(x))/sr; x=x*np.exp(-t*.7); x=np.interp(np.arange(len(x))+np.sin(PI2*4.6*t)*np.minimum(1,t*1.2)*3.2,np.arange(len(x)),x); G.put(x,(rep+p)*b+.012,.34,.16)
            if i%3==0: G.put(ks(hz(m-24),3.5,.3,seed=60+i),(rep+p)*b,.20,-.3)
    for n in range(bars*2):
        for i,g in ((0,1.),(1.5,.5)): t=T(.5); D.put(np.sin(PI2*np.cumsum(42+38*np.exp(-t*26))/sr)*np.exp(-t*7.5),n*2*b+i*b*.5,.46*g if n>=4 else .30*g)
        if n>=8: D.put(hat(False,n%4),n*2*b+b,.10,.4); D.put(hat(False,2),n*2*b+b*1.5,.05,-.4)
    g=G.b; dl=int(b*.75*sr); e=np.zeros_like(g)
    for i,a in ((1,.42),(2,.26),(3,.15),(4,.08)): e[:,dl*i:]+=np.roll(g,i%2,axis=0)[:,:-dl*i]*a
    G.b=g+lp(e,2600)+verb(g,4.5,4200)[:,:g.shape[1]]*.85; Lq=P.L; tq=np.arange(Lq)/sr; wind=np.stack([flt(np.random.default_rng(90+c).normal(size=Lq),380+240*np.sin(PI2*tq/total*3+c),1.6,1) for c in range(2)])*.018
    mix=P.loop()*.80+G.loop()*1.15+D.loop()*.75+wind; return master(np.stack([hp(c,34)+hp(c,1100)*.8 for c in mix]),1.0)*.85
def ending(): # the ace is down
    b=60/92; M=Mix(8.5,3); ch=[(0,7,12,16,19,24),(5,12,17,21,24,29),(0,7,12,16,19,28)]
    for i,(p,c0) in enumerate(((0,ch[0]),(2,ch[1]),(4,ch[2]))):
        d=(2,2,6)[i]*b+.6; t=T(d); e=np.minimum(1,t*30)*np.exp(-t*(.55 if i==2 else .9))*np.minimum(1,(t[-1]-t)*4); y=np.zeros((2,len(t)))
        for c in range(2): y[c]=flt(sum(saw(np.full(len(t),hz(38+iv)*(1+.003*(j-2)*(1 if c else -1))),sr,(j*.3+c*.45)%1) for j,iv in enumerate(c0))*.13,700+4200*np.exp(-t*1.6),1.,0)*e
        M.put(y,p*b,.9); M.put(boom(2.4),p*b,.6); M.put(snare(0),p*b,.35)
    M.b=M.b+verb(M.b*.5,3.5,6000)[:,:M.b.shape[1]]*.5; x=M.b[:,:int(8.4*sr)]; x[:,-sr*2:]*=np.linspace(1,0,sr*2); return master(x,1.1)
def lost(): t=T(5.5); y=sum(flt(saw(hz(26+iv)*2**(-t*.12),sr,iv*.03%1),900*np.exp(-t*.9)+80,1.4,0) for iv in (0,.1,6,12,13))*.2*np.exp(-t*.7); M=Mix(5.5,2); M.put(verb(y,3,3000),0,.8); M.put(y,0,.6); M.put(boom(3.5),0,1.); x=M.b[:,:int(5.5*sr)]; x[:,-sr:]*=np.linspace(1,0,sr); return master(x,1.1)*.9
def save(n,x,loop=True):
    if loop: x=np.concatenate([x,x[:,:int(.6*sr)]],1) # a little of the beginning again, so that the join can be laid anywhere
    sf.write(f'out/{n}.wav',x.T.astype(np.float32),sr); print(n,round(x.shape[1]/sr,2),'s rms %.3f'%np.sqrt((x**2).mean()))
if __name__=='__main__':
    w=sys.argv[1:] or ['fight','ace','cruise','menu','end','lost']; J={}
    if 'fight' in w: save('fight',fight())
    if 'ace' in w: save('ace',fight(152,32,39,True))
    if 'cruise' in w: save('cruise',cruise())
    if 'menu' in w: save('menu',menu())
    if 'end' in w: save('end',ending(),False)
    if 'lost' in w: save('lost',lost(),False)
