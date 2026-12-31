// Rimfire's window on Effekseer: start it with the game's own WebGL2, hand it effects and pictures from memory, and draw into whatever is bound
#include "Effekseer.h"
#include "EffekseerRendererGL.h"
#include <EffekseerRendererCommon/EffekseerRenderer.Renderer.h>
#include <EffekseerRendererGL/EffekseerRendererGL.RendererImplemented.h>
#include <EffekseerRendererGL/GraphicsDevice.h>
#include <emscripten.h>
#include <string>
#include <unordered_map>
#include <vector>
using namespace Effekseer;
#define API extern "C" EMSCRIPTEN_KEEPALIVE
static ManagerRef M;
static EffekseerRendererGL::RendererRef R;
static std::vector<EffectRef> E;
static std::unordered_map<std::string, std::pair<GLuint, int>> P;
static TextureRef depthT;
static Backend::TextureRef depthB;
static float F[64];
static Matrix44 proj, view;
static float now = 0;

static std::string name(const char16_t* p)
{
	char b[260];
	ConvertUtf16ToUtf8(b, 260, p);
	std::string s = b;
	auto k = s.find_last_of("/\\");
	return k == std::string::npos ? s : s.substr(k + 1);
}
// pictures are made by the page. it tells us their number and we look them up by name
class Pictures : public TextureLoader
{
public:
	TextureRef Load(const char16_t* path, TextureType) override
	{
		auto i = P.find(name(path));
		if (i == P.end())
		{
			EM_ASM({ console.warn('effect picture missing: ' + UTF8ToString($0)); }, name(path).c_str());
			return nullptr;
		}
		auto g = R->GetGraphicsDevice().DownCast<EffekseerRendererGL::Backend::GraphicsDevice>();
		auto t = MakeRefPtr<Texture>();
		t->SetBackend(g->CreateTexture(i->second.first, i->second.second != 0, []() -> void {}));
		return t;
	}
	void Unload(TextureRef) override {}
};
class NoFile : public FileInterface
{
public:
	FileReaderRef OpenRead(const char16_t*) override { return nullptr; }
	FileWriterRef OpenWrite(const char16_t*) override { return nullptr; }
};

API float* efk_mem() { return F; }
API int efk_init(int inst, int squares)
{
	SetLogger([](LogType t, const std::string& s) -> void { if (t != LogType::Info && t != LogType::Debug) EM_ASM({ console.warn('Effekseer: ' + UTF8ToString($0)); }, s.c_str()); });
	auto files = MakeRefPtr<NoFile>();
	R = EffekseerRendererGL::Renderer::Create(squares, EffekseerRendererGL::OpenGLDeviceType::OpenGLES3, false, true);
	if (R == nullptr) return 0;
	R->SetRestorationOfStatesFlag(false);
	M = Manager::Create(inst);
	M->SetSpriteRenderer(R->CreateSpriteRenderer());
	M->SetRibbonRenderer(R->CreateRibbonRenderer());
	M->SetRingRenderer(R->CreateRingRenderer());
	M->SetTrackRenderer(R->CreateTrackRenderer());
	M->SetModelRenderer(R->CreateModelRenderer());
	M->SetTextureLoader(MakeRefPtr<Pictures>());
	M->SetModelLoader(R->CreateModelLoader(files));
	M->SetCurveLoader(MakeRefPtr<CurveLoader>(files));
	M->SetCoordinateSystem(CoordinateSystem::RH);
	return 1;
}
API void efk_picture(const char* n, int tex, int mips) { P[n] = {(GLuint)tex, mips}; }
API int efk_effect(const void* data, int size, float scale)
{
	auto e = Effect::Create(M, data, size, scale);
	if (e == nullptr) return -1;
	E.push_back(e);
	return (int)E.size() - 1;
}
API int efk_play(int e, float x, float y, float z) { return M->Play(E[e], x, y, z); }
API void efk_stop(int h, int root) { root ? M->StopRoot(h) : M->StopEffect(h); }
API void efk_stopall() { M->StopAllEffects(); }
API int efk_exists(int h) { return M->Exists(h) ? 1 : 0; }
// where, which way, how big: twelve numbers from F, three axes and a place
API void efk_place(int h)
{
	Matrix43 m;
	for (int i = 0; i < 4; i++) for (int j = 0; j < 3; j++) m.Value[i][j] = F[i * 3 + j];
	M->SetMatrix(h, m);
}
API void efk_at(int h, float x, float y, float z) { M->SetLocation(h, x, y, z); }
API void efk_color(int h, int r, int g, int b, int a) { M->SetAllColor(h, Color(r, g, b, a)); }
API void efk_input(int h, int i, float v) { M->SetDynamicInput(h, i, v); }
API void efk_send(int h, int i) { M->SendTrigger(h, i); }
API void efk_speed(int h, float s) { M->SetSpeed(h, s); }
API void efk_layer(int h, int l) { M->SetLayer(h, l); }
API void efk_shown(int h, int s) { M->SetShown(h, s != 0); }
API void efk_spawn(int h, int s) { M->SetSpawnDisabled(h, s == 0); }
API void efk_seed(int h, int s) { M->SetRandomSeed(h, s); }
API int efk_count() { return M->GetTotalInstanceCount(); }
API int efk_draws() { int n = R->GetDrawCallCount(); R->ResetDrawCallCount(); return n; }
API void efk_step(float frames)
{
	Manager::UpdateParameter p;
	p.DeltaFrame = frames;
	M->Update(p);
	now += frames / 60.f;
	R->SetTime(now);
}
// F: 16 of projection, 16 of view, 3 of eye, 3 of look, 2 of half width and height at one metre. depth: the picture whose alpha holds distance
API void efk_draw(int depth, int layers)
{
	for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) { proj.Values[i][j] = F[i * 4 + j]; view.Values[i][j] = F[16 + i * 4 + j]; }
	Manager::DrawParameter d;
	Matrix44::Mul(d.ViewProjectionMatrix, view, proj);
	d.CameraPosition = Vector3D(F[32], F[33], F[34]);
	d.CameraFrontDirection = Vector3D(F[35], F[36], F[37]);
	d.CameraCullingMask = layers;
	d.IsSortingEffectsEnabled = false;
	for (int l = 0; l < 4; l++) { Manager::LayerParameter lp; lp.ViewerPosition = d.CameraPosition; M->SetLayerParameter(l, lp); }
	if (depth)
	{
		auto g = R->GetGraphicsDevice().DownCast<EffekseerRendererGL::Backend::GraphicsDevice>();
		static int last = 0;
		if (last != depth || depthB == nullptr) { depthB = g->CreateTexture((GLuint)depth, false, []() -> void {}); last = depth; }
		EffekseerRenderer::DepthReconstructionParameter r;
		r.DepthBufferScale = F[38];
		r.DepthBufferOffset = F[39];
		R->SetDepth(depthB, r);
	}
	R->SetProjectionMatrix(proj);
	R->SetCameraMatrix(view);
	R->BeginRendering();
	M->Draw(d);
	R->EndRendering();
}
int main() { return 0; }
