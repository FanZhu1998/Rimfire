# Rimfire's effects
from efx import *
# ---- the plume of one engine at full burn. one metre is the nozzle's radius, y points out of the back
VIOLET=dict(sheath=[(0,(110,120,255)),(.18,(112,84,255)),(.42,(200,80,214)),(.70,(255,104,72)),(1,(255,74,14))],thread=[(0,(90,140,255)),(.35,(120,90,255)),(.65,(255,90,140)),(1,(255,130,40))],core=(96,130,255),cell=(255,206,176),throat=(255,170,110))
GOLD=dict(sheath=[(0,(255,170,110)),(.16,(255,150,80)),(.45,(255,122,40)),(.75,(255,92,22)),(1,(220,50,10))],thread=[(0,(150,150,255)),(.25,(255,190,120)),(.6,(255,140,50)),(1,(255,96,20))],core=(255,168,96),cell=(255,224,176),throat=(255,184,96))
def plume(name,C0):
    W=[]
    for i in range(4): W.append(node(f'wisp{i}',life=(.20,.38),n='inf',every=(.026,.040),delay=i*.007,pos=((-.5,.5),(.2,2.),(-.5,.5)),vel=((-1.6,1.6),(24,44),(-1.6,1.6)),scale=('box',((.8,1.2),(4,6),1),((1.8,3.4),(10,17),1),'out',False),bill='y',uv=C['wisp'][i],glow=.66,color_=('over',C0['sheath'],[(0,0),(.12,.55),(.45,1),(1,0)]),turn='always'))
    for i in range(2): W.append(node(f'thread{i}',life=(.12,.28),n='inf',every=(.020,.036),pos=((-.55,.55),(.2,3.4),(-.55,.55)),vel=((-2.8,2.8),(34,60),(-2.8,2.8)),scale=('box',((.4,.8),(4,6),1),((.9,1.9),(11,19),1),'out',False),bill='y',uv=C['fil'][i],glow=1.9,color_=('over',C0['thread'],[(0,0),(.16,1),(1,0)])))
    W.append(node('core',life=.12,n='inf',every=.04,scale=('box',(1.2,12,1),(1.1,13.5,1)),pos=(0,5.8,0),bill='y',uv=C['beam'],glow=.75,color_=C0['core'],fade=(.04,.06)))
    # shock diamonds stand still in the stream
    for i in range(8): k=.82**i; W.append(node(f'cell{i}',life=(.05,.10),n='inf',every=.028,pos=(0,(1.0+i*1.85-.05,1.0+i*1.85+.05),0),scale=('anybox',((.9*k,1.15*k),(1.15,1.5),1)),bill='y',uv=C['diamond'],glow=4.4*k*k,color_=C0['cell'],fade=(.02,.04)))
    W.append(node('throat',life=.1,n='inf',every=.03,pos=(0,.1,0),scale=('any',(2.3,2.7)),uv=C['glow'],glow=1.2,color_=C0['throat'],fade=(.03,.05)))
    W.append(node('sparks',life=(.14,.46),n='inf',every=(.004,.010),gen=('circle',(.45,1.0)),vel=((-3.5,3.5),(24,66),(-3.5,3.5)),force=[('turb',1.8,2.5)],scale=('box',((.08,.18),(.9,2.3),1),((.02,.06),(.3,.9),1)),bill='y',uv=(768,512,128,-512),glow=16,color_=('any',(255,210,150),(255,120,50)),fade=(.02,.14)))
    W.append(node('embers',life=(.28,.8),n='inf',every=(.005,.012),gen=('circle',(.3,1.15)),vel=((-4.5,4.5),(14,44),(-4.5,4.5)),force=[('turb',4.5,1.6,2)],scale=('to',(.09,.21),(.02,.04),'in'),uv=C['dot'],glow=14,color_=('over',[(0,(255,236,220)),(.3,(255,186,110)),(.7,(255,96,50)),(1,(200,60,90))],[(0,1),(.6,1),(1,0)])))
    return project(name,*W)
