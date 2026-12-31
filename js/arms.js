// Cannon shells, missiles and flares
import * as T from '../lib/three.module.min.js';
import { clamp, damp, rnd, sat } from './util.js';
const V = () => new T.Vector3(), a = V(), b = V(), c = V(), d = V(), NB = 260;
// v: top speed. a: how fast it gets there. turn: hardest turn, m/s². dmg: harm. rate: smoke
export const MISSILES = {
  std: { v: 800, a: 560, turn: 360, life: 8, dmg: 100, fuse: 10, n: 4.2 }, foe: { v: 550, a: 340, turn: 160, life: 8.5, dmg: 27, fuse: 9, n: 3.2 }, ace: { v: 610, a: 390, turn: 195, life: 8.5, dmg: 29, fuse: 9, n: 3.4 }, wing: { v: 760, a: 520, turn: 260, life: 8, dmg: 55, fuse: 9, n: 3.6 },
  quad: { v: 840, a: 620, turn: 420, life: 9, dmg: 110, fuse: 10, n: 4.4 }, around: { v: 780, a: 420, turn: 760, life: 9, dmg: 110, fuse: 11, n: 5, hook: 1 }, spear: { v: 1300, a: 900, turn: 560, life: 9, dmg: 190, fuse: 12, n: 4.4, big: 1 }, salvo: { v: 760, a: 560, turn: 400, life: 8, dmg: 70, fuse: 10, n: 4.2 }
};
export class Arms {
  constructor(g) { this.g = g; this.B = Array.from({ length: NB }, () => ({ on: false, p: V(), v: V(), o: V(), t: 0, side: 0, dmg: 0, by: null })); this.i = 0; this.M = []; this.F = []; this.shots = 0; this.hits = 0; }
  clear() { for (const s of this.B) s.on = false; for (const m of this.M) m.trail && m.trail.end(); this.M.length = 0; this.F.length = 0; }
  shift(dx, dz) { for (const s of this.B) { s.p.x += dx; s.p.z += dz; s.o.x += dx; s.o.z += dz; } for (const m of this.M) { m.p.x += dx; m.p.z += dz; } for (const f of this.F) { f.p.x += dx; f.p.z += dz; } }
  shell(by, p, dir, dmg, speed, spread) { const s = this.B[this.i = (this.i + 1) % NB]; s.on = true; s.p.copy(p); s.o.copy(p); s.v.copy(dir).multiplyScalar(speed); s.v.x += rnd(-spread, spread) * speed; s.v.y += rnd(-spread, spread) * speed; s.v.z += rnd(-spread, spread) * speed; s.v.add(by.fly.b.v); s.t = 0; s.side = by.side; s.dmg = dmg; s.by = by; if (by.me) this.shots++; }
  missile(by, target, kind, p, push) {
    const k = MISSILES[kind], m = { k, kind, by, side: by.side, target, p: p.clone(), v: by.fly.b.v.clone().addScaledVector(push, 1), f: by.fly.f.clone(), t: 0, lit: false, lost: !target, blind: 0, trail: null, near: 1e9, see: Math.random() * .2 }; this.M.push(m); if (target && target.me) this.g.warn && this.g.warn(m); return m;
  }
  flares(by) { const f = by.fly, n = 10; for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1; this.F.push({ p: by.p.clone().addScaledVector(f.f, -4), v: f.b.v.clone().multiplyScalar(.82).addScaledVector(f.r, s * rnd(22, 60)).addScaledVector(f.u, rnd(-52, -8)), t: -i * .055, by, side: by.side, life: rnd(2.4, 3.4), trail: null }); } for (const m of this.M) if (m.target === by && !m.lost && m.p.distanceTo(by.p) < 3200 && Math.random() < (by.me ? .96 : by.ace ? .8 : .5)) { m.target = this.F[this.F.length - 1 - ((Math.random() * n) | 0)]; m.fooled = true; } }
  step(dt) {
    const g = this.g, land = g.land; for (const s of this.B) if (s.on) {
      s.t += dt; s.o.copy(s.p); s.p.addScaledVector(s.v, dt); s.v.y -= 9.81 * dt; if (s.t > 1.9) { s.on = false; continue; } const h = land.at(s.p.x, s.p.z); if (s.p.y < h) { s.on = false; a.set(s.p.x, h, s.p.z); g.fx && g.fx.dust(a, s.v, .7); continue; }
      for (const q of g.crafts) { if (q.side === s.side || !q.live) continue; const R = q.R * (q.me ? .62 : 1.05); a.copy(q.p).addScaledVector(q.fly.b.v, -dt).sub(s.o).negate(); b.copy(s.p).sub(q.p); c.copy(b).sub(a); const L = c.lengthSq(), k = L > 0 ? clamp(-a.dot(c) / L, 0, 1) : 0; d.copy(a).addScaledVector(c, k); const l = d.length(); if (l < R) { s.on = false; if (s.by.me) this.hits++; q.hurt(s.dmg, s.by, d, 'gun'); break; } if (q.me && !s.zip && l < 40) { s.zip = 1; g.snd && g.snd.zip(l); } }
    }
    for (let i = this.M.length - 1; i >= 0; i--) if (!this.fly(this.M[i], dt)) { const m = this.M[i]; m.gone = true; m.trail && m.trail.end(); this.M.splice(i, 1); }
    for (let i = this.F.length - 1; i >= 0; i--) { const f = this.F[i]; f.t += dt; if (f.t < 0) { f.p.addScaledVector(f.by.fly.b.v, dt); continue; } f.v.multiplyScalar(Math.exp(-1.15 * dt)); f.v.y -= 9.81 * .75 * dt; f.p.addScaledVector(f.v, dt); if (f.t > f.life || f.p.y < land.at(f.p.x, f.p.z)) { f.gone = true; f.trail && f.trail.end(); this.F.splice(i, 1); } }
  }
  fly(m, dt) {
    const g = this.g, k = m.k; m.t += dt; if (m.t > k.life) { g.fx && g.fx.pop(m.p, m.v); return false; }
    if (m.t < .22) { m.v.y -= 16 * dt; m.p.addScaledVector(m.v, dt); return true; } if (!m.lit) { m.lit = true; g.snd && g.snd.launch(m); }
    let sp = m.v.length(); a.copy(m.v).divideScalar(sp); sp = Math.min(Math.max(sp, k.v * .5), Math.max(sp, 0) + k.a * dt); if (m.v.length() + k.a * dt < k.v) sp = m.v.length() + k.a * dt; else sp = damp(m.v.length(), k.v, 2, dt); const q = m.target;
    if (q && !m.lost) {
      const tp = q.p, tv = q.fly ? q.fly.b.v : q.v; b.copy(tp).sub(m.p); const r = b.length(); c.copy(tv).sub(m.v); const close = -c.dot(b) / Math.max(r, 1);
      if (q.gone || q.live === false) m.lost = true;
      if (q.ghost > 0 && !q.me === !!m.by.me) m.lost = true;
      // it cannot see through a mountain
      m.see -= dt; if (m.see < 0) { m.see = .16; d.copy(b).divideScalar(r); const h = g.land.ray(m.p.x, m.p.y, m.p.z, d.x, d.y, d.z, r - 40); m.blind = h > 0 ? m.blind + 1 : 0; if (m.blind > 3 && !m.by.me) m.lost = true; }
      const ca = a.dot(b) / Math.max(r, 1); if (ca < (k.hook && m.t < 2.4 ? -1.1 : m.t < .8 ? -.2 : .05) && r > 30) m.lost = true;
      // turn in step with the line of sight, so that both arrive together
      d.copy(b).cross(c).divideScalar(Math.max(r * r, 1)); const w = d.cross(a).multiplyScalar(k.n * Math.max(close, 200)); if (m.t < 1.1 || ca < .7) { b.divideScalar(r); w.addScaledVector(b, sp * 3.2).addScaledVector(a, -sp * 3.2 * ca); } const l = w.length(), lim = k.turn * sat((m.t - .15) / .5); if (l > lim) w.multiplyScalar(lim / l); a.multiplyScalar(sp).addScaledVector(w, dt).normalize();
    } else if (m.t > .6) { a.y -= .06 * dt; a.normalize(); if (m.lost && m.t > 2.2 && !m.dud) { m.dud = 1; k.life; m.t = Math.max(m.t, k.life - 1.6); } }
    m.f.copy(a); b.copy(m.p); m.v.copy(a).multiplyScalar(sp); m.p.addScaledVector(m.v, dt);
    // near enough counts
    for (const q of g.crafts) { if (q.side === m.side || !q.live) continue; if (q !== m.target && q.me) continue; c.copy(b).sub(a.copy(q.p).addScaledVector(q.fly.b.v, -dt)); d.copy(m.p).sub(q.p); a.copy(d).sub(c); const L = a.lengthSq(), t = L > 0 ? clamp(-c.dot(a) / L, 0, 1) : 0; c.addScaledVector(a, t); const r = c.length(); if (r < k.fuse) { m.p.copy(q.p).add(c); g.fx && g.fx.blast(m.p, q.fly.b.v, k.big ? 1.3 : 1); q.hurt(k.dmg, m.by, c, 'missile'); return false; } if (q === m.target) { if (r < m.near) m.near = r; else if (m.near < 120 && !m.miss) { m.miss = 1; if (q.me) g.missed && g.missed(m); } } }
    const h = g.land.top(m.p.x, m.p.z); if (m.p.y < h) { m.p.y = h; g.fx && g.fx.ground(m.p, m.v, 1); return false; } return true;
  }
}
// where to point so that a shell meets the target
export function lead(p, v, tp, tv, speed, out) { a.copy(tp).sub(p); b.copy(tv).sub(v); let t = a.length() / speed; for (let i = 0; i < 3; i++) t = c.copy(a).addScaledVector(b, t).length() / speed; out.copy(a).addScaledVector(b, t); out.y += 4.9 * t * t; return t; }
