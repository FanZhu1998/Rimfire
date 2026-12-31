// Effekseer, the particle engine, playing on the game's own canvas: engine flames, missiles, sparks and blasts. The effects themselves are in efk/
import { note, getBuffer, getPacked } from './util.js';
const script = async () => { for (let i = 0; ; i++) try { return await import('../lib/effekseer.js' + (i ? '?' + i : '')); } catch (e) { note('effekseer.js did not come: ' + (e && e.message)); if (i > 3) throw e; await new Promise(r => setTimeout(r, 400 * 3 ** i)); } };
export class Efk {
  // bring everything here: the engine, the effects, their pictures. the effects come together in one file: first what is in it, then one after the other
  static async load(pack, pics) {
    const [m, w, b, p] = await Promise.all([script(), getBuffer('lib/effekseer.wasm'), getPacked(`efk/${pack}.png`), Promise.all(pics.map(async n => createImageBitmap(new Blob([await getBuffer(`efk/${n}.webp`)], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })))]);
    const n = b[0] | b[1] << 8 | b[2] << 16 | b[3] << 24, L = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))), e = []; let o = 4 + n; for (const [k, s] of L) { e.push([k, b.slice(o, o + s).buffer]); o += s; } return { m, w, e, p: pics.map((n, i) => [n, p[i]]) };
  }
  // d: what load brought. most: how many particles there may be at once
  static async start(d, gfx, most = 4000) { const E = new Efk(); await E.open(d, gfx, most); return E; }
  async open(d, gfx, most) {
    const gl = (this.gl = gfx.r.getContext()); this.r = gfx.r; const X = (this.X = await d.m.default({ wasmBinary: d.w })), G = X.GL; this.h = G.registerContext(gl, { majorVersion: 2, minorVersion: 0, enableExtensionsByDefault: 0 }); G.makeContextCurrent(this.h); if (!X._efk_init(most, Math.min(most, 6000))) throw new Error('Effekseer would not start');
    this.F = X._efk_mem() >> 2; this.id = {}; this.dx = this.dz = 0; this.live = new Set(); this.T = new WeakMap(); const say = s => { const n = X.lengthBytesUTF8(s) + 1, p = X._malloc(n); X.stringToUTF8(s, p, n); return p; };
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); for (const [n, im] of d.p) { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); const p = say(n + '.png'); X._efk_picture(p, this.name(t), 1); X._free(p); im.close && im.close(); }
    for (const [n, b] of d.e) { const p = X._malloc(b.byteLength); X.HEAPU8.set(new Uint8Array(b), p); const i = X._efk_effect(p, b.byteLength, 1); X._free(p); if (i < 0) note('effect ' + n + ' would not load'); else this.id[n] = i; } gfx.r.resetState();
  }
  // the engine knows textures by number
  name(t) { let n = this.T.get(t); if (!n) { const G = this.X.GL; n = G.getNewId(G.textures); G.textures[n] = t; t.name = n; this.T.set(t, n); } return n; }
  // start one. it stays put unless you move it
  play(n, p, k = 1) { const i = this.id[n]; if (i === undefined) return null; const h = this.X._efk_play(i, p.x - this.dx, p.y, p.z - this.dz); if (h < 0) return null; const o = new Play(this, h); this.live.add(o); return o; }
  // the world moved under us: remember by how much rather than moving a thousand particles
  shift(dx, dz) { this.dx += dx; this.dz += dz; }
  clear() { this.X._efk_stopall(); this.live.clear(); this.dx = this.dz = 0; }
  step(dt) { if (dt > 0) this.X._efk_step(Math.min(dt * 60, 4)); if ((this.k = (this.k | 0) + 1) % 30 === 0) for (const o of this.live) if (!this.X._efk_exists(o.h)) { o.done = true; this.live.delete(o); } }
  // draw into whatever picture is set. far: the picture that knows how far everything is
  draw(cam, far, layers = 255) {
    const X = this.X, H = X.HEAPF32, F = this.F, P = cam.projectionMatrix.elements, V = cam.matrixWorldInverse.elements, W = cam.matrixWorld.elements, ox = this.dx, oz = this.dz, gl = this.gl, t = Math.tan(cam.fov * Math.PI / 360) / cam.zoom; for (let i = 0; i < 16; i++) { H[F + i] = P[i]; H[F + 16 + i] = V[i]; }
    for (let i = 0; i < 3; i++) H[F + 28 + i] = V[12 + i] + V[i] * ox + V[8 + i] * oz; H[F + 32] = W[12] - ox; H[F + 33] = W[13]; H[F + 34] = W[14] - oz; H[F + 35] = -W[8]; H[F + 36] = -W[9]; H[F + 37] = -W[10]; H[F + 38] = t * cam.aspect; H[F + 39] = t;
    X.GL.makeContextCurrent(this.h); X._efk_draw(far ? this.name(far) : 0, layers); for (let i = 0; i < 8; i++) gl.bindSampler(i, null); this.r.resetState();
  }
  get count() { return this.X._efk_count(); }
}
// one effect that is playing
class Play {
  constructor(E, h) { this.E = E; this.h = h; this.done = false; }
  // p: where. X, Y, Z: three axes, as long as it should be big
  place(p, X, Y, Z) { const E = this.E, H = E.X.HEAPF32, F = E.F; H[F] = X.x; H[F + 1] = X.y; H[F + 2] = X.z; H[F + 3] = Y.x; H[F + 4] = Y.y; H[F + 5] = Y.z; H[F + 6] = Z.x; H[F + 7] = Z.y; H[F + 8] = Z.z; H[F + 9] = p.x - E.dx; H[F + 10] = p.y; H[F + 11] = p.z - E.dz; E.X._efk_place(this.h); return this; }
  at(p) { this.E.X._efk_at(this.h, p.x - this.E.dx, p.y, p.z - this.E.dz); return this; }
  tint(r, g, b, a = 1) { const c = x => Math.max(0, Math.min(255, Math.round(x * 255))); this.E.X._efk_color(this.h, c(r), c(g), c(b), c(a)); return this; }
  put(i, v) { this.E.X._efk_input(this.h, i, v); return this; }
  pace(k) { this.E.X._efk_speed(this.h, k); return this; }
  layer(l) { this.E.X._efk_layer(this.h, l); return this; }
  // whether new particles come
  flow(on) { this.E.X._efk_spawn(this.h, on ? 1 : 0); return this; }
  show(on) { this.E.X._efk_shown(this.h, on ? 1 : 0); return this; }
  // no more new particles; those that fly may finish
  end() { this.E.X._efk_stop(this.h, 1); this.done = true; }
  kill() { this.E.X._efk_stop(this.h, 0); this.E.live.delete(this); this.done = true; }
}