# ---- the same engine without afterburner: a short blue breath with a warm heart
def dry():
    W=[]; blue=('over',[(0,(255,190,140)),(.2,(150,170,255)),(.6,(110,110,255)),(1,(150,70,200))],[(0,0),(.15,1),(1,0)])
    for i in range(2): W.append(node(f'breath{i}',life=(.12,.2),n='inf',every=(.03,.05),delay=i*.01,pos=((-.3,.3),(0,.4),(-.3,.3)),vel=((-.8,.8),(16,26),(-.8,.8)),scale=('box',((.9,1.3),(2.5,3.5),1),((1.3,1.9),(5,8),1),'out',False),bill='y',uv=C['wisp'][i+1],glow=.6,color_=blue))
    W.append(node('heart',life=.1,n='inf',every=.034,pos=(0,1.7,0),scale=('box',(1.25,4.2,1),(1.1,5,1)),bill='y',uv=C['beam'],glow=.8,color_=(255,176,130),fade=(.03,.05)))
    for i in range(3): k=.75**i; W.append(node(f'cell{i}',life=(.05,.09),n='inf',every=.03,pos=(0,(.8+i*1.3-.04,.8+i*1.3+.04),0),scale=('anybox',((.6*k,.75*k),(.8,1.),1)),bill='y',uv=C['diamond'],glow=1.6*k,color_=(200,205,255),fade=(.02,.04)))
    W.append(node('mouth',life=.1,n='inf',every=.034,pos=(0,.05,0),scale=('any',(2.,2.3)),uv=C['glow'],glow=.9,color_=(255,140,80),fade=(.03,.05)))
    W.append(node('glint',life=(.1,.25),n='inf',every=(.03,.08),gen=('circle',(.3,.9)),vel=((-2,2),(18,40),(-2,2)),force=[('turb',2.,1.6,2)],scale=('to',(.05,.11),(.01,.02),'in'),uv=C['dot'],glow=12,color_=('any',(255,190,130),(170,190,255)),fade=(0,.1)))
    return project('dry',*W)
# ---- afterburner lights: a ring of fire runs back, sparks burst out. same size and way as the plume
def kick():
    return project('kick',
        node('flash',life=.16,pos=(0,1,0),scale=('to',9,16,'out'),uv=C['glow'],glow=5,color_=('over',[(0,(255,240,220)),(.5,(255,170,110)),(1,(190,80,220))],[(0,1),(1,0)])),
        node('ring',life=.34,n=3,every=.05,pos=(0,.6,0),vel=(0,30,0),scale=('to',1.6,(6.5,8.5),'out'),bill='fixed',rot=('spin',(90,0,0)),uv=C['ring'],glow=6,color_=('over',[(0,(255,226,190)),(.4,(255,150,90)),(1,(150,70,230))],[(0,1),(1,0)])),
        node('sparks',life=(.2,.55),n=70,every=.0016,gen=('circle',(.4,1.0)),vel=((-9,9),(20,80),(-9,9)),force=[('drag',.4),('turb',2.5,2.5)],scale=('box',((.10,.2),(1.2,3.),1),((.02,.05),(.4,1.),1)),bill='y',uv=(768,512,128,-512),glow=16,color_=('any',(255,216,150),(255,120,60)),fade=(0,.2)))
# ---- a missile's motor. metres, y points out of the back
def motor(name,big):
    k=1.5 if big else 1.; hot=(190,205,255) if big else (255,214,160); tail=(110,110,255) if big else (255,120,40); W=[]
    W.append(node('glow',life=.09,n='inf',every=.03,scale=('any',(2.0*k,2.8*k)),uv=C['glow'],glow=3.2,color_=tail,fade=(.03,.04)))
    W.append(node('heart',life=.07,n='inf',every=.024,pos=(0,.2,0),scale=('any',(.9*k,1.3*k)),uv=C['core'],glow=16,color_=hot,fade=(.02,.03)))
    W.append(node('star',life=.06,n='inf',every=.03,rot=('spin',(0,0,(-8,8))),scale=('any',(4.5*k,7*k)),uv=C['star'],glow=6,color_=hot,fade=(.02,.03)))
    for i in range(2): W.append(node(f'tongue{i}',life=(.06,.12),n='inf',every=.018,delay=i*.009,pos=(0,.1,0),vel=((-1,1),(20,34),(-1,1)),scale=('box',((.28*k,.4*k),(1.8*k,2.6*k),1),((.5*k,.8*k),(4*k,6*k),1),'out'),bill='y',uv=C['wisp'][i*2],glow=6,color_=('over',[(0,hot),(.4,tail),(1,(255,70,20) if not big else (190,60,255))],[(0,1),(1,0)])))
    W.append(node('beam',life=.06,n='inf',every=.02,pos=(0,1.7*k,0),scale=('anybox',((.30*k,.38*k),(3.4*k,4.2*k),1)),bill='y',uv=C['beam'],glow=7,color_=hot,fade=(.02,.03)))
    W.append(node('sparks',life=(.12,.45),n='inf',every=(.004,.012),gen=('circle',(.02,.12)),vel=((-7,7),(22,70),(-7,7)),force=[('turb',2.,2.)],scale=('box',((.05,.1),(.7,1.8),1),((.01,.03),(.2,.6),1)),bill='y',uv=(768,512,128,-512),glow=16,color_=('any',hot,tail),fade=(0,.15)))
    if big: 
        for i in range(2): W.append(node(f'coil{i}',life=.5,n='inf',every=.010,bind='always',gen=None,rot=('spin',(0,(-180,180),0)),pos=((-.9,.9),(.2,1.),(-.9,.9)),vel=(0,26,0),force=[('vortex',18.)],scale=('to',(.16,.3),.02,'in'),uv=C['dot'],glow=16,color_=('over',[(0,(255,255,255)),(.3,(130,160,255)),(1,(170,60,255))],[(0,1),(1,0)])))
    return project(name,*W)
