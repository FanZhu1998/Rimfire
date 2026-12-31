# What Rimfire changes in Effekseer's drawing code: WebGL2 without buffer mapping, no write to the picture's alpha (it holds distance),
# light added up in linear high range, and depth taken from the game's own picture
import re,sys
B='src/'
def sub(f,pairs):
    s=open(B+f,encoding='utf-8-sig').read()
    for a,b,n in pairs:
        c=s.count(a)
        if c!=n: sys.exit(f'{f}: {a[:70]!r} found {c}, wanted {n}')
        s=s.replace(a,b)
    open(B+f,'w').write(s)
G='EffekseerRendererGL/EffekseerRendererGL/'; C='EffekseerRendererCommon/EffekseerRendererCommon/'
sub(G+'EffekseerRendererGL.GLExtension.cpp',[('''		g_isSupportedVertexArray = true;
		g_isSurrpotedBufferRange = true;
		g_isSupportedQueries = true;''','''		g_isSupportedVertexArray = true;
		g_isSurrpotedBufferRange = false;
		g_isSupportedQueries = false;''',1)])
s=open(B+G+'EffekseerRendererGL.RenderState.cpp').read()
n=0
def keep(m):
    global n; n+=1; return 'GLExt::glBlendFuncSeparate('+m.group(1)+', '+m.group(2)+', GL_ZERO, GL_ONE);'
s=re.sub(r'GLExt::glBlendFuncSeparate\((GL_\w+), (GL_\w+), (GL_\w+), (GL_\w+)\);',keep,s); s=s.replace('GL_FUNC_ADD, GL_MAX','GL_FUNC_ADD, GL_FUNC_ADD'); assert n>=6; open(B+G+'EffekseerRendererGL.RenderState.cpp','w').write(s)
sub(C+'EffekseerRenderer.StandardRenderer.h',[('''			if (depthTexture == nullptr || (renderState.SoftParticleDistanceFar == 0.0f &&
											renderState.SoftParticleDistanceNear == 0.0f &&
											renderState.SoftParticleDistanceNearOffset == 0.0f &&
											renderState.Collector.ShaderType != RendererShaderType::Material))''','''			if (depthTexture == nullptr)''',1),('''		if (LocalTime != state.LocalTime)
			return true;''','''		if (LocalTime != state.LocalTime && MaterialType == ::Effekseer::RendererMaterialType::File)
			return true;''',1)])
# the pixel shaders
SOFT='''highp float SoftParticle(highp float backgroundZ, highp float meshZ, highp vec4 softparticleParam, highp vec4 reconstruct1, highp vec4 reconstruct2)
{'''
MINE='''highp float SoftBehind(highp vec4 p, highp vec4 soft, highp vec4 r1)
{
    highp float a = texelFetch(Sampler_sampler_depthTex, min(ivec2(gl_FragCoord.xy), textureSize(Sampler_sampler_depthTex, 0) - 1), 0).w;
    highp float back = exp2(fract(min(a, 2.9999)) * 20.0) - 1.0;
    if (a >= 1.0 && a < 1.0001) back = 1.0e9;
    highp vec2 q = p.xy / p.w * r1.xy;
    highp float mine = p.w * sqrt(1.0 + dot(q, q));
    highp float far = soft.w != 0.0 && soft.x > 0.0 ? soft.x : max(0.35, mine * 0.004);
    highp float near = soft.w != 0.0 && soft.y > 0.0 ? clamp((mine - soft.z) / soft.y, 0.0, 1.0) : clamp(mine * 0.5 - 0.5, 0.0, 1.0);
    return clamp((back - mine) / far, 0.0, 1.0) * near;
}

'''
def ps(f):
    p=B+G+'ShaderHeader/'+f; s=open(p).read(); i=s.index('_gles3[] = R"('); a,t=s[:i],s[i:]
    assert t.count(SOFT)==1; t=t.replace(SOFT,MINE+SOFT)
    # depth from the picture, always
    m=re.search(r'    if \(CBPS0\.softParticleParam\.w != 0\.0\)\n    \{.*?\n    \}\n',t,re.S); assert m,f; t=t[:m.start()]+'    Output.w *= SoftBehind(Input.PosP, CBPS0.softParticleParam, CBPS0.reconstructionParam1);\n'+t[m.end():]
    # light in linear range
    k=len(re.findall(r'(\w+)\.xyz \* CBPS0\.fEmissiveScaling\.x',t)); assert k==1,(f,k); t=re.sub(r'(\w+)\.xyz \* CBPS0\.fEmissiveScaling\.x',r'SRGBToLinear(max(\1.xyz, vec3(0.0))) * CBPS0.fEmissiveScaling.x',t)
    open(p,'w').write(a+t)
for f in ['model_unlit_ps.h','ad_model_unlit_ps.h','model_lit_ps.h','ad_model_lit_ps.h']: ps(f)
# reconstructionParam1.xy carries the width of the view instead of the depth scale
sub(G+'EffekseerRendererGL.Renderer.cpp',[('return ::Effekseer::MakeRefPtr<MaterialLoader>(graphicsDevice.DownCast<Backend::GraphicsDevice>(), fileInterface);','return nullptr;',1),('return ::Effekseer::MakeRefPtr<MaterialLoader>(GetInternalGraphicsDevice(), fileInterface);','return nullptr;',1)])
# the game never asks for lit or refracting particles: leave those four programs out, so that it starts sooner
f=B+G+'EffekseerRendererGL.Renderer.cpp'; t=open(f).read()
def cut(t,a,b):
    i=t.index(a); j=t.index(b,i)+len(b); return t[:i]+t[j:]
t=cut(t,'	auto uniformLayoutDistAd =','GetImpl()->ShaderAdDistortion = std::unique_ptr<EffekseerRenderer::ShaderBase>(shader_ad_distortion_);')
t=cut(t,'	auto uniformLayoutLitAd =','GetImpl()->ShaderAdLit = std::unique_ptr<EffekseerRenderer::ShaderBase>(shader_ad_lit_);')
t=cut(t,'	auto uniformLayoutDist =','GetImpl()->ShaderDistortion = std::unique_ptr<EffekseerRenderer::ShaderBase>(shader_distortion_);')
t=cut(t,'	auto uniformLayoutLit =','GetImpl()->ShaderLit = std::unique_ptr<EffekseerRenderer::ShaderBase>(shader_lit_);')
i=t.index('	// Distortion\n	auto vlLitDistAd'); j=t.index('	SetSquareMaxCount(squareMaxCount_);',i); t=t[:i]+t[j:]
for k in ['shader_distortion_','shader_lit_','shader_ad_lit_','shader_ad_distortion_']:
    a='		'+k+'->SetIsTransposeEnabled(true);\n'; assert t.count(a)==1,k; t=t.replace(a,'')
for l in ['	ShaderCodeView distortion_ad_vs(','	ShaderCodeView distortion_ad_ps(','	ShaderCodeView lit_ad_vs(','	ShaderCodeView lit_ad_ps(','	ShaderCodeView distortion_vs(','	ShaderCodeView distortion_ps(','	ShaderCodeView lit_vs(','	ShaderCodeView lit_ps(']:
    i=t.index(l); j=t.index('\n',i)+1; t=t[:i]+t[j:]
open(f,'w').write(t)
print('patched')
