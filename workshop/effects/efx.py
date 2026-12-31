# A short way to write Effekseer projects: metres and seconds in, .efkproj out
import subprocess,os,sys
E={'LL':0}
def tag(n,*kids): 
    k=''.join(x for x in kids if x); return f'<{n}>{k}</{n}>' if k!='' else ''
def lo(v): return min(v) if isinstance(v,(tuple,list)) else v
def hi(v): return max(v) if isinstance(v,(tuple,list)) else v
def fr(n,v,k=1.): a,b=lo(v)*k,hi(v)*k; return tag(n,tag('Center',f'{(a+b)/2:.6g}'),tag('Max',f'{b:.6g}'),tag('Min',f'{a:.6g}'))
def ir(n,v): a,b=int(round(lo(v))),int(round(hi(v))); return tag(n,tag('Center',str((a+b)//2)),tag('Max',str(b)),tag('Min',str(a)))
def v3(n,v,k=1.): return tag(n,*[fr(a,x,k) for a,x in zip('XYZ',v)])
def v3f(n,v): return tag(n,*[tag(a,f'{x:.6g}') for a,x in zip('XYZ',v)])
def v2f(n,v): return tag(n,*[tag(a,f'{x:.6g}') for a,x in zip('XY',v)])
def v2(n,v,k=1.): return tag(n,*[fr(a,x,k) for a,x in zip('XY',v)])
def col(n,c): return tag(n,*[tag(a,str(int(round(x)))) for a,x in zip('RGBA',list(c)+[255][:4-len(c)])])
def colr(n,a,b): a=list(a)+[255][:4-len(a)]; b=list(b)+[255][:4-len(b)]; return tag(n,*[tag(k,tag('Center',str(int((x+y)/2))),tag('Max',str(int(max(x,y)))),tag('Min',str(int(min(x,y))))) for k,x,y in zip('RGBA',a,b)])
# colour: (r,g,b[,a]) fixed; ('any',c1,c2) somewhere between; ('to',c1,c2) from one to the other; ('over',[(t,(r,g,b))..],[(t,a)..]) through life
def color(n,c):
    if not isinstance(c[0],str): return tag(n,tag('Type','0'),col('Fixed',c))
    if c[0]=='any': return tag(n,tag('Type','1'),colr('Random',c[1],c[2]))
    if c[0]=='to': return tag(n,tag('Type','2'),tag('Easing',colr('Start',c[1],c[1]),colr('End',c[2],c[2])))
    G=''.join(tag('Key',tag('ColorR',f'{r/255:.4f}'),tag('ColorG',f'{g/255:.4f}'),tag('ColorB',f'{b/255:.4f}'),tag('Position',f'{t:.4f}'),tag('Intensity','1')) for t,(r,g,b) in c[1]); A=''.join(tag('Key',tag('Position',f'{t:.4f}'),tag('Alpha',f'{a:.4f}')) for t,a in c[2])
    return tag(n,tag('Type','4'),tag('Gradient',tag('ColorMarkers',G),tag('AlphaMarkers',A)))
BIND={'always':2,'born':1,'free':0,'root':3}; BLEND={'blend':1,'add':2,'sub':3,'mul':4}; BILL={'face':0,'y':1,'fixed':2,'turn':3,'flight':4}; KIND={'none':0,'sprite':2,'ribbon':3,'ring':4,'model':5,'track':6}
EASE={'lin':1,'in':10,'out':11,'both':12,'in3':20,'out3':21,'both3':22,'out4':31,'out5':41}
THIN=[1.]  # above one: fewer of the small sparks that fly without end, for phones
def node(name,life=1.,n=1,every=None,delay=0,bind='always',turn=None,size=None,pos=None,vel=None,acc=None,move=None,gen=None,force=(),rot=None,scale=1,tex='glow.png',uv=None,uvs=None,flip=None,blend='add',glow=1.,color_=(255,255,255),fade=(0,0),kind='sprite',bill='face',order=0,soft=None,adv='',draw='',kids=(),orphan=False,wrap=1,inherit=None,late=False,prio=0,split=0,offset=None):
    F=60.; cm=[]
    if blend=='add' and tex=='glow.png': color_=dim(color_,glow); glow=TOP
    cm.append(tag('MaxGeneration',tag('Infinite','True') if n=='inf' else tag('Value',str(n)))); b=BIND[bind]; cm.append(tag('LocationEffectType',str(b))); cm.append(tag('RotationEffectType',str(BIND[turn] if turn else b))); cm.append(tag('ScaleEffectType',str(BIND[size] if size else b)))
    cm.append(tag('Removal',tag('WhenLifeIsExtinct','False' if late else 'True'),tag('WhenParentIsRemoved','True' if orphan else 'False'),tag('WhenAllChildrenAreRemoved','True' if late else 'False'))); cm.append(ir('Life',tuple(max(1,x*F) for x in life) if isinstance(life,(tuple,list)) else max(1,life*F)))
    g=''
    if THIN[0]>1 and n=='inf' and every is not None and name in ('sparks','embers','glint','bits','drops','motes'): every=tuple(x*THIN[0] for x in every) if isinstance(every,(tuple,list)) else every*THIN[0]
    if every is not None: g+=fr('GenerationTime',tuple(max(1e-4,x*F) for x in every) if isinstance(every,(tuple,list)) else max(1e-4,every*F))
    if delay: g+=fr('GenerationTimeOffset',delay,F)
    cm.append(tag('Generation',g)); o=tag('CommonValues',*cm)
    if move: o+=tag('LocationValues',tag('Type','2'),tag('Easing',v3('Start',move[0]),v3('End',move[1]),tag('Type',str(EASE[move[2] if len(move)>2 else 'out']))))
    elif pos or vel or acc: o+=tag('LocationValues',tag('Type','1'),tag('PVA',v3('Location',pos or (0,0,0)),v3('Velocity',vel or (0,0,0),1/F),v3('Acceleration',acc or (0,0,0),1/F/F)))
    if rot is not None:
        if rot[0]=='spin': o+=tag('RotationValues',tag('Type','1'),tag('PVA',v3('Rotation',rot[1]),v3('Velocity',rot[2] if len(rot)>2 else (0,0,0),1/F)))
        elif rot[0]=='view': o+=tag('RotationValues',tag('Type','6'))
        elif rot[0]=='flight': o+=tag('RotationValues',tag('Type','7'))
    if isinstance(scale,(int,float)): o+=tag('ScalingValues',tag('Type','0'),tag('Fixed',v3f('Scale',(scale,)*3)))
    elif scale[0]=='to': o+=tag('ScalingValues',tag('Type','4'),tag('SingleEasing',fr('Start',scale[1]),fr('End',scale[2]),tag('Type',str(EASE[scale[3] if len(scale)>3 else 'lin']))))
    elif scale[0]=='box': o+=tag('ScalingValues',tag('Type','2'),tag('Easing',v3('Start',scale[1]),v3('End',scale[2]),tag('Type',str(EASE[scale[3] if len(scale)>3 else 'lin'])),*([tag('IsRandomGroupEnabled','True'),tag('RandomGroupX','0'),tag('RandomGroupY','0' if len(scale)>4 and scale[4] else '1'),tag('RandomGroupZ','0')])))
    elif scale[0]=='any': o+=tag('ScalingValues',tag('Type','3'),tag('SinglePVA',fr('Scale',scale[1]),fr('Velocity',scale[2] if len(scale)>2 else 0,1/F)))
    elif scale[0]=='anybox': o+=tag('ScalingValues',tag('Type','1'),tag('PVA',v3('Scale',scale[1]),v3('Velocity',scale[2] if len(scale)>2 else (0,0,0),1/F)))
    ff=''
    for i,f in enumerate(force): 
        k=f[0]; t=''
        if k=='drag': t=tag('Type','7')+tag('Power',f'{f[1]:.6g}')
        elif k=='turb': t=tag('Type','1')+tag('Power',f'{f[1]:.6g}')+tag('Turbulence',tag('TurbulenceType',str(f[4] if len(f)>4 else 0)),tag('Seed',str(f[3] if len(f)>3 else 1)),tag('FieldScale',f'{f[2]:.6g}'),tag('Octave',str(f[5] if len(f)>5 else 1)))
        elif k=='grav': t=tag('Type','8')+tag('Gravity',v3f('Gravity',(0,-f[1]/3600,0)))
        elif k=='vortex': t=tag('Type','4')+tag('Power',f'{f[1]:.6g}')+tag('Vortex',tag('VortexType',str(f[2] if len(f)>2 else 0)))+(v3f('Rotation',f[3]) if len(f)>3 else '')
        elif k=='pull': t=tag('Type','2')+tag('Power',f'{f[1]:.6g}')
        ff+=tag(f'LocalForceField{i+1}',t)
    if ff: o+=tag('LocationAbsValues',ff)
    if gen:
        k=gen[0]
        if k=='point': o+=tag('GenerationLocationValues',tag('Type','0'),tag('Point',v3('Location',gen[1])))
        elif k=='ball': o+=tag('GenerationLocationValues',tag('EffectsRotation','True'),tag('Type','1'),tag('Sphere',fr('Radius',gen[1]),fr('RotationX',gen[2] if len(gen)>2 else (-180,180)),fr('RotationY',gen[3] if len(gen)>3 else (-180,180))))
        elif k=='circle': o+=tag('GenerationLocationValues',tag('EffectsRotation','True' if len(gen)<4 or gen[3] else 'False'),tag('Type','3'),tag('Circle',tag('AxisDirection',str({'x':0,'y':1,'z':2}[gen[2] if len(gen)>2 else 'y'])),tag('Division','24'),fr('Radius',gen[1]),tag('Type','0')))
    if offset or prio: o+=tag('DepthValues',tag('DepthOffset',f'{offset or 0:.6g}'),tag('DrawingPriority',str(prio)))
    r=tag('EmissiveScaling',f'{glow:.6g}')+tag('ColorTexture','tex/'+tex if tex else '')+tag('Wrap',str(wrap))+tag('AlphaBlend',str(BLEND[blend]))+tag('ZTest','False')
    if fade[0]: r+=tag('FadeInType','1')+tag('FadeIn',tag('Frame',f'{fade[0]*F:.4g}'))
    if fade[1]: r+=tag('FadeOutType','1')+tag('FadeOut',tag('Frame',f'{fade[1]*F:.4g}'))
    if flip: x,y,w,h,nx,ny,fl=flip[:7]; r+=tag('UV','2')+tag('UVAnimation',tag('AnimationParams',v2f('Start',(x,y)),v2f('Size',(w,h)),tag('FrameLength',tag('Value',str(fl))),tag('FrameCountX',str(nx)),tag('FrameCountY',str(ny)),tag('LoopType',str(flip[7] if len(flip)>7 else 0)),ir('StartSheet',flip[8] if len(flip)>8 else 0)),tag('FlipbookInterpolationType','1'))
    elif uvs: r+=tag('UV','3')+tag('UVScroll',v2('Start',uvs[0]),v2('Size',uvs[1]),v2('Speed',uvs[2],1/F))
    elif uv: r+=tag('UV','1')+tag('UVFixed',v2f('Start',uv[:2]),v2f('Size',uv[2:4]))
    if inherit: r+=tag('ColorInheritType',str(BIND[inherit]))
    o+=tag('RendererCommonValues',r)
    d=tag('Type',str(KIND[kind]))+color('ColorAll',color_)
    if kind=='sprite': d+=tag('Sprite',tag('Billboard',str(BILL[bill])),tag('RenderingOrder',str(order)))
    if kind=='track':
        f,m,b=draw or (.3,1,.1); c6=''.join(color('TrailColor'+k,color_) for k in ('Left','LeftMiddle','Center','CenterMiddle','Right','RightMiddle')); d=tag('Type','6')+c6+tag('Track',tag('TrackSizeFor_Fixed',f'{f:.4g}'),tag('TrackSizeMiddle_Fixed',f'{m:.4g}'),tag('TrackSizeBack_Fixed',f'{b:.4g}'),tag('SplineDivision',str(split or 1))); draw=''
    o+=tag('DrawingValues',d,draw)+adv+tag('Name',name)+tag('Children',*kids); return tag('Node',o)
def project(name,*nodes,end=120): return '<?xml version="1.0" encoding="utf-8"?>\n'+tag('EffekseerProject',tag('Root',tag('Name','Root'),tag('Children',*nodes)),tag('ToolVersion','1.80.8'),tag('Version','3'),tag('StartFrame','0'),tag('EndFrame',str(end)),tag('IsLoop','True'))
# every light shares one brightness scale, so that all of them go to the graphics chip in one go. how bright each is sits in its colour
TOP=16.
def dim(c,g):
    k=min(1.,g/TOP); m=1. if k>=.25 else (k/.25)**(1/2.2); a=k if k>=.25 else .25
    f=lambda q: tuple(x*m for x in q[:3])+((q[3] if len(q)>3 else 255)*a,)
    if not isinstance(c[0],str): return f(c)
    if c[0] in('any','to'): return (c[0],f(c[1]),f(c[2]))
    return ('over',[(t,tuple(x*m for x in q)) for t,q in c[1]],[(t,x*a) for t,x in c[2]])
C={'wisp':[(i*128,0,128,512) for i in range(4)],'fil':[(512,0,128,512),(640,0,128,512)],'streak':(768,0,128,512),'beam':(896,0,128,512),'glow':(0,512,256,256),'core':(256,512,256,256),'star':(512,512,256,256),'ring':(768,512,256,256),'burst':(0,768,256,256),'diamond':(256,768,256,256),'puff':(512,768,256,256),'dot':(768,768,128,128),'shard':(896,768,128,128),'ringlet':(768,896,128,128),'bit':(896,896,128,128)}
def build(P,out):
    os.makedirs('proj',exist_ok=True); os.makedirs(out,exist_ok=True); a=[]
    for n,x in P.items():
        p=f'{n}.efkproj'; open(p,'w').write(x); a+=[p,f'{out}/{n}.efk']
    r=subprocess.run('dotnet ../effekseer/exporter/out/efkc.dll '+' '.join(a),shell=True,capture_output=True,text=True,executable='/bin/bash'); print((r.stdout+r.stderr)[-3000:]); return r.returncode