def light(): # a motor catching fire
    return project('light',
        node('flash',life=.14,scale=('to',7,13,'out'),uv=C['glow'],glow=8,color_=('over',[(0,(255,244,226)),(1,(255,130,50))],[(0,1),(1,0)])),
        node('burst',life=.12,rot=('spin',(0,0,(-180,180))),scale=('to',6,11,'out'),uv=C['burst'],glow=12,color_=(255,214,160),fade=(0,.09)),
        node('sparks',life=(.2,.6),n=46,every=.0012,gen=('circle',(.02,.3)),vel=((-16,16),(10,80),(-16,16)),force=[('drag',.6),('turb',2.5,2.5)],scale=('box',((.07,.14),(1.,2.4),1),((.01,.04),(.3,.8),1)),bill='y',uv=(768,512,128,-512),glow=16,color_=('any',(255,220,160),(255,120,50)),fade=(0,.2)))
# ---- something blows up in the air. k metres across the fireball
SPARK=('over',[(0,(255,250,235)),(.18,(255,214,140)),(.5,(255,140,50)),(.85,(255,70,20)),(1,(160,30,10))],[(0,1),(.7,1),(1,0)])
def burst(name,R,big,ground=False):
    up=(8,88) if ground else (-180,180); W=[]; s=R/24.
    def out(r,kind='ball'): return ('ball',r,(-86,86) if ground else (-180,180),(-180,180))
    W.append(node('flash',life=.11+.03*big,scale=('to',R*2.6,R*4.2,'out'),uv=C['glow'],glow=16,color_=('over',[(0,(255,250,240)),(.4,(255,220,170)),(1,(255,120,50))],[(0,1),(.3,.8),(1,0)])))
    W.append(node('star',life=.16+.06*big,rot=('spin',(0,0,(-20,20))),scale=('to',R*3.4,R*5.0,'out'),uv=C['star'],glow=16,color_=(255,226,180),fade=(0,.12)))
    W.append(node('spikes',life=.2,n=2,every=.02,rot=('spin',(0,0,(-180,180)),(0,0,(-60,60))),scale=('to',R*1.4,(R*2.6,R*3.4),'out'),uv=C['burst'],glow=14,color_=('over',[(0,(255,240,214)),(.5,(255,170,80)),(1,(255,90,30))],[(0,1),(1,0)])))
    if not ground: W.append(node('shock',life=.30,scale=('to',R*.6,R*6.,'out'),uv=C['ring'],glow=.6,color_=('over',[(0,(255,232,214)),(1,(214,206,220))],[(0,.9),(.35,.3),(1,0)])))
    else: W.append(node('shock',life=.5,pos=(0,1.2,0),scale=('to',R*.5,R*7,'out'),bill='fixed',rot=('spin',(90,0,0)),uv=C['ring'],glow=1.4,color_=('over',[(0,(255,220,180)),(1,(255,170,110))],[(0,.9),(.5,.4),(1,0)])))
    # tongues of fire that show through the smoke
    W.append(node('fire',life=(.22,.5+.15*big),n=9+3*big,every=.012,gen=out((R*.05,R*.28)),vel=(0,(R*.3,R*.8),0),force=[('drag',3.)],turn='free',scale=('to',(R*.3,R*.42),(R*.6,R*.95),'out'),uv=C['puff'],glow=2.0,color_=('over',[(0,(255,226,170)),(.2,(255,176,84)),(.55,(255,104,30)),(1,(180,34,8))],[(0,0),(.08,1),(.5,.6),(1,0)])))
    # streamers: burning pieces that fly out and draw a line of fire behind them
    tail=lambda q: ('over',[(0,(255,238,196)),(.10,(255,190,92)),(.34,(255,108,30)),(.8,(190,40,10)),(1,(90,14,4))],[(0,q),(.35,q*.8),(1,0)])
    kid=node('line',life=(.55,.75),n='inf',every=.0167,bind='born',vel=((-.35,.35),(0,1.2),(-.35,.35)),force=[('turb',.5,9.)],kind='track',draw=(.5*s,1.35*s,.25*s),split=2,uv=(0,632,256,16),glow=6.5,color_=tail(1))
    bits=node('bits',life=(.3,.8),n='inf',every=(.02,.04),bind='born',vel=((-9,9),)*3,force=[('turb',2.,5.),('grav',12)],scale=('to',(.4*s,.9*s),.05,'in'),uv=C['dot'],glow=15,color_=SPARK)
    W.append(node('streamer',life=(.7,1.5+.5*big),n=9+4*big,every=.001,gen=out((R*.05,R*.15)),vel=(0,(R*1.8,R*6.2),0),force=[('drag',1.5),('grav',26)],scale=('to',(1.1*s,1.9*s),(.5*s,.8*s)),uv=C['core'],glow=16,color_=SPARK,kids=(kid,bits)))
    W.append(node('sparks',life=(.5,1.5+.6*big),n=70+60*big,every=.0007,gen=out((R*.05,R*.3)),vel=(0,(R*2.,R*10.),0),force=[('drag',1.9),('grav',18),('turb',3.,9.)],scale=('box',((.35*s,.8*s),(5*s,12*s),1),((.05*s,.16*s),(1.2*s,2.6*s),1),'out'),bill='flight',uv=C['streak'],glow=16,color_=SPARK))
    W.append(node('embers',life=(1.2,3.2+big),n=50+40*big,every=.004,gen=out((R*.1,R*.7)),vel=(0,(R*.2,R*1.6),0),force=[('drag',1.1),('turb',9.,11.,3),('grav',2.)],scale=('to',(.35*s,.8*s),(.05*s,.12*s),'in'),uv=C['dot'],glow=15,color_=('over',[(0,(255,240,210)),(.2,(255,180,90)),(.6,(255,96,30)),(1,(150,24,8))],[(0,1),(.5,.9),(1,0)])))
    W.append(node('glitter',life=(.6,1.8),n=16+14*big,every=.03,delay=.12,gen=out((R*.4,R*1.5)),vel=(0,(1,9),0),rot=('spin',(0,0,(-90,90)),(0,0,(-90,90))),scale=('to',(1.6*s,3.4*s),.1,'in'),uv=C['star'],glow=16,color_=('any',(255,236,200),(255,170,90)),fade=(.05,.3)))
    return project(name,*W)
