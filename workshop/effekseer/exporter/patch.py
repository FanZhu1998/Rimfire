# the exporter needs neither the editor's scripting nor its language settings: take those lines out, and use .NET's own zlib
import re
def cut(f,*pats):
    p='core/'+f; s=open(p,encoding='utf-8-sig').read()
    for a,b in pats: s,n=re.subn(a,b,s); assert n>=1,(f,a)
    open(p,'w',encoding='utf-8').write(s)
L=lambda t:(r'(?m)^using (static )?'+t+r';\r?\n','')
cut('Binary/GpuParticlesValues.cs',L(r'Microsoft\.Scripting\.Utils'),L(r'IronPython\.Modules\._ast'))
cut('Data/EffectLODValues.cs',L(r'IronPython\.Modules'))
cut('Data/Value/IntWithInifinite.cs',L(r'IronPython\.Runtime\.Profiler'))
cut('IO/EfkPkg.cs',L(r'Microsoft\.Scripting\.Utils'))
cut('Define.cs',(r'new System\.Globalization\.CultureInfo\("ja-JP"\)','System.Globalization.CultureInfo.InvariantCulture'))
open('core/Utils/Zlib.cs','w').write('''using System.IO; using System.IO.Compression;
namespace Effekseer.Utils { public class Zlib {
  public static byte[] Compress(byte[] d) { using var m = new MemoryStream(); using (var z = new ZLibStream(m, CompressionLevel.Optimal, true)) z.Write(d, 0, d.Length); return m.ToArray(); }
  public static byte[] Decompress(byte[] d) { using var i = new MemoryStream(d); using var z = new ZLibStream(i, CompressionMode.Decompress); using var o = new MemoryStream(); z.CopyTo(o); return o.ToArray(); } } }
''')
