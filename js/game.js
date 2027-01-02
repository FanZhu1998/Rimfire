// The fight itself: who is in the air, what they are doing to each other, and how a sortie runs from the first radar contact to the last ace
import * as T from '../lib/three.module.min.js';
import { clamp, damp, rnd, sat, smooth, mix, pick, DEG } from './util.js';
import { JETS } from './jets.js';
import { L } from './land.js';
import { Flyer, Horizon, G } from './flight.js';
import { Pilot, route, guard, apart } from './pilot.js';
import { Arms, lead } from './arms.js';
import { Move, CALL, room } from './moves.js';
const V = () => new T.Vector3(), a = V(), b = V(), c = V(), d = V(), e = V(), q0 = new T.Quaternion(), m4 = new T.Matrix4(), UP = new T.Vector3(0, 1, 0), PULL = { x: 0, y: 1 };
// the metres that must be free ahead and behind before the autopilot starts one: nobody steers meanwhile, and some of them end slow, low or going back
const WAY = { barrel: [1400, 0], cobra: [1100, 0], leaf: [1300, 0], jturn: [500, 900], immel: [700, 0], split: [500, 1400] };
export const RAILS = { f22: 2, f35: 2, j20: 2, j35: 2, j16: 3 };
export class Craft {
  constructor(g, id, o) {
    this.g = g; this.id = id; this.side = o.side || 0; this.me = !!o.me; this.role = o.role || 'foe'; this.ace = this.role === 'ace'; this.max = this.hp = o.hp || 100; this.paint = o.paint || null; this.name = o.name || ''; this.live = true; this.ghost = 0; this.R = JETS[id].len * .40; this.drone = !!o.drone; if (this.drone) this.R = 5.5;
    a.copy(o.dir || V().set(0, 0, -1)).normalize(); m4.lookAt(b.set(0, 0, 0), a, UP); q0.setFromRotationMatrix(m4); this.fly = new Flyer(g.ph, g.land, id, o.spec ? { ...JETS[id], ...o.spec } : JETS[id], g.hulls[id], o.p, q0, a.multiplyScalar(o.v || 250)); this.want = V(); this.opt = {}; this.mind = this.me ? null : new Pilot(this, { skill: o.skill, role: this.role, mode: o.mode, slot: o.slot }); this.t = 0; this.hurtT = 9; this.last = null; this.jet = null; this.gunI = 0; this.railI = 0;
  }
  get p() { return this.fly.b.p; }
  get q() { return this.fly.b.q; }
  hurt(n, by, at, how) {
    if (!this.live || this.safe > 0) return; const g = this.g; if (this.me) { if (g.over) return; n *= how === 'missile' ? g.harm : 1; } else if (this.drone && how === 'gun') n *= 1.2; else if (this.ace && how === 'missile') n *= .8; this.hp -= n; this.hurtT = 0; this.last = by; g.on.hurt && g.on.hurt(this, n, by, at, how); if (this.hp <= 0) { this.hp = 0; g.down(this, by, how); }
  }
}
export class Game {
  // on: what the eyes and ears want to hear about
  constructor(ph, on = {}) { this.ph = ph; this.on = on; this.crafts = []; this.arms = new Arms(this); this.fx = null; this.snd = null; this.hulls = {}; this.H = new Horizon(); this.in = { x: 0, y: 0, boost: false, brake: false, gun: false, auto: false }; this.ease = 0; this.time = 0; this.want = V(); this.calm = true; this.lock = { t: null, k: 0 }; this.stat = null; this.w = V(); this.way = V(); this.k = 0; this.roll = 0; }
  field(land) { this.land = land; this.ph.ground(land); }
  clear() { this.arms.clear(); for (const c of this.crafts) this.remove(c); this.crafts.length = 0; this.ph.clear(); this.me = null; this.lock.t = null; this.lock.k = 0; }
  remove(c) { c.live = false; c.fly.gone(); this.on.gone && this.on.gone(c); }
  add(id, o) { const c = new Craft(this, id, o); this.crafts.push(c); this.on.born && this.on.born(c); return c; }
  start(id, o = {}) {
    this.clear(); const s = (o.hero && this.land.w.hero) || this.land.w.start, yaw = s[2] * DEG, dir = V().set(Math.sin(yaw), 0, -Math.cos(yaw)), p = V().set(s[0], s[3], s[1]); this.me = this.add(id, { side: 0, me: true, hp: 100, p, dir, v: 260, role: 'me' }); this.H.set(this.me.fly.f); this.cruise = !!o.hero; this.home = p.y; this.spec = 1; this.rails = Array.from({ length: RAILS[id] }, () => 1); this.flare = 1; this.over = false; this.won = false; this.mt = 0; this.gunT = 0; this.queue = []; this.pend = 0; this.score = 0; this.stat = { kills: 0, shots: 0, hits: 0, missiles: 0, mhits: 0, hurt: 0, t: 0 }; this.arms.shots = this.arms.hits = 0; if (o.wing) { c.crossVectors(dir, UP); this.wing = this.add(o.wing, { side: 0, role: 'wing', hp: 160, p: p.clone().addScaledVector(c, 36).addScaledVector(dir, -30), dir: dir.clone(), v: 260, skill: .55, mode: 'join' }); this.wing.mind.set('form'); } else this.wing = null; return this.me;
  }
  foes() { return this.crafts.filter(c => c.side === 1 && c.live); }
  foeOf(c) { let m = 1e9, r = null; for (const q of this.crafts) { if (q.side === c.side || !q.live) continue; let w = q.p.distanceTo(c.p); if (c.side === 1) w *= q.me ? .5 : 1.2; else if (q === this.lock.t) w *= 2.5; if (w < m) { m = w; r = q; } } if (this.calm && c.role === 'wing') return null; return r; }
  // only so many may come at you at once
  token(c) { let n = 0; for (const q of this.crafts) if (q !== c && q.side === 1 && q.live && q.mind && q.mind.mode === 'attack') n++; return n < this.tokens(); }
  tokens() { return this.ease > .62 ? 1 : this.ease > .25 ? 2 : 3; }
  missileToken(c) { let n = 0; for (const m of this.arms.M) if (m.side === 1 && !m.lost) n++; if (n >= (c.ace ? 2 : this.ease > .4 ? 1 : 2) || this.time - (this.lastM || -9) < mix(2.4, 8, this.ease) * (c.ace ? .55 : 1)) return !!(c.ace && c.mind.two && n < 2); this.lastM = this.time; return true; }
  muzzle(c, out) { const g = this.meta && this.meta[c.id] ? this.meta[c.id].gun : [0, 0, -5]; return out.set(g[0], g[1], g[2]).applyQuaternion(c.q).add(c.p); }
  gun(c, dir, dmg, spread) { this.muzzle(c, e); this.arms.shell(c, e, dir, dmg, 1000, spread); this.on.gun && this.on.gun(c, e); }
  launch(c, t, kind, side) { const M = this.meta && this.meta[c.id], rl = M ? (M.rails.length ? M.rails : [M.bay]) : [[1, -1, 0]], i = c.railI++, s = side || (i & 1 ? 1 : -1), r = rl[(i >> 1) % rl.length]; e.set(Math.max(.45, Math.abs(r[0])) * s, r[1] - .2, r[2]).applyQuaternion(c.q).add(c.p); b.copy(c.fly.u).multiplyScalar(-9).addScaledVector(c.fly.r, s * 4); const m = this.arms.missile(c, t, kind, e, b); this.on.launch && this.on.launch(m); return m; }
  flares(c) { this.arms.flares(c); this.on.flares && this.on.flares(c); }
  warn(m) { this.on.warn && this.on.warn(m); }
  missed(m) { this.on.missed && this.on.missed(m); }
  // ---- what the player can press
  fireMissile() { if (!this.me || !this.me.live) return 0; const i = this.rails.findIndex(r => r >= 1); if (i < 0) return -1; const t = this.lock.t; if (!t) return -2; if (this.lock.k < 1) { this.pend = 1.4; return 2; } this.rails[i] = 0; this.pend = 0; const m = this.launch(this.me, t, 'std'); m.lead = 1; this.stat.missiles++; return 1; }
  // the best few targets, near the nose first
  best(n, all) { const f = this.me.fly; return this.foes().map(t => { a.copy(t.p).sub(this.me.p); const r = a.length(), k = a.dot(f.f) / r; return { t, r, k, w: r * (all ? 1.6 - k * .6 : 2.4 - 1.4 * k) }; }).filter(o => (all || o.k > .5) && o.r < (all ? 4200 : 5200)).sort((x, y) => x.w - y.w).slice(0, n).map(o => o.t); }
  special() {
    const me = this.me; if (!me || !me.live || this.spec < 1) return -1; const id = me.id; if (id === 'j35') { this.spec = 0; me.ghost = 8; for (const m of this.arms.M) if (m.target === me) m.lost = true; this.on.special && this.on.special(id, []); return 1; }
    const n = { f22: 4, f35: 4, j20: 3, j16: 8 }[id], list = this.best(n, id === 'f35'); if (!list.length) return -2; this.spec = 0; const kind = { f22: 'quad', f35: 'around', j20: 'spear', j16: 'salvo' }[id], gap = { f22: .14, f35: .16, j20: .22, j16: .13 }[id]; for (let i = 0; i < n; i++) this.queue.push({ t: .02 + i * gap, kind, target: list[i % list.length], side: i & 1 ? 1 : -1 }); this.on.special && this.on.special(id, list); return 1;
  }
  evade() { const me = this.me; if (!me || !me.live || this.flare < 1) return -1; this.flare = 0; this.flares(me); if (me.move) return 1; this.roll = .92; this.rs = Math.abs(this.in.x) > .15 ? Math.sign(this.in.x) : Math.random() < .5 ? 1 : -1; return 1; }
  // two flicks of the stick the same way with Brake or Boost held: one of the old tricks. way: up, down, left or right
  trick(way, brake) {
    const me = this.me; if (!me || !me.live || me.move || this.over || this.time < (this.rest || 0)) return null; const kind = CALL[brake ? 'brake' : 'boost'][way], side = way === 'left' ? -1 : way === 'right' ? 1 : Math.abs(this.in.x) > .2 ? Math.sign(this.in.x) : Math.random() < .5 ? -1 : 1; const need = room(kind, me.fly); if (this.room(me) < need) return { kind, low: need }; this.roll = 0; this.perform(me, kind, side, this.H.u); return { kind };
  }
  perform(c, kind, side, up) { const m = (c.move = new Move(c, kind, side, up)); m.news = k => this.on.trick && this.on.trick(c, k); for (const q of this.arms.M) if (q.target === c && !q.lost && q.p.distanceTo(c.p) < 1300 && Math.random() < (kind === 'barrel' ? .8 : .6) * (c.me ? 1 : .6)) q.lost = true; m.news(kind); return m; }
  // how much air is under a jet, here and where it will be in the next few seconds
  room(c, far = 2.7, back = 0) { const v = c.fly.b.v, p = c.p, l = Math.hypot(v.x, v.z) || 1; let h = 0; for (let t = -back; t < far; t += .38) for (let s = -16; s < 17; s += 16) h = Math.max(h, this.land.top(p.x + v.x * t - v.z / l * s, p.z + v.z * t + v.x / l * s)); return p.y - h; }
  next() { const l = this.best(9, true); if (!l.length) return; const i = l.indexOf(this.lock.t); this.lock.t = l[(i + 1) % l.length]; this.lock.k = 0; this.lock.hold = 6; this.on.target && this.on.target(this.lock.t); }
  // ---- flying the player's jet
  pilot(dt) {
    const me = this.me, F = me.fly, I = this.in, W = this.want, U = this.H.u; let x = I.x, y = I.y; const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; } const o = { ref: U, speed: 255, boost: I.boost, brake: I.brake, tight: I.brake && n > .5, power: 1 }, mx = F.pull(o.tight ? 1.38 : 1), man = n > .06; this.hand = man ? 1.1 : Math.max(0, (this.hand || 0) - dt); const auto = I.auto && this.hand <= 0;
    // screen right and screen up
    c.crossVectors(F.vh, U).normalize(); const cv = v => Math.sign(v) * (Math.abs(v) * .45 + v * v * .55); W.set(0, 0, 0).addScaledVector(c, cv(x) * mx).addScaledVector(U, cv(y) * mx * (y < 0 ? .62 : 1));
    const t = this.lock.t && this.lock.t.live ? this.lock.t : null; let r = 1e9, off = 9; if (t) { r = lead(me.p, F.b.v, t.p, t.fly.b.v, 1000, d) * 1000; this.aim.copy(d).normalize(); r = t.p.distanceTo(me.p); off = Math.acos(clamp(this.aim.dot(F.f), -1, 1)); this.off = off; this.range = r; } else this.off = 9;
    if (me.move && me.move.own) for (const m of this.arms.M) if (m.target === me && !m.lost && !m.met && m.p.distanceTo(me.p) < 900) { m.met = true; m.lost = Math.random() < .6; } // one that comes in halfway through has the same trouble following
    if (me.move) { this.low = 0; this.o = o; if (me.move.step(dt, me.move.loop ? PULL : I)) { U.copy(me.move.top); return; } U.copy(me.move.top).addScaledVector(F.vh, -me.move.top.dot(F.vh)).normalize(); me.move = null; this.rest = this.time + .7; }
    if (auto && this.stunt(dt, t, r)) { this.low = 0; this.o = o; me.move.step(dt, I); U.copy(me.move.top); return; }
    if (auto) this.autopilot(dt, t, r, off, o);
    else if (t && !this.calm && r < 1700 && off < .30 && this.assist > 0) { // a light hand on the stick when the target is nearly in front
      F.toward(this.aim, this.w, 3.0, .85); a.copy(t.fly.b.v).sub(F.b.v); a.addScaledVector(this.aim, -a.dot(this.aim)).divideScalar(Math.max(r, 200)); this.w.addScaledVector(a, F.sp); const k = this.assist * smooth(.30, .10, off) * (1 - .55 * sat(n)) * (man && c.dot(this.w) * x + U.dot(this.w) * y < 0 ? .25 : 1); W.lerp(this.w, k * .8); }
    if (this.roll > 0) { this.roll -= dt; o.spin = 7.4 * this.rs; W.addScaledVector(c, this.rs * mx * .35).addScaledVector(U, mx * .15); }
    // close to the ground the computer has the last word, unless it was told not to
    this.low = this.guard === false && !auto ? 0 : guard(F, W, auto ? 32 : 13, auto ? .45 : .24, dt); if (this.low) o.spin = 0; if (F.sp < 105 && !I.boost) o.brake = false; F.fly(W, dt, o); this.H.move(F.vh, auto ? 0 : y, dt); this.o = o;
  }
  // the autopilot flies the old tricks as well, each where it helps: a missile about to arrive, a bandit on the tail or about to be overrun, or one that has slipped away to where nothing can lock on to him
  stunt(dt, t, r) {
    const me = this.me, F = me.fly; this.bold = (this.bold ?? 3) - dt; if (this.calm || this.cruise || this.over || this.roll > 0 || F.sp < 150 || this.time < (this.rest || 0)) return false;
    const S = { barrel: 0, cobra: 0, jturn: 0, immel: 0, split: 0, leaf: 0 }; let side = Math.random() < .5 ? 1 : -1, hunted = false; c.crossVectors(F.vh, this.H.u).normalize();
    // each missile is thought about once, when it is a second or two away
    for (const m of this.arms.M) if (m.target === me && !m.lost && !m.met) { b.copy(me.p).sub(m.p); const l = b.length(), v = (b.dot(m.v) - b.dot(F.b.v)) / l; if (l > 1300 || v < 60 || l / v > 1.9 || l / v < .3) continue; m.met = true; if (Math.random() < .12) continue; S.barrel += 1; if (b.dot(F.f) > 0) { S.split += .95; S.cobra += .8; S.immel += .85; } }
    if (this.bold < 0 && !this.in.gun && !this.arms.M.some(m => m.target === me && !m.lost)) {
      // someone sits behind: stop in the air and let him pass, or turn round to face him
      for (const q of this.foes()) { b.copy(q.p).sub(me.p); const l = b.length(); if (l < 140 || l > 1000 || b.dot(F.f) > -.5 * l || b.dot(q.fly.vh) > -.8 * l) continue; hunted = true; side = Math.sign(c.dot(b)) || 1; if (l < 540) S.cobra += 1; S.jturn += .8; S.barrel += .45; }
      if (t) { // the target: behind and high, behind and low (from high up, down is the better way), circling close by, or coming up much too fast
        b.copy(t.p).sub(me.p); const front = b.dot(F.f) / r, v = F.b.v.dot(b) / r - t.fly.b.v.dot(b) / r; this.away = front < .25 ? (this.away || 0) + dt : 0; if (this.away > .5) { side = Math.sign(c.dot(b)) || 1; if (front < -.3) { if (r > 320 && r < 1300) S.jturn += 1; if (r > 650 && r < 3400) S[b.y > (F.agl > 1300 ? 800 : -120) ? 'immel' : 'split'] += .9; } if (r < 1000) S.leaf += .7; }
        else if (front > .7 && r < 340 && v > 65) S.cobra += .9; }
    }
    let best = null, top = .5; for (const k in S) { const w = S[k] * (.75 + .5 * Math.random()); if (w < top || ((k === 'immel' || k === 'split' || k === 'leaf') && F.sp > 350)) continue; if (this.room(me, WAY[k][0] / F.sp, WAY[k][1] / F.sp) > room(k, F) + 30) { best = k; top = w; } }
    if (!best) return false; this.roll = 0; Object.assign(this.perform(me, best, side, this.H.u), { own: true, loop: best === 'cobra' && hunted && Math.random() < .35 }); this.bold = this.bold < 0 ? rnd(5, 9) : Math.max(this.bold, 2); this.away = 0; return true;
  }
  autopilot(dt, t, r, off, o) {
    const me = this.me, F = me.fly, W = this.want, D = this.w; let nose = 0, k = 2.6; if (this.cruise) { D.copy(F.vh); D.y = clamp((Math.max(this.home, this.floor(110)) - me.p.y) / 2400, -.06, .25); D.normalize(); k = 1; } else if (!t) { if (this.calm || !this.foes().length) { D.copy(F.vh); D.y = clamp((this.floor(320) - me.p.y) / 900, -.3, .4); D.normalize(); } else D.copy(F.vh).setY(0).normalize(); } else {
      a.copy(t.p).sub(me.p).divideScalar(r); const front = a.dot(F.f); if (r < 1500 && front > .4) { D.copy(this.aim); nose = .85; k = 3.4; } else D.copy(t.p).sub(me.p).addScaledVector(t.fly.b.v, Math.min(2.4, r / 650)).normalize(); o.speed = r > 1300 ? 330 : clamp(t.fly.sp + (r - 480) * .16, 165, 330); if (r > 2300 && front > .3) o.boost = true; if (r < 430 && F.sp > t.fly.sp + 15 && front > 0) o.brake = true; if (front < .2 && r < 1800) { o.brake = F.sp > 190; o.tight = true; }
      if (r < 190 && front > .5) { D.addScaledVector(this.H.u, .8).normalize(); }
      const m = this.arms.M.find(m => m.target === me && !m.lost && m.p.distanceTo(me.p) < 1300); if (m) { b.copy(m.p).sub(me.p).normalize(); D.crossVectors(b, UP); if (D.dot(F.vh) < 0) D.negate(); D.y += .25; D.normalize(); o.tight = m.p.distanceTo(me.p) < 700; nose = 0; k = 4; }
    }
    if ((this.k = (this.k + 1) % 4) === 0) { route(F, D, this.way, 5, 75); this.free = this.way.distanceToSquared(D) < 1e-6; } F.toward(this.free ? D : this.way, W, k, nose); if (t && nose && this.free) { a.copy(t.fly.b.v).sub(F.b.v); a.addScaledVector(D, -a.dot(D)).divideScalar(Math.max(r, 200)); W.addScaledVector(a, F.sp); } const mx = F.pull(o.tight ? 1.38 : 1), l = W.length(); if (l > mx) W.multiplyScalar(mx / l); apart(me, this, W);
    // roll over and pull rather than push when the turn is a hard one
    if (l > 60) o.ref = null;
  }
  floor(h) { const F = this.me.fly, p = F.b.p; let m = 0; for (let t = 0; t < 7; t += 1.4) m = Math.max(m, this.land.top(p.x + F.vh.x * F.sp * t, p.z + F.vh.z * F.sp * t)); return m + h; }
  sight(dt) { // which one is in the sights, and is the missile awake
    const me = this.me, F = me.fly, K = this.lock; K.hold = Math.max(0, (K.hold || 0) - dt); if (K.t && (!K.t.live)) { K.t = null; K.k = 0; } if (!K.hold && !this.in.auto || !K.t) { const n = this.best(1)[0] || (K.t ? null : this.best(1, true)[0]); if (n && n !== K.t) { let better = !K.t; if (K.t) { const s = t => { a.copy(t.p).sub(me.p); const r = a.length(); return r * (2.4 - 1.4 * a.dot(F.f) / r); }; better = s(n) < s(K.t) * .62; } if (better) { K.t = n; K.k = 0; this.on.target && this.on.target(n); } } }
    if (K.t) { a.copy(K.t.p).sub(me.p); const r = a.length(), k = a.dot(F.f) / r; K.r = r; if (k > .80 && r < 4300) { K.see = (K.see || 0) - dt; if (K.see < 0) { K.see = .2; a.divideScalar(r); K.clear = this.land.ray(me.p.x, me.p.y, me.p.z, a.x, a.y, a.z, r - 30) < 0; } K.k = K.clear ? Math.min(1, K.k + dt / (me.ghost > 0 ? .3 : .62)) : Math.max(0, K.k - dt); } else K.k = Math.max(0, K.k - dt * 1.6); }
  }
  // ---- one moment
  step(dt) {
    this.time += dt; const me = this.me; this.aim = this.aim || V(); if (me && me.live) {
      const h = me.hp / me.max; this.ease = damp(this.ease, clamp((this.base || 0) + smooth(.75, .15, h) * .75, 0, 1), .8, dt); this.harm = mix(1, .34, this.ease); me.hurtT += dt; if (me.hurtT > 5 && me.hp < me.max) me.hp = Math.min(me.max, me.hp + dt * (h < .35 ? 7 : 3)); me.ghost = Math.max(0, me.ghost - dt); for (let i = 0; i < this.rails.length; i++) { const r = this.rails[i]; if (r < 1) { this.rails[i] = Math.min(1, r + dt / 3.4); if (this.rails[i] >= 1) this.on.loaded && this.on.loaded(); break; } } this.flare = Math.min(1, this.flare + dt / 7); if (!this.calm) { const s = this.spec; this.spec = Math.min(1, s + dt / 26); if (s < 1 && this.spec >= 1) this.on.charged && this.on.charged(); } }
    for (const c of this.crafts) if (c.live) { c.t += dt; c.fly.sense(); if (c.fly.bang) { c.fly.bang = false; this.on.mach && this.on.mach(c); } if (!c.me) c.hurtT += dt; }
    if (me && me.live) {
      this.sight(dt); this.pilot(dt); this.gunT -= dt; if (this.in.gun && !this.calm && this.gunT <= 0) { this.gunT = this.gunT < -.1 ? 0 : this.gunT; this.gunT += 1 / 17; a.copy(me.fly.f); if (this.lock.t && this.off < (this.wide ? .075 : .055) && this.range < 1900) a.lerp(this.aim, .9).normalize(); this.gun(me, a, me.ghost > 0 ? 11 : 7.5, .0022); this.firing = .12; } this.firing = Math.max(0, (this.firing || 0) - dt);
      if (this.pend > 0) { this.pend -= dt; if (this.lock.t && this.lock.k >= 1) this.fireMissile(); }
      for (let i = this.queue.length - 1; i >= 0; i--) { const s = this.queue[i]; s.t -= dt; if (s.t <= 0) { this.queue.splice(i, 1); let t = s.target; if (!t || !t.live) t = this.best(1, me.id === 'f35')[0] || null; const m = this.launch(me, t, s.kind, s.side); m.lead = 1; this.stat.missiles++; } } }
    for (const c of this.crafts) if (c.live && !c.me) { c.mind.think(dt, this); if (c.move && !c.move.step(dt)) c.move = null; if (!c.move) c.fly.fly(c.want, dt, c.opt); }
    this.ph.step(dt); this.arms.step(dt); this.bumps(); this.on.step && this.on.step(dt); if (this.play && !this.calm) this.stat.t += dt; if (this.stat) { this.stat.shots = this.arms.shots; this.stat.hits = this.arms.hits; }
    for (let i = this.crafts.length - 1; i >= 0; i--) if (!this.crafts[i].live) this.crafts.splice(i, 1);
    if (me) { const p = me.p; let dx = 0, dz = 0; if (p.x > L + 9000) dx = -L; else if (p.x < -9000) dx = L; if (p.z > L + 9000) dz = -L; else if (p.z < -9000) dz = L; if (dx || dz) this.shift(dx, dz); }
  }
  shift(dx, dz) { this.ph.shift(dx, dz); this.arms.shift(dx, dz); for (const c of this.crafts) if (c.mind && c.mind.mode === 'cruise') { c.mind.goal.x += dx; c.mind.goal.z += dz; } this.on.shift && this.on.shift(dx, dz); }
  // touching the ground, or each other
  bumps() {
    for (const c of this.crafts) { const h = c.fly.b.hit; if (!h || !c.live) continue; if (c.me && this.over) continue; const v = h.speed; if (c.me) { if (h.other) { if (!(c.scr > this.time)) { c.scr = this.time + 1; this.on.bump && this.on.bump(c, h, 1); c.hurt(38, null, a.set(0, 0, 0), 'crash'); } } else if (v > 46) { c.hp = Math.min(c.hp, 1); c.safe = 0; this.on.bump && this.on.bump(c, h, 1); c.hurt(999, null, a.set(0, -1, 0), 'ground'); } else if (v > 3) { this.on.bump && this.on.bump(c, h, 0); if (!(c.scr > this.time)) { c.scr = this.time + .35; c.hurt(5 + v * .5, null, a.set(0, -1, 0), 'scrape'); } } } else if (h.other || v > 12) this.down(c, h.other ? this.me : c.last, h.other ? 'crash' : 'ground'); }
    for (const c of this.crafts) if (c.live && c.p.y < this.land.at(c.p.x, c.p.z) - 3) { if (c.me) { if (!this.over) { c.hp = 1; c.hurt(999, null, a.set(0, -1, 0), 'ground'); } } else this.down(c, c.last, 'ground'); }
  }
  down(c, by, how) { if (!c.live) return; c.live = false; if (c.me) { this.over = true; this.on.lost && this.on.lost(c, by, how); } else { if (c.side === 1 && this.stat) { this.stat.kills++; if (this.me && this.me.live && by === this.me) { this.spec = Math.min(1, this.spec + .22); this.me.hp = Math.min(this.me.max, this.me.hp + 9); } } this.on.down && this.on.down(c, by, how); } c.fly.gone(); if (this.lock.t === c) { this.lock.t = null; this.lock.k = 0; } }
}