# ---- shells strike metal
def hit(): return project('hit',
        node('flash',life=.08,scale=('to',2.6,4.4,'out'),uv=C['glow'],glow=12,color_=(255,214,150),fade=(0,.06)),
        node('star',life=.09,rot=('spin',(0,0,(-45,45))),scale=('to',3,6,'out'),uv=C['star'],glow=16,color_=(255,230,190),fade=(0,.07)),
        node('sparks',life=(.15,.5),n=22,every=.001,gen=('ball',(.1,.4)),vel=(0,(12,70),0),force=[('drag',2.),('grav',16)],scale=('box',((.05,.12),(1.,2.6),1),((.01,.03),(.2,.6),1)),bill='flight',uv=C['streak'],glow=16,color_=SPARK))
# ---- the cannon speaks. y is the way it fires
def muzzle(): return project('muzzle',
        node('flash',life=(.04,.06),scale=('any',(1.2,1.9)),uv=C['glow'],glow=9,color_=(255,200,120),fade=(0,.03)),
        node('tongue',life=.05,pos=(0,.9,0),scale=('anybox',((.5,.8),(2.2,3.4),1)),bill='y',uv=C['fil'][0],glow=16,color_=(255,214,150),fade=(0,.03)),
        node('spikes',life=.05,rot=('spin',(0,0,(-180,180))),scale=('any',(1.8,2.8)),uv=C['burst'],glow=14,color_=(255,220,160),fade=(0,.03)),
        node('sparks',life=(.05,.16),n=5,every=.002,vel=((-9,9),(30,90),(-9,9)),scale=('box',((.03,.06),(.6,1.4),1),(.01,.3,1)),bill='y',uv=C['streak'],glow=16,color_=(255,190,100)))
