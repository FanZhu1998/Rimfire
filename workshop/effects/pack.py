# all effects in one grey PNG, so that any host will carry them: a line that says what is in it, then one effect after the other.
# full: for computers. thin: for phones, with fewer sparks in the flames that burn without end
import json,struct,zlib,os
O='out/'; G='../../efk/'; names=['plume','gold','dry','kick','motor','spear','light','blast','boom','crash','hit','muzzle','flare','wreck','surge','ghost','blaze']
def png(data,path,w=1024):
    n=-(-len(data)//w); data=data+b'\0'*(n*w-len(data)); raw=b''.join(b'\0'+data[i*w:(i+1)*w] for i in range(n)); c=lambda t,d:struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d))
    open(path,'wb').write(b'\x89PNG\r\n\x1a\n'+c(b'IHDR',struct.pack('>IIBBBBB',w,n,8,0,0,0,0))+c(b'IDAT',zlib.compress(raw,9))+c(b'IEND',b'')); print(path,len(data),'->',os.path.getsize(path))
for f in os.listdir(G):
    if f.endswith('.efk'): os.remove(G+f)
for pack,thin in (('full',0),('thin',1)):
    B=[open(O+(n+'.s' if thin and os.path.exists(O+n+'.s.efk') else n)+'.efk','rb').read() for n in names]; h=json.dumps([[n,len(b)] for n,b in zip(names,B)],separators=(',',':')).encode(); png(struct.pack('<I',len(h))+h+b''.join(B),G+pack+'.png')
