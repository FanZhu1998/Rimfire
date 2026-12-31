#!/bin/bash
# compile what is needed of Effekseer and link it as one small module
# needs Emscripten (em++). what comes out goes into lib/
set -e; cd "$(dirname "$0")"; mkdir -p o out; rm -f o/err.txt
if [ ! -d src ]; then ./get.sh; mkdir src; cp -rp get/Dev/Cpp/{Effekseer,EffekseerRendererCommon,EffekseerRendererGL} src/; python3 patch.py; fi
D="-D__EFFEKSEER_RENDERER_GLES3__ -DNDEBUG -D__DISABLED_DEFAULT_TEXTURE_LOADER__"; I="-Isrc/Effekseer -Isrc/EffekseerRendererCommon -Isrc/EffekseerRendererGL"
F="-std=c++17 -Os -flto -fno-exceptions -fno-rtti -msimd128 -msse2 -Wno-everything"; [ -n "$NOSIMD" ] && F="-std=c++17 -Os -flto -fno-exceptions -fno-rtti -Wno-everything"
S="$( (ls src/Effekseer/Effekseer/*.cpp src/Effekseer/Effekseer/{Culling,IO,Utils,Parameter,Material,SIMD,ForceField,Model,Noise,Geometry,VectorField,Backend,Renderer,Sound}/*.cpp src/EffekseerRendererCommon/EffekseerRendererCommon/*.cpp src/EffekseerRendererGL/EffekseerRendererGL/*.cpp 2>/dev/null | grep -v "DDSTexture\|PngTexture\|TGATexture\|GL.MaterialLoader"); echo main.cpp)"
echo "$S" | xargs -P $(nproc) -I{} ./one.sh {} "$F $D $I"  2>&1 | grep -v "^$" | head -60
[ -f o/err.txt ] && { echo FAILED; cat o/err.txt; exit 1; }
em++ -Os -flto -fno-exceptions -fno-rtti -sWASM=1 -sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=web -sFILESYSTEM=0 -sNO_EXIT_RUNTIME=1 -sINITIAL_MEMORY=33554432 -sALLOW_MEMORY_GROWTH=1 -sMIN_WEBGL_VERSION=2 -sMAX_WEBGL_VERSION=2 -sDYNAMIC_EXECUTION=0 -sASSERTIONS=${AS:-0} -sGL_ASSERTIONS=0 -sEXPORTED_FUNCTIONS=_malloc,_free,_main -sEXPORTED_RUNTIME_METHODS=GL,HEAPF32,HEAPU8,stringToUTF8,lengthBytesUTF8 --closure 0 o/*.o -o out/effekseer.js && cp out/effekseer.js out/effekseer.wasm ../../lib/