# ---- a flare burning: white heart, drops of burning metal
def flare(): return project('flare',
        node('glow',life=.1,n='inf',every=.034,scale=('any',(4.,5.6)),uv=C['glow'],glow=3.4,color_=(255,170,90),fade=(.03,.05)),
        node('heart',life=.07,n='inf',every=.024,scale=('any',(1.3,2.1)),uv=C['core'],glow=16,color_=(255,240,214),fade=(.02,.03)),
        node('star',life=.07,n='inf',every=.034,rot=('spin',(0,0,(-12,12))),scale=('any',(7,12)),uv=C['star'],glow=10,color_=(255,222,170),fade=(.02,.03)),
        node('drops',life=(.3,1.),n='inf',every=(.008,.02),bind='born',vel=((-9,9),(-6,12),(-9,9)),force=[('drag',.8),('grav',22),('turb',2.,4.)],scale=('to',(.22,.5),.04,'in'),uv=C['dot'],glow=16,color_=SPARK),
        node('streaks',life=(.12,.35),n='inf',every=(.012,.03),gen=('ball',(.1,.3)),vel=(0,(14,46),0),force=[('drag',2.),('grav',16)],scale=('box',((.06,.12),(1.,2.4),1),((.01,.03),(.2,.5),1)),bill='flight',uv=C['streak'],glow=16,color_=SPARK))
# ---- something burning as it falls: flames torn off by the wind, embers behind
def wreck():
    W=[]
    for i in range(2): W.append(node(f'flame{i}',life=(.18,.42),n='inf',every=(.016,.03),delay=i*.01,bind='born',turn='free',pos=((-.7,.7),)*3,vel=((-3,3),(0,5),(-3,3)),force=[('turb',2.,5.)],rot=('spin',(0,0,(-180,180)),(0,0,(-90,90))),scale=('to',(1.6,2.8),(3.4,5.6),'out'),uv=C['puff'],glow=3.6,color_=('over',[(0,(255,236,190)),(.2,(255,180,84)),(.55,(255,104,30)),(1,(170,30,8))],[(0,0),(.12,1),(1,0)])))
    W.append(node('heart',life=.1,n='inf',every=.034,scale=('any',(3.4,5.)),uv=C['glow'],glow=3.,color_=(255,140,50),fade=(.03,.05)))
    W.append(node('embers',life=(.5,1.6),n='inf',every=(.012,.03),bind='born',pos=((-.8,.8),)*3,vel=((-7,7),(-4,8),(-7,7)),force=[('drag',.8),('turb',5.,6.,3),('grav',5)],scale=('to',(.2,.5),.04,'in'),uv=C['dot'],glow=15,color_=SPARK))
    return project('wreck',*W)
# ---- a special weapon is let loose: a ring of power runs out from the jet. white, so that each jet can give it its own colour
def surge():
    pale=lambda a: ('over',[(0,(255,255,255)),(.35,(214,224,255)),(1,(150,160,255))],a)
    return project('surge',
        node('flash',life=.2,scale=('to',10,34,'out'),uv=C['glow'],glow=5,color_=pale([(0,1),(1,0)])),
        node('ring',life=.55,n=2,every=.09,scale=('to',4,(56,74),'out'),uv=C['ring'],glow=9,color_=pale([(0,1),(.4,.6),(1,0)])),
        node('hoop',life=.6,n=3,every=.07,scale=('to',3,(34,46),'out'),bill='fixed',rot=('spin',((60,120),0,(-30,30))),uv=C['ring'],glow=7,color_=pale([(0,1),(1,0)])),
        node('rays',life=(.25,.5),n=54,every=.0016,gen=('ball',(2.,4.)),vel=(0,(40,120),0),force=[('drag',3.2)],scale=('box',((.12,.3),(3,8),1),((.03,.06),(.8,2.),1),'out'),bill='flight',uv=C['streak'],glow=16,color_=pale([(0,1),(1,0)])),
        node('motes',life=(.5,1.3),n=60,every=.004,gen=('ball',(5.,12.)),vel=(0,(2,16),0),force=[('drag',1.4),('turb',8.,7.,3)],scale=('to',(.25,.6),.05,'in'),uv=C['dot'],glow=16,color_=pale([(0,1),(1,0)])),
        node('stars',life=(.2,.5),n=10,every=.03,gen=('ball',(5.,13.)),rot=('spin',(0,0,(-45,45)),(0,0,(-120,120))),scale=('to',(3,6),.2,'in'),uv=C['star'],glow=16,color_=(235,240,255),fade=(.04,.1)))
