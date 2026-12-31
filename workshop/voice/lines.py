import re, numpy as np, soundfile as sf, os, json, scipy.signal as S
from kokoro_onnx import Kokoro
from misaki import zh
k=Kokoro('kokoro.onnx','voices.bin'); Z=zh.ZHG2P()
src=open('../../js/mission.js').read(); L={m[0]:(m[1],m[2].replace("\\'","'")) for m in re.findall(r"(\w+): \['(\w+)', '((?:[^'\\]|\\.)*)'\]",src)}
print(len(L),'lines')
# pilots and controller, each with a voice; names said the way they should sound
V={'Overlook':('af_sarah',1.12),'Ember':('am_onyx',.98),'Whiteout':('bf_isabella',1.0),'Brass':('am_fenrir',1.0),'Nocturne':('af_nicole',.92)}
R=lambda t:t.replace('Rimfire','Rim-fire')
sr=24000; os.makedirs('out',exist_ok=True)
def trim(a,th=.012):
    i=np.flatnonzero(np.abs(a)>th); return a[max(0,i[0]-480):i[-1]+1400] if len(i) else a
def radio(a,noise=.010,drive=2.2,lo=330,hi=3300,click=True,seed=0):
    r=np.random.default_rng(seed); a=trim(a); a=a/np.abs(a).max(); b=S.butter(3,[lo,hi],'band',fs=sr,output='sos'); a=S.sosfilt(b,a); a=a/np.abs(a).max()
    env=np.sqrt(S.fftconvolve(a*a,np.ones(480)/480,'same').clip(1e-7)); a=a/(env+.10)*.30; a=np.tanh(a*drive)/np.tanh(drive); pre,post=int(.07*sr),int(.16*sr); n=S.sosfilt(b,r.normal(size=len(a)+pre+post)); n/=np.abs(n).max(); o=np.concatenate([np.zeros(pre),a,np.zeros(post)])+n*noise*6
    if click:
        c=S.sosfilt(b,r.normal(size=int(.045*sr))*np.exp(-np.arange(int(.045*sr))/260)); c/=np.abs(c).max(); o[:len(c)]+=c*.5; e=int(.10*sr); q=S.sosfilt(b,r.normal(size=e)*np.linspace(1,.2,e)); q/=np.abs(q).max(); o[-e:]+=q*.42
    f=int(.008*sr); o[:f]*=np.linspace(0,1,f); o[-f:]*=np.linspace(1,0,f); return o/np.abs(o).max()*.86
def betty(a): # the voice in the cockpit itself: clean and close, a little hard
    a=trim(a); b=S.butter(2,[190,7200],'band',fs=sr,output='sos'); a=S.sosfilt(b,a); a/=np.abs(a).max(); a=np.tanh(a*1.8)/np.tanh(1.8); d=int(.019*sr); e=np.concatenate([a,np.zeros(d*4)]); 
    for i,g in ((1,.22),(2,.12),(3,.06)): e[d*i:d*i+len(a)]+=a*g
    return e/np.abs(e).max()*.92
out={}
for i,(n,(who,t)) in enumerate(L.items()): v,s=V[who]; a,_=k.create(R(t),voice=v,speed=s,lang='en-us'); out[n]=radio(a,seed=i,noise=.006 if who!='Overlook' else .010,drive=2.6 if who!='Overlook' else 2.0,lo=260 if who in('Ember','Brass') else 330)
for n,t in dict(missile='Missile. Missile.',pull='Pull up. Pull up.',hull='Warning. Hull critical.',auto='Autopilot engaged.',ready='Special weapon ready.',flare='Flares.').items(): a,_=k.create(t,voice='bf_emma',speed=1.12,lang='en-us'); out['b_'+n]=betty(a)
for n,t in dict(missile='导弹来袭。导弹来袭。',pull='拉起来。拉起来。',hull='警告。机体严重受损。',auto='自动驾驶已接通。',ready='特殊武器就绪。',flare='干扰弹。').items():
    r=Z(t.replace('。','. ')); ph=r[0] if isinstance(r,tuple) else r; a,_=k.create(ph,voice='zf_xiaoxiao',speed=1.08,is_phonemes=True); out['z_'+n]=betty(a); print(n,ph)
for n,t in dict(fox1='Fox two.',fox2='Fox two, away.',fox3='Missile away.',fox4='Fox three.').items(): a,_=k.create(t,voice='am_michael',speed=1.18,lang='en-us'); out[n]=radio(a,seed=90+len(n),noise=.004,lo=240)
gap=int(.12*sr); m0=np.zeros(gap); m0[int(.02*sr):int(.02*sr)+22]=.95; x=[m0]; pos=gap; J={}
for n,a in out.items(): J[n]=[round(pos/sr,4),round(len(a)/sr,4)]; x+= [a,np.zeros(gap)]; pos+=len(a)+gap
x=np.concatenate(x); sf.write('voice.wav',x,sr); json.dump(J,open('voice.json','w')); print('total',len(x)/sr,'s'); print({n:v[1] for n,v in J.items()})
