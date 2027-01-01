# the skies of the four battlefields: which clouds hang in them, and where
def heaps(v=20.):
    T=[cut('tall_10',v,least=400),cut('heap_14',v,least=700),cut('broad_12',v,least=400),cut('broad_14',v,least=900),cut('giant_18',22.,least=1500)]
    for n,k in (('puffs_08',0),('puffs_09',0),('puffs_11',0),('puffs_11',1),('puffs_09',1)): T.append(cut(n,12.,k))
    return T
TALL,YOUNG,BROAD,WIDE,GIANT,SMALL=1,0,2,3,4,(5,6,7,8,9)
def canyon():
    def hang(g):
        r=g.r; f=1/math.sqrt(13.); d=(3*f,2*f); n=0
        # a few that tower over the rest, then streets of heaps that run towards the sun, then crumbs in between
        for x,z in ((14500,17000),(21500,21500),(33500,9500),(7000,31500),(37800,33800),(12500,6500),(26800,33600)): g.put(GIANT,x,z,2880+r.uniform(-30,40),r.uniform(.92,1.12))
        for s in range(9):
            o=s*LW/9/abs(d[1])*.55; t=r.uniform(0,2500)
            while t<LW*1.25:
                k=[TALL,YOUNG,BROAD,WIDE,BROAD,TALL][int(r.integers(6))]; p=r.uniform(-900,900); g.put(k,o+t*d[0]-p*d[1],t*d[1]+p*d[0]+s*1700,2880+r.uniform(-40,50),r.uniform(.68,1.12)); t+=r.uniform(3400,7200)
        for i in range(3000):
            if n>=78: break
            n+=g.put(SMALL[int(r.integers(5))],r.uniform(0,LW),r.uniform(0,LW),2890+r.uniform(-40,70),r.uniform(.85,1.7))
    build('canyon',13,214,heaps(),hang,paths=160,base=2900)
def rockies():
    h=np.fromfile(f'{H}/../land/out/rockies.f32','<f4').reshape(2048,2048); hi=nd.maximum_filter(h[::8,::8],7,mode='wrap'); av=nd.uniform_filter(h,64,mode='wrap')[::8,::8]
    def hang(g):
        r=g.r; n=0
        # banks that lean on the high country, white heaps above it
        g.put(WIDE,18800,19400,4060,1.12); g.put(TALL,20300,16300,4080,1.05)
        for i in range(6000):
            if n>=34: break
            x,z=r.uniform(0,LW,2); e=av[int(z/LW*256)%256,int(x/LW*256)%256]
            if e<3380: continue
            k=[BROAD,WIDE,SMALL[0],SMALL[2]][int(r.integers(4))]; n+=g.put(k,x,z,float(np.clip(e+r.uniform(-60,180),3380,3900)),r.uniform(.55,.95),None if k>4 else r.uniform(.30,.46))
        n=0
        for i in range(4000):
            if n>=30: break
            n+=g.put([TALL,YOUNG,BROAD,WIDE,YOUNG][int(r.integers(5))],*r.uniform(0,LW,2),4080+r.uniform(-50,70),r.uniform(.60,1.0),gap=640)
        n=0
        for i in range(2500):
            if n>=70: break
            n+=g.put(SMALL[int(r.integers(5))],*r.uniform(0,LW,2),4090+r.uniform(-50,90),r.uniform(.85,1.6))
    build('rockies',33,48,heaps()[:4]+heaps()[5:],lambda g:hang(Shift(g)),paths=160,base=4080)
# the same numbers for a list without the giant
class Shift:
    def __init__(s,g): s.g=g; s.r=g.r
    def put(s,t,*a,**k): return s.g.put(t-1 if t>4 else t,*a,**k)
def redrock():
    S0,S1=10,11
    def hang(g):
        r=g.r; g.put(S0,9400,21200,2830,.96); g.put(S1,29800,35000,2850,.80)
        # younger towers in a line behind each storm, lower and lower
        for x,z,a,k in ((9400,21200,5.2+math.pi,(GIANT,GIANT,WIDE,TALL,BROAD,YOUNG)),(29800,35000,5.2+math.pi+.5,(GIANT,TALL,WIDE,YOUNG))):
            d=5600.
            for i,t in enumerate(k): q=a+r.uniform(-.25,.25); g.put(t,x+math.cos(q)*d,z+math.sin(q)*d,2870+r.uniform(-30,40),r.uniform(1.0,1.2)*(1-.05*i)); d+=r.uniform(2300,3200)
        n=0
        for i in range(5000):
            if n>=44: break
            n+=g.put([TALL,YOUNG,BROAD,WIDE,BROAD][int(r.integers(5))],*r.uniform(0,LW,2),2890+r.uniform(-50,70),r.uniform(.65,1.15),gap=640)
        n=0
        for i in range(2500):
            if n>=60: break
            n+=g.put(SMALL[int(r.integers(5))],*r.uniform(0,LW,2),2900+r.uniform(-50,80),r.uniform(.85,1.7))
    build('redrock',27,200,heaps()+[cut('storm_30',64.,least=2000),cut('storm_27',68.,least=2000)],hang,paths=160,base=2880)
def slick():
    # rafts broken out of a high sheet, lit from below by a sun that has only just come up
    T=[cut('sheet_09',24.,hi=.34,mask=(1250,1200,2350,1900,1),least=260),cut('sheet_09',24.,hi=.34,mask=(3900,1500,2000,2350,2),least=260),cut('sheet_09',24.,hi=.34,mask=(1500,3900,2250,2000,3),least=260),cut('sheet_09',24.,hi=.34,mask=(3800,4000,1500,1700,4),least=260),cut('sheet_06',24.,hi=.34,mask=(2600,2500,1900,1500,5),least=260)]
    def hang(g):
        r=g.r; n=0; g.put(0,19900,19000,2520,1.15)
        for i in range(9000):
            if n>=52: break
            x,z=r.uniform(0,LW,2); u=(x*2+z*5)/LW; u-=math.floor(u)
            if r.uniform()>.12+1.1*(.5+.5*math.cos(u*2*math.pi))**1.5: continue
            n+=g.put(int(r.integers(5)),x,z,2500+r.uniform(-50,70),r.uniform(.72,1.25))
    build('slick',6.5,158,T,hang,paths=160,base=2480)
WORLDS.update(canyon=canyon,rockies=rockies,redrock=redrock,slick=slick)
