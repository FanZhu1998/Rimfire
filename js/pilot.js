// The minds in the other cockpits. Each wants something (come near, attack, shake someone off, go round again) and flies there with the same controls and limits as you
import * as T from '../lib/three.module.min.js';
import { clamp, damp, rnd, sat, smooth, mix, pick } from './util.js';
import { lead } from './arms.js';
const V = () => new T.Vector3(), a = V(), b = V(), c = V(), d = V(), e = V(), UP = new T.Vector3(0, 1, 0);
// a way round: the wished direction if it is free, or the nearest one that is
export function route(F, d, o, far = 5.5, m = 70, top = true) {
  const L = F.land, p = F.b.p, s = Math.max(F.sp, 160), yaw = Math.atan2(d.x, -d.z), pit = Math.asin(clamp(d.y, -1, 1)); let best = 1e9, by = yaw, bp = pit; for (let k = 0; k < 9; k++) { const dy = (k & 1 ? 1 : -1) * ((k + 1) >> 1) * .42 * (k ? 1 : 0); for (let j = 0; j < 4; j++) { const q = Math.max(pit, j ? -.05 : -2) + j * .30; if (q > 1.25) continue; const y = yaw + dy, cq = Math.cos(q), x = Math.sin(y) * cq, z = -Math.cos(y) * cq, u = Math.sin(q); let bad = 0; for (let i = 1; i < 7; i++) { const t = far * i / 6, X = p.x + x * s * t, Z = p.z + z * s * t, h = (top ? L.top(X, Z) : L.at(X, Z)) + m - (p.y + u * s * t); if (h > 0) bad += h * (7 - i); } const w = bad * .02 + Math.abs(dy) * 1.0 + j * .42; if (w < best) { best = w; by = y; bp = q; } if (!k && !j && !bad) return o.copy(d); } } const cq = Math.cos(bp); return o.set(Math.sin(by) * cq, Math.sin(bp), -Math.cos(by) * cq);
}
// the last word before the ground belongs to the computer
export function guard(F, want, m, wait, dt) { if (F.escape(want, wait, m)) { F.hold = Math.max(0, (F.hold || 0) - dt); if (!F.hold) return 0; } else F.hold = .22; e.copy(UP).addScaledVector(F.vh, -F.vh.y); if (e.lengthSq() < .015) e.copy(F.ld); want.copy(e.normalize()).multiplyScalar(F.pull() * 1.06); return 1; }
// do not fly into each other
export function apart(c, g, want, k = 1) { const F = c.fly; for (const q of g.crafts) { if (q === c || !q.live) continue; _p.copy(q.p).sub(c.p); const r = _p.length(); if (r > 900) continue; _v.copy(q.fly.b.v).sub(F.b.v); const v2 = _v.lengthSq(), t = v2 > 1 ? clamp(-_p.dot(_v) / v2, 0, 1.7) : 0; _p.addScaledVector(_v, t); const m = _p.length(), room = c.side === q.side ? 32 : 58; if (m < room && (t > 0 || r < room)) { if (m < 4) _p.copy(F.ld).multiplyScalar(-1); _p.addScaledVector(F.vh, -_p.dot(F.vh)); const l = _p.length(); if (l < .01) _p.copy(F.ld).multiplyScalar(-1); else _p.divideScalar(l); want.addScaledVector(_p, -F.pull() * k * (1 - m / room * .5) * sat(1.7 - t)); } } }
const _p = V(), _v = V();
export class Pilot {
  constructor(c, o = {}) { this.c = c; this.skill = o.skill ?? .5; this.role = o.role || 'foe'; this.mode = o.mode || 'join'; this.t = 0; this.w = V(); this.goal = V(); this.dir = V().copy(c.fly.f); this.way = V().copy(c.fly.f); this.k = Math.random() * 5 | 0; this.side = Math.random() < .5 ? 1 : -1; this.gun = 0; this.burst = 0; this.wait = rnd(1.5, 4); this.o = { speed: 240 }; this.jink = 0; this.flare = rnd(3, 7); this.slot = o.slot || null; this.hold = 0; this.heat = 0; }
  set(m) { this.mode = m; this.t = 0; this.side = Math.random() < .5 ? 1 : -1; this.jink = rnd(1.4, 2.8); this.goal.set(0, 0, 0); }
  // who is behind me, near and pointing at me
  tail(g) { const F = this.c.fly; for (const q of g.crafts) { if (q.side === this.c.side || !q.live) continue; a.copy(this.c.p).sub(q.p); const r = a.length(); if (r > 1900) continue; a.divideScalar(r); if (q.fly.f.dot(a) > .93 && F.vh.dot(a) > .2) return q; } return null; }
  think(dt, g) {
    const c = this.c, F = c.fly, me = c.p, o = this.o, d = this.dir, s = this.skill; this.t += dt; this.wait -= dt; this.flare -= dt; o.boost = o.brake = o.tight = 0; o.speed = 235; o.power = 1; let T = c.aim && c.aim.live ? c.aim : (c.aim = g.foeOf(c)), k = 2.4, nose = 0, pull = .62 + .3 * s; if (!T) { this.formation(g, d, o); } else {
      a.copy(T.p).sub(me); const r = a.length(); b.copy(a).divideScalar(r); const front = F.f.dot(b), behind = T.fly.vh.dot(b);
      if (this.role === 'wing' && this.mode !== 'attack' && this.mode !== 'evade' && this.t > (g.calm ? 1e9 : 5)) this.set('attack');
      switch (this.mode) {
        case 'join': // come in from far away, towards a point a little to one side
          d.copy(b).addScaledVector(c3(b), this.side * .22).normalize(); o.speed = r > 3000 ? 330 : 260; o.boost = r > 4200; if (r < 1500 || this.t > 16) this.set(g.token(c) ? 'attack' : 'cruise'); break;
        case 'cruise': { // stay in the player's neighbourhood, mostly ahead of him, and look dangerous
          if (this.goal.lengthSq() === 0 || this.t > 5 || this.goal.distanceTo(me) < 500) { const f = T.fly.vh, R = rnd(1100, 2300), h = rnd(-.8, .8); this.goal.copy(T.p).addScaledVector(T.fly.b.v, 2.5); this.goal.x += (f.x * Math.cos(h) - f.z * Math.sin(h)) * R; this.goal.z += (f.z * Math.cos(h) + f.x * Math.sin(h)) * R; this.goal.y = Math.max(g.land.top(this.goal.x, this.goal.z) + rnd(180, 620), T.p.y + rnd(-260, 320)); this.t = 0; if (g.token(c)) { this.set('attack'); break; } }
          d.copy(this.goal).sub(me).normalize(); o.speed = clamp(T.fly.sp * .92, 190, 270); o.boost = r > 3600; if (this.tail(g)) this.set('evade'); break; }
        case 'attack': { // get behind, lead the shot
          const sp = 1000, tm = lead(me, F.b.v, T.p, T.fly.b.v, sp, e); if (r < 1500 && front > .5) { d.copy(e).normalize(); nose = .8; k = 3.4; } else { d.copy(a).addScaledVector(T.fly.b.v, Math.min(2.2, r / 700)).normalize(); k = 2.8; } o.speed = r > 1300 ? 320 : clamp(T.fly.sp + (r - 520) * .12, 170, 330); o.boost = r > 2400 && front > .4; o.brake = r < 420 && F.sp > T.fly.sp + 20;
          if (r < 260) { this.set('break'); break; } if (this.t > (this.role === 'ace' ? 15 : this.role === 'wing' ? 12 : 8 + 5 * s)) { this.set('break'); break; } if (this.role !== 'ace' && this.tail(g) && Math.random() < dt * (.5 + s)) this.set('evade');
          this.shoot(dt, g, T, r, front, b, e); break; }
        case 'break': { // fly through and away, then come again
          if (this.goal.lengthSq() === 0) { this.goal.copy(F.vh).addScaledVector(c3(F.vh), this.side * rnd(.5, 1.3)); this.goal.y = rnd(.05, .45); this.goal.normalize(); } d.copy(this.goal); o.boost = this.t < 2.2; o.speed = 320; if (this.t > 3.6 + 2 * (1 - s)) this.set(this.role === 'ace' || this.role === 'wing' || g.token(c) ? 'attack' : 'cruise'); break; }
        case 'evade': { // weave. Never as hard as the wings would allow, so that a good pilot can stay with them
          this.jink -= dt; if (this.jink < 0) { this.side *= -1; this.jink = rnd(1.5, 3.1); this.rise = rnd(-.35, .5); if (Math.random() < .25 + .25 * s) { this.roll = .8; } } d.copy(F.vh).addScaledVector(c3(F.vh), this.side * (1.0 + .5 * s)); d.y = this.rise || 0; d.normalize(); pull = .46 + .36 * s; o.speed = 235; o.boost = this.t > 1 && this.t < 2.2 && s > .4; const q = this.tail(g); if (this.t > 4 && !q) this.set(this.role === 'ace' ? 'attack' : 'cruise'); if (this.t > 9 && this.role !== 'foe' || this.t > 14) this.set('break'); break; }
      }
      const m = g.arms.M.find(m => m.target === c && !m.lost && m.p.distanceTo(me) < 1500);
      // an ace knows the old tricks as well. With someone close on his tail he stops in the air and lets him shoot past, and with no flares left he rolls round a missile
      if (this.role === 'ace' && !g.calm) { this.show = (this.show ?? rnd(5, 10)) - dt; this.dodge = (this.dodge ?? rnd(6, 12)) - dt; const hot = this.dodge < 0 && m && this.flare > 0 && m.p.distanceTo(me) < 1000, tail = this.show < 0 && front < -.5 && behind < -.7 && r > 140 && r < 760; if ((hot || tail) && !c.move && g.room(c) > 170) { g.perform(c, hot ? 'barrel' : r < 520 ? 'cobra' : Math.random() < .6 ? 'jturn' : 'barrel', this.side, F.u); if (hot) this.dodge = rnd(13, 22); else { this.show = rnd(11, 19); this.set('attack'); } } }
      // a missile is coming
      if (m) { if (this.flare < 0 && (this.role === 'ace' || Math.random() < s * .5)) { g.flares(c); this.flare = this.role === 'ace' ? 9 : 14; } else if (this.flare < 0) this.flare = 2; b.copy(m.p).sub(me).normalize(); a.crossVectors(b, UP).multiplyScalar(this.side); d.copy(a).addScaledVector(F.vh, .25); d.y += .2; d.normalize(); pull = .7 + .3 * s; o.tight = s > .75 ? 1 : 0; }
    }
    if ((this.k = (this.k + 1) % 5) === 0) { route(F, d, this.way, 5, this.role === 'wing' ? 90 : 75); this.free = this.way.distanceToSquared(d) < 1e-6; } const go = this.free ? d : this.way; F.toward(go, this.w, k, nose); if (T && this.mode === 'attack' && nose) this.w.addScaledVector(c3b(T, me, F, d), F.sp); const m = F.pull(o.tight ? 1.38 : 1) * pull, l = this.w.length(); if (l > m) this.w.multiplyScalar(m / l); apart(c, g, this.w); this.low = guard(F, this.w, 34, .5, dt); if (this.roll > 0) { this.roll -= dt; o.spin = 7.4 * this.side; } else o.spin = 0; if (this.low) o.spin = 0; c.want = this.w; c.opt = o;
  }
  formation(g, d, o) { const L = g.lead || g.me, c = this.c; if (!L || L === c) { d.copy(c.fly.vh).setY(0).normalize(); return; } const F = L.fly, s = this.slot || [34, 4, 30]; a.copy(F.vh).setY(0).normalize(); b.crossVectors(a, UP); e.copy(L.p).addScaledVector(b, s[0]).addScaledVector(a, -s[2]); e.y += s[1]; const q = e.sub(c.p), al = q.dot(a), r = q.length(); if (r < 260) { q.addScaledVector(a, 320); o.speed = clamp(F.sp + al * .55, 120, 480); o.boost = al > 90; o.brake = al < -40; } else { o.speed = clamp(F.sp + r * .12, 200, 480); o.boost = r > 500; } d.copy(q).normalize(); }
  shoot(dt, g, T, r, front, b, e) {
    const c = this.c, F = c.fly, s = this.skill; if (g.calm) return; this.burst -= dt; const an = F.f.dot(a.copy(e).normalize());
    if (this.burst > 0) { this.gun -= dt; if (this.gun < 0) { this.gun = .075; g.gun(c, a, T.me ? 3.3 * g.harm : 5, .010 + .012 * (1 - s)); } } else if (r < 1050 && an > .992 && this.wait < 1.2 && this.burst < -.9 - 1.5 * (1 - s)) { this.burst = rnd(.45, .8) + .3 * s; this.gun = 0; }
    if (this.wait < 0 && r > 700 && r < 3400 && front > .86 && T.fly.agl > 25 && !(T.ghost > 0)) { if (T.me ? g.missileToken(c) : Math.random() < .5) { g.launch(c, T, this.role === 'ace' ? 'ace' : this.role === 'wing' ? 'wing' : 'foe'); if (this.role === 'ace' && c.hp < c.max * .55 && !this.two) { this.two = 1; this.wait = .55; } else { this.two = 0; this.wait = this.role === 'wing' ? rnd(6, 10) : rnd(4, 7.5) * (1.3 - .5 * s); } } else this.wait = .6; }
  }
}
const _c3 = V(), _c4 = V(), _c5 = V(); function c3(v) { return _c3.crossVectors(v, UP).normalize(); }
// how fast the line to the target turns, so that the guns do not trail behind
function c3b(T, me, F, d) { _c4.copy(T.p).sub(me); const r2 = Math.max(_c4.lengthSq(), 1e4); _c5.copy(T.fly.b.v).sub(F.b.v); const k = _c5.dot(d); return _c5.addScaledVector(d, -k).divideScalar(Math.sqrt(r2)); }
