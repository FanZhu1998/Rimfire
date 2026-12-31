# turn the deflated number files into valid grey PNGs
import zlib,struct,glob,os,json
def ch(t,d): return struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d)&0xffffffff)
def wrap(raw,f,W=2048):
    h=-(-len(raw)//W); raw=raw+bytes(h*W-len(raw)); r=b''.join(b'\0'+raw[y*W:(y+1)*W] for y in range(h)); open(f,'wb').write(b'\x89PNG\r\n\x1a\n'+ch(b'IHDR',struct.pack('>IIBBBBB',W,h,8,0,0,0,0))+ch(b'IDAT',zlib.compress(r,9))+ch(b'IEND',b''))
if __name__=='__main__':
    for f in glob.glob('../../land/*.bin'): wrap(zlib.decompress(open(f,'rb').read()),f[:-4]+'.png'); os.remove(f); print(os.path.basename(f),os.path.getsize(f[:-4]+'.png')//1024)
