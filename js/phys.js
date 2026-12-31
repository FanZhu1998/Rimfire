// Everything with weight lives in Jolt Physics: the jets, the pieces they break into, the rock that comes off the walls, and the ground they all meet.
// github.com/jrouwe/JoltPhysics, in its WebAssembly form. If a browser cannot run it, a small stand-in keeps the game flying.
import * as T from '../lib/three.module.min.js';
import { note, clamp } from './util.js';
import { CELL } from './land.js';
const GROUND = 0, JET = 1, PIECE = 2, M = 32, SPAN = (M - 1) * CELL, KEEP = 40;
const V = () => new T.Vector3(), Q = () => new T.Quaternion();
const body = (kind, x = {}) => ({ kind, p: V(), q: Q(), v: V(), w: V(), hit: null, live: true, ...x });
export async function openPhys(simple) {
  if (!simple) try { const m = await import('../lib/jolt.js'), J = await m.default({ locateFile: () => new URL('../lib/jolt.wasm', import.meta.url).href }); return new Phys(J); } catch (e) { note('Jolt did not start: ' + (e && e.message)); }
  return new Simple();
}
class Phys {
  constructor(J) {
    this.J = J; this.jolt = true; const s = new J.JoltSettings(), f = new J.ObjectLayerPairFilterTable(3), b = new J.BroadPhaseLayerInterfaceTable(3, 2), l0 = new J.BroadPhaseLayer(0), l1 = new J.BroadPhaseLayer(1);
    f.EnableCollision(GROUND, JET); f.EnableCollision(GROUND, PIECE); f.EnableCollision(JET, JET); f.EnableCollision(PIECE, PIECE); b.MapObjectToBroadPhaseLayer(GROUND, l0); b.MapObjectToBroadPhaseLayer(JET, l1); b.MapObjectToBroadPhaseLayer(PIECE, l1);
    s.mMaxWorkerThreads = 0; s.mMaxBodies = 512; s.mMaxBodyPairs = 2048; s.mMaxContactConstraints = 1024; s.mObjectLayerPairFilter = f; s.mBroadPhaseLayerInterface = b; s.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(b, 2, f, 3); this.w = new J.JoltInterface(s); J.destroy(s); J.destroy(l0); J.destroy(l1);
    this.ps = this.w.GetPhysicsSystem(); this.bi = this.ps.GetBodyInterfaceNoLock(); this.a = new J.Vec3(0, 0, 0); this.b = new J.Vec3(0, 0, 0); this.r = new J.RVec3(0, 0, 0); this.qt = new J.Quat(0, 0, 0, 1); this.a.Set(0, -9.81, 0); this.ps.SetGravity(this.a); this.list = []; this.by = new Map(); this.tiles = new Map(); this.shapes = new Map(); this.free = []; this.t = 0;
    // who touched what, how hard
    const L = (this.L = new J.ContactListenerJS()), W = (p, c) => J.wrapPointer(p, c), key = p => W(p, J.Body).GetID().GetIndexAndSequenceNumber();
    L.OnContactValidate = () => J.ValidateResult_AcceptAllContactsForThisBodyPair; L.OnContactAdded = (p, q, m) => { const A = this.by.get(key(p)), B = this.by.get(key(q)); if (!A && !B) return; const mf = W(m, J.ContactManifold), n = mf.mWorldSpaceNormal, x = n.GetX(), y = n.GetY(), z = n.GetZ(), c = mf.GetWorldSpaceContactPointOn1(0), va = A ? A.v : null, vb = B ? B.v : null, sp = Math.abs(((va ? va.x : 0) - (vb ? vb.x : 0)) * x + ((va ? va.y : 0) - (vb ? vb.y : 0)) * y + ((va ? va.z : 0) - (vb ? vb.z : 0)) * z), at = [c.GetX(), c.GetY(), c.GetZ()]; if (A) { if (!A.hit || A.hit.speed < sp) A.hit = { n: [-x, -y, -z], speed: sp, other: B || null, at }; } if (B) { if (!B.hit || B.hit.speed < sp) B.hit = { n: [x, y, z], speed: sp, other: A || null, at }; } };
    L.OnContactPersisted = () => { }; L.OnContactRemoved = () => { }; this.ps.SetContactListener(L);
  }
  hull(pts) { const J = this.J, s = new J.ConvexHullShapeSettings(); for (const p of pts) { this.a.Set(p[0], p[1], p[2]); s.mPoints.push_back(this.a); } s.mMaxConvexRadius = .03; const r = s.Create(); if (r.HasError()) { note('hull: ' + r.GetError().c_str()); J.destroy(s); return null; } const o = r.Get(); o.AddRef(); J.destroy(s); return o; }
  // a jet: one hull for the body, one for the wings, one for each fin, balanced on its real centre
  jetShape(id, sets) {
    if (this.shapes.has(id)) return this.shapes.get(id); const J = this.J, c = new J.StaticCompoundShapeSettings(); this.a.Set(0, 0, 0); this.qt.Set(0, 0, 0, 1); for (const s of sets) { const h = this.hull(s); if (h) c.AddShapeShape(this.a, this.qt, h, 0); } let o = c.Create().Get(); o.AddRef(); const m = o.GetCenterOfMass(); this.b.Set(-m.GetX(), -m.GetY(), -m.GetZ()); const r = new J.OffsetCenterOfMassShape(o, this.b); r.AddRef(); this.shapes.set(id, r); return r;
  }
  make(shape, layer, mass, p, q, v, w, o = {}) {
    const J = this.J; this.r.Set(p.x, p.y, p.z); this.qt.Set(q.x, q.y, q.z, q.w); const s = new J.BodyCreationSettings(shape, this.r, this.qt, J.EMotionType_Dynamic, layer); s.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia; s.mMassPropertiesOverride.mMass = mass; s.mLinearDamping = o.drag ?? 0; s.mAngularDamping = o.spin ?? 0; s.mFriction = o.friction ?? .25; s.mRestitution = o.bounce ?? .2; s.mMaxLinearVelocity = 1500; s.mMaxAngularVelocity = 30; s.mMotionQuality = o.cast ? J.EMotionQuality_LinearCast : J.EMotionQuality_Discrete;
    const b = this.bi.CreateBody(s); J.destroy(s); const B = body(layer, { b, id: b.GetID(), mass }); B.key = B.id.GetIndexAndSequenceNumber(); B.p.copy(p); B.q.copy(q); B.v.copy(v || B.v); B.w.copy(w || B.w); this.bi.AddBody(B.id, J.EActivation_Activate); this.a.Set(B.v.x, B.v.y, B.v.z); this.b.Set(B.w.x, B.w.y, B.w.z); this.bi.SetLinearAndAngularVelocity(B.id, this.a, this.b); this.list.push(B); this.by.set(B.key, B); return B;
  }
  jet(id, sets, mass, p, q, v) { return this.make(this.jetShape(id, sets), JET, mass, p, q, v, null, { cast: 1, friction: .12, bounce: .35 }); }
  // a loose piece: a box of the given half size
  piece(size, mass, p, q, v, w, o = {}) { const k = size.map(x => Math.max(.08, x).toFixed(1)).join(); let s = this.shapes.get(k); if (!s) { const J = this.J; this.a.Set(...size.map(x => Math.max(.1, +(+x).toFixed(1)))); s = new J.BoxShape(this.a, .02, null); s.AddRef(); this.shapes.set(k, s); } return this.make(s, PIECE, mass, p, q, v, w, { friction: .7, bounce: .25, spin: .12, drag: .04, ...o }); }
  drop(B) { if (!B || !B.live) return; B.live = false; this.by.delete(B.key); const i = this.list.indexOf(B); if (i >= 0) this.list.splice(i, 1); this.bi.RemoveBody(B.id); this.bi.DestroyBody(B.id); }
  // pushes, in newtons at the centre, and the spin the controls ask for
  push(B, x, y, z) { this.a.Set(x, y, z); this.bi.AddForce(B.id, this.a, this.J.EActivation_Activate); }
  spin(B, x, y, z) { B.w.set(x, y, z); this.b.Set(x, y, z); this.bi.SetAngularVelocity(B.id, this.b); }
  setV(B, x, y, z) { B.v.set(x, y, z); this.a.Set(x, y, z); this.bi.SetLinearVelocity(B.id, this.a); }
  put(B, p, q) { B.p.copy(p); B.q.copy(q); this.r.Set(p.x, p.y, p.z); this.qt.Set(q.x, q.y, q.z, q.w); this.bi.SetPositionAndRotation(B.id, this.r, this.qt, this.J.EActivation_Activate); }
  // the ground: height tiles are laid only under things that are about to touch it
  ground(land) { if (this.land !== land) { this.land = land; this.sweep(); } }
  sweep() { for (const t of this.tiles.values()) this.lift(t); this.tiles.clear(); }
  lift(t) { this.bi.RemoveBody(t.id); this.bi.DestroyBody(t.id); }
  need(x, z) {
    const i = Math.floor(x / SPAN), j = Math.floor(z / SPAN), k = i + ',' + j, h = this.tiles.get(k); if (h) { h.t = this.t; return; } const J = this.J, S = new J.HeightFieldShapeSettings(), X = i * SPAN, Z = j * SPAN; S.mOffset.Set(0, 0, 0); S.mScale.Set(CELL, 1, CELL); S.mSampleCount = M; S.mBlockSize = 4; S.mBitsPerSample = 8; S.mHeightSamples.resize(M * M); const d = new Float32Array(J.HEAPF32.buffer, J.getPointer(S.mHeightSamples.data()), M * M); for (let b = 0, p = 0; b < M; b++) for (let a = 0; a < M; a++, p++) d[p] = this.land.at(X + a * CELL, Z + b * CELL);
    const r = S.Create(); if (r.HasError()) { note('tile: ' + r.GetError().c_str()); J.destroy(S); return; } const sh = r.Get(); this.r.Set(X, 0, Z); this.qt.Set(0, 0, 0, 1); const c = new J.BodyCreationSettings(sh, this.r, this.qt, J.EMotionType_Static, GROUND); c.mFriction = .6; c.mRestitution = .1; const o = this.bi.CreateBody(c); J.destroy(c); J.destroy(S); this.bi.AddBody(o.GetID(), J.EActivation_DontActivate); this.tiles.set(k, { id: o.GetID(), t: this.t });
    if (this.tiles.size > KEEP) { let w = null, m = 1e9; for (const [k2, t] of this.tiles) if (t.t < m) { m = t.t; w = k2; } this.lift(this.tiles.get(w)); this.tiles.delete(w); }
  }
  step(dt) {
    this.t += dt; const L = this.land; if (L) for (const B of this.list) { const g = B.p.y - L.at(B.p.x, B.p.z), r = B.kind === JET ? 160 : 60; if (g < r + Math.max(0, -B.v.y) * .1) { this.need(B.p.x, B.p.z); const x = B.p.x + B.v.x * .12, z = B.p.z + B.v.z * .12; if (Math.floor(x / SPAN) !== Math.floor(B.p.x / SPAN) || Math.floor(z / SPAN) !== Math.floor(B.p.z / SPAN)) this.need(x, z); } }
    for (const B of this.list) B.hit = null; this.w.Step(dt, dt > .02 ? 2 : 1); this.read();
  }
  read() { for (const B of this.list) { const b = B.b, p = b.GetPosition(); B.p.set(p.GetX(), p.GetY(), p.GetZ()); const q = b.GetRotation(); B.q.set(q.GetX(), q.GetY(), q.GetZ(), q.GetW()); const v = b.GetLinearVelocity(); B.v.set(v.GetX(), v.GetY(), v.GetZ()); const w = b.GetAngularVelocity(); B.w.set(w.GetX(), w.GetY(), w.GetZ()); } }
  shift(dx, dz) { this.sweep(); for (const B of this.list) { B.p.x += dx; B.p.z += dz; this.put(B, B.p, B.q); this.a.Set(B.v.x, B.v.y, B.v.z); this.b.Set(B.w.x, B.w.y, B.w.z); this.bi.SetLinearAndAngularVelocity(B.id, this.a, this.b); } }
  clear() { for (const B of [...this.list]) this.drop(B); this.sweep(); }
}
// the stand-in: the same calls, plain sums
const _a = V(), _q = Q();
class Simple {
  constructor() { this.list = []; this.jolt = false; } jetShape() { } make(k, m, p, q, v, w) { const B = body(k, { mass: m, F: V() }); B.p.copy(p); B.q.copy(q); v && B.v.copy(v); w && B.w.copy(w); this.list.push(B); return B; } jet(id, s, m, p, q, v) { return this.make(JET, m, p, q, v); } piece(s, m, p, q, v, w) { return this.make(PIECE, m, p, q, v, w); } drop(B) { if (!B) return; B.live = false; const i = this.list.indexOf(B); if (i >= 0) this.list.splice(i, 1); }
  push(B, x, y, z) { B.F.x += x; B.F.y += y; B.F.z += z; } spin(B, x, y, z) { B.w.set(x, y, z); } setV(B, x, y, z) { B.v.set(x, y, z); } put(B, p, q) { B.p.copy(p); B.q.copy(q); } ground(l) { this.land = l; } sweep() { } shift(dx, dz) { for (const B of this.list) { B.p.x += dx; B.p.z += dz; } } clear() { this.list.length = 0; }
  step(dt) {
    for (const B of this.list) {
      B.hit = null; B.v.addScaledVector(B.F, dt / B.mass); B.v.y -= 9.81 * dt; B.F.set(0, 0, 0); B.p.addScaledVector(B.v, dt); const a = B.w.length() * dt; if (a > 1e-6) { _q.setFromAxisAngle(_a.copy(B.w).normalize(), a); B.q.premultiply(_q).normalize(); }
      if (this.land) { const r = B.kind === JET ? 1.4 : .5, g = this.land.at(B.p.x, B.p.z) + r; if (B.p.y < g) { this.land.normal(B.p.x, B.p.z, _a); const s = -B.v.dot(_a); B.p.y = g; if (s > 0) { B.hit = { n: [_a.x, _a.y, _a.z], speed: s, other: null, at: [B.p.x, g - r, B.p.z] }; B.v.addScaledVector(_a, s * 1.3); if (B.kind === PIECE) { B.v.multiplyScalar(.72); B.w.multiplyScalar(.8); } } } }
    }
  }
}
// the points that matter of a jet's small model, sorted into body, wings and fins
export function jetHulls(g) {
  const P = g.attributes.position.array, S = [[], [], [], []]; for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2], a = Math.abs(x); S[a < 1.7 ? 0 : y > .95 && a < 4.8 && z > 1.5 ? (x > 0 ? 2 : 3) : 1].push([x, y, z]); }
  const D = []; for (let i = 0; i < 46; i++) { const y = 1 - (i + .5) / 23, r = Math.sqrt(1 - y * y), t = i * 2.39996; D.push([Math.cos(t) * r, y, Math.sin(t) * r]); } return S.filter(s => s.length > 5).map(s => { const o = new Set(); for (const d of D) { let m = -1e9, k = 0; s.forEach((p, i) => { const v = p[0] * d[0] + p[1] * d[1] + p[2] * d[2]; if (v > m) { m = v; k = i; } }); o.add(k); } return [...o].map(i => s[i]); });
}
export { GROUND, JET, PIECE };