# ---- the cloak of the J-35: motes stream over the jet. y points back along it
def ghost():
    pale=[(0,(120,200,255)),(.5,(150,140,255)),(1,(210,90,255))]
    return project('ghost',
        node('stream',life=(.5,1.),n='inf',every=(.004,.009),gen=('circle',(2.4,5.6)),pos=(0,(-10,2),0),vel=(0,(10,22),0),force=[('vortex',7.),('turb',2.,4.,3)],scale=('to',(.12,.34),.03,'both'),uv=C['dot'],glow=11,color_=('over',pale,[(0,0),(.2,1),(1,0)])),
        node('threads',life=(.3,.6),n='inf',every=(.02,.04),gen=('circle',(2.6,5.4)),pos=(0,(-9,0),0),vel=(0,(16,30),0),scale=('anybox',((.10,.2),(3,7),1)),bill='y',uv=C['bit'],glow=3.4,color_=('over',pale,[(0,0),(.3,1),(1,0)])),
        node('hoop',life=.8,n='inf',every=.4,pos=(0,-9,0),vel=(0,24,0),scale=('box',(4,4,4),(13,13,13),'both'),bill='fixed',rot=('spin',(90,0,0)),uv=C['ring'],glow=2.2,color_=('over',pale,[(0,0),(.3,1),(1,0)])),
        node('glints',life=(.12,.3),n='inf',every=(.04,.1),gen=('circle',(1.5,5.)),pos=(0,(-8,8),0),rot=('spin',(0,0,(-45,45))),scale=('to',(1.6,3.4),.1,'in'),uv=C['star'],glow=14,color_=(214,226,255),fade=(.03,.1)))
# ---- fire on the ground, where something fell. metres, y is up
def blaze():
    W=[]; F=('over',[(0,(255,220,150)),(.15,(255,170,70)),(.5,(255,100,26)),(1,(150,24,6))],[(0,0),(.12,1),(.6,.7),(1,0)])
    for i in range(3): W.append(node(f'flame{i}',life=(.5,1.1),n='inf',every=(.03,.06),delay=i*.02,turn='free',pos=((-3.4,3.4),(0,1.),(-3.4,3.4)),vel=((-1,1),(5,12),(-1,1)),force=[('turb',2.2,5.)],scale=('box',((2.4,4.2),(4.5,7.5),1),((1.,1.8),(7,12),1),'out',False),bill='y',uv=C['wisp'][i],glow=3.0,color_=F))
    W.append(node('lick',life=(.35,.7),n='inf',every=(.05,.09),turn='free',pos=((-2.6,2.6),(.4,1.6),(-2.6,2.6)),vel=((-1,1),(4,9),(-1,1)),rot=('spin',(0,0,(-180,180)),(0,0,(-60,60))),scale=('to',(2.6,4.),(4.,6.),'out'),uv=C['puff'],glow=2.6,color_=F))
    W.append(node('bed',life=.14,n='inf',every=.05,pos=(0,1.2,0),scale=('any',(11,14)),uv=C['glow'],glow=1.5,color_=(255,120,40),fade=(.05,.06)))
    W.append(node('embers',life=(1.2,3.6),n='inf',every=(.012,.03),bind='born',turn='free',pos=((-3.,3.),(1,5),(-3.,3.)),vel=((-2,2),(5,14),(-2,2)),force=[('turb',6.,7.,3),('drag',.2)],scale=('to',(.14,.34),.03,'in'),uv=C['dot'],glow=15,color_=SPARK))
    return project('blaze',*W)
P={'blaze':blaze(),'plume':plume('plume',VIOLET),'gold':plume('gold',GOLD),'dry':dry(),'kick':kick(),'motor':motor('motor',0),'spear':motor('spear',1),'light':light(),'blast':burst('blast',24,0),'boom':burst('boom',40,1),'crash':burst('crash',34,1,True),'hit':hit(),'muzzle':muzzle(),'flare':flare(),'wreck':wreck(),'surge':surge(),'ghost':ghost()}
THIN[0]=2.1; P.update({'blaze.s':blaze(),'plume.s':plume('plume',VIOLET),'gold.s':plume('gold',GOLD),'motor.s':motor('motor',0),'spear.s':motor('spear',1),'wreck.s':wreck(),'flare.s':flare()}); THIN[0]=1.
if __name__=='__main__': sys.exit(build(P,'out'))
