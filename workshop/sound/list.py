# the list the game reads: where each sound effect and each spoken line begins, and how long it is
import json, os
L='../../snd/snd.json'; o=json.load(open(L))
for k,f in (('fx','../sound/out/fx.json'),('voice','../voice/voice.json')):
    if os.path.exists(f): o[k]=json.load(open(f))
json.dump(o,open(L,'w'),separators=(',',':'))
