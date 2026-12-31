using System; using System.IO;
// efkc in out ... : turns effect projects (.efkproj text or .efkefc) into what the game reads (.efk). efkc -x in out.xml : shows a project as text
static class EfkC {
  static bool Load(string p) { return Effekseer.Core.LoadFrom(p); }
  static int Main(string[] a) {
    Effekseer.Core.OnOutputLog += (l, s) => Console.WriteLine("log " + l + " " + s);
    Effekseer.Core.Initialize("en"); int i = 0; bool xml = false; if (a.Length > 0 && a[0] == "-x") { xml = true; i = 1; }
    for (; i + 1 < a.Length; i += 2) {
      if (!Load(Path.GetFullPath(a[i]))) { Console.WriteLine("cannot load " + a[i]); return 1; }
      if (xml) { Effekseer.Core.SaveAsXmlDocument(Effekseer.Core.Root).Save(a[i + 1]); continue; }
      var x = new Effekseer.Binary.Exporter(); var b = x.Export(Effekseer.Core.Root, 1.0f); File.WriteAllBytes(a[i + 1], b); Console.WriteLine(Path.GetFileName(a[i + 1]) + " " + b.Length + " bytes, textures: " + string.Join(", ", x.UsedTextures) + " materials: " + string.Join(", ", x.Materials) + " models: " + string.Join(", ", x.Models));
    }
    return 0;
  }
}
