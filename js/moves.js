// The old tricks of the air shows. They have no button: two quick flicks of the stick the same way while Brake or Boost is held call one up.
// For as long as one runs, the flight computer lets go of its limits. The jet is turned and pushed along a figure worked out beforehand; Jolt still moves it, and the ground is still hard
import * as T from '../lib/three.module.min.js';
import { clamp, sat, smooth, mix } from './util.js';
const V = () => new T.Vector3(), UP = new T.Vector3(0, 1, 0), f = V(), u = V(), r = V(), A = V(), h = V(), PI = Math.PI, S = (a, b, x) => smooth(a, b, x);
// need: metres of clear air below. use: what it is good for in a fight
export const MOVES = {
  cobra: { name: 'Pugachev\u2019s Cobra', need: 45, use: 'The jet rears up and stands on its tail. Whoever is behind you flies past.' },
  kulbit: { name: 'Kulbit', need: 45, use: 'Keep the nose coming up in a Cobra and it goes all the way round.' },
  leaf: { name: 'Falling leaf', need: 330, use: 'Drops flat and turns once around, so your guns sweep the whole sky.' },
  jturn: { name: 'J-turn', need: 70, use: 'Turns around on the spot to face the one behind you.' },
  barrel: { name: 'Barrel roll', need: 35, use: 'A corkscrew round your own path. Hard to hit, and missiles lose you.' },
  immel: { name: 'Immelmann turn', need: 45, use: 'Half a loop up and half a roll: higher, and going back the way you came.' },
  split: { name: 'Split-S', need: 520, use: 'Over on your back and down through half a loop: a fast way out.' }
};
// the faster it goes, and the steeper down, the more room it takes
export const room = (kind, F) => Math.round((MOVES[kind].need * (kind === 'split' ? Math.max(1, (F.sp / 250) ** 1.75) : 1) + Math.max(0, -F.b.v.y) * 1.2) / 10) * 10;
// which flick calls which: first with Brake held, then with Boost
export const CALL = { brake: { up: 'cobra', down: 'leaf', left: 'jturn', right: 'jturn' }, boost: { up: 'immel', down: 'split', left: 'barrel', right: 'barrel' } };
export class Move {
  // s: to the right (1) or to the left (-1). up: what the pilot sees as up
  constructor(c, kind, s, up = UP) {
    const F = c.fly; this.c = c; this.kind = kind; this.s = s; this.t = 0; this.v = F.sp; this.f = F.vh.clone(); this.r = V().crossVectors(this.f, up); if (this.r.lengthSq() < .01) this.r.crossVectors(this.f, F.u); this.r.normalize(); this.u = V().crossVectors(this.r, this.f).normalize(); this.al = clamp(F.al, -.2, .5); this.ang = 0; this.over = 0; this.vap = 0;
    // flat on the map, for the figures that are about turning round
    this.h = V().copy(this.f).setY(0); if (this.h.lengthSq() < .05) this.h.copy(F.u).setY(0); this.h.normalize(); this.k = V().crossVectors(this.h, UP).normalize();
    // what the eye behind the jet looks along, what it takes for up, and how far the jet is off its own line
    this.look = this.f.clone(); this.top = this.u.clone(); this.off = V(); this.free = false; this.firm = 0; F.qh = null;
  }
  // nose: which way the jet points, lift: where its back points
  tip(a, b, up) { const c = Math.cos(a), n = Math.sin(a); f.copy(b).multiplyScalar(c).addScaledVector(up, n); u.copy(up).multiplyScalar(c).addScaledVector(b, -n); }
  bank(a) { r.crossVectors(f, u); u.multiplyScalar(Math.cos(a)).addScaledVector(r, Math.sin(a)); }
  // one moment of it. false: it is over, and the wings have to do the work again. whoever steers hard for a moment breaks off the long ones
  step(dt, I) {
    const F = this.c.fly, o = { boost: 0, brake: 0 }; this.t += dt; this.dt = dt; A.set(0, 0, 0); if (I) { const m = Math.hypot(I.x, I.y); if (m < .3) this.free = true; this.firm = this.free && this.t > .9 && m > .7 ? this.firm + dt : 0; } const on = this[this.kind](this.t, F, F.b.v, o, I); if (on === false) { F.lift = 9.81; return false; } F.figure(f, u, A, dt, o); return true;
  }
  // the nose comes up past the vertical, the whole belly stops the air, and it drops back on the same line
  cobra(t, F, v, o, I) {
    if (!this.over && t > .58 && t < 1.0 && I && I.y > .55) { this.over = t; this.a0 = this.ang; this.kind = 'kulbit'; this.news && this.news('kulbit'); return this.kulbit(t, F, v, o); }
    const a = (this.ang = t < .96 ? mix(this.al, 2.06, S(0, .66, t)) : mix(2.06, .09, S(.96, 2.0, t))); this.tip(a, this.f, this.u); const s = v.dot(this.f); A.addScaledVector(this.f, -clamp((s - 92) * 3, 0, 98) * S(.10, .45, t) * (1 - S(1.3, 1.8, t)) + 22 * S(1.5, 2, t)).addScaledVector(this.u, 9 * Math.sin(Math.min(t, 2) * PI)); this.drift(v, this.f); this.vap = S(.08, .3, t) * (1 - S(1.0, 1.7, t)) * sat(s / 130); o.brake = t < 1.2; o.boost = t > 1.25; return t < 2.05;
  }
  // carried on: right over backwards, round in its own length
  kulbit(t, F, v, o) {
    const q = t - this.over, a = mix(this.a0, 2 * PI + .08, (S(-.15, 1.35, q) - .028) / .972); this.ang = a; this.tip(a, this.f, this.u); const s = v.dot(this.f); A.addScaledVector(this.f, -clamp((s - 74) * 3, -20, 98) * (1 - S(1.0, 1.4, q))).addScaledVector(this.u, (34 * Math.sin(sat(q / 1.4) * 2 * PI) - v.dot(this.u)) * 3); this.drift(v, this.f, 1); this.vap = (1 - S(.6, 1.2, q)) * sat(s / 130); o.boost = q > .5; return q < 1.45;
  }
  // it stalls on purpose, falls flat, rocks from side to side and turns once around on the way down
  leaf(t, F, v, o) {
    const gap = this.c.p.y - F.land.top(this.c.p.x, this.c.p.z); if (t < 4.1 && !this.cut && (gap < 120 || this.firm > .25)) this.cut = t; const e = this.cut ? this.cut : 4.1, x = t - e, w = 2 * PI * S(.75, 4.15, Math.min(t, e)) * this.s, rk = S(.8, 1.5, t) * (1 - S(e - .5, e + .1, t)), p = 2 * PI * (t - .9) / 1.34;
    const low = this.cut ? .05 : -.62, el = x < 0 ? mix(mix(Math.asin(clamp(this.f.y, -1, 1)) + this.al, 1.02, S(0, .7, t)), .30 + .13 * Math.sin(p * .5), S(.8, 1.7, t)) : mix(.30, low, S(0, .55, x)) * (1 - S(.95, 1.5, x) * .0); h.copy(this.h).multiplyScalar(Math.cos(w)).addScaledVector(this.k, Math.sin(w)); this.tip(el, h, UP); this.bank(.66 * Math.sin(p) * rk);
    if (x < 0) { A.copy(this.h).multiplyScalar(mix(this.v, 34, S(0, 1.8, t))).addScaledVector(this.k, 15 * Math.cos(p) * rk); A.y = mix(this.f.y * this.v, -44, S(.4, 1.9, t)); } else A.copy(f).multiplyScalar(mix(56, this.cut ? 118 : 132, S(.1, 1.35, x))); A.sub(v).multiplyScalar(3.2); const l = A.length(); if (l > 105) A.multiplyScalar(105 / l);
    this.look.copy(x < .2 ? this.h : h); this.look.y = x < .2 ? -.34 : low * .7; this.look.normalize(); this.top.copy(UP); this.vap = (1 - S(.9, 1.7, t)) * S(.1, .3, t) * .9; o.brake = t < 1.4; o.boost = x > -.1; return x < 1.45;
  }
  // up, round and back: it swings about on its tail while it is still sliding the old way, then the engines win
  jturn(t, F, v, o) {
    const w = PI * S(.30, 1.75, t) * this.s, s = v.dot(this.h); if (!this.D) this.D = clamp((s + 82) / 2.35, 70, 138); h.copy(this.h).multiplyScalar(Math.cos(w)).addScaledVector(this.k, Math.sin(w)); this.tip(mix(mix(this.al + Math.asin(clamp(this.f.y, -1, 1)), .98, S(0, .5, t)), .07, S(1.35, 2.15, t)), h, UP); this.bank(.75 * Math.sin(sat((t - .30) / 1.45) * PI) * this.s);
    A.copy(this.h).multiplyScalar(s > -84 ? -this.D * S(.05, .35, t) : 0).addScaledVector(this.k, -v.dot(this.k) * 3); A.y = ((t < 1.3 ? 20 : -3) * S(0, .3, t) + this.f.y * this.v * (1 - S(0, .8, t)) - v.y) * 2.6; const q = PI * S(.75, 2.2, t) * this.s; this.look.copy(this.h).multiplyScalar(Math.cos(q)).addScaledVector(this.k, Math.sin(q)); this.look.y = -.10; this.look.normalize(); this.top.copy(UP); this.vap = S(.08, .3, t) * (1 - S(.9, 1.5, t)) * sat(Math.abs(s) / 130); o.brake = t < .9; o.boost = t > 1.15; return s > -80 ? t < 4 : t < 2.15;
  }
  // round the inside of a barrel, back always to the middle
  barrel(t, F, v, o) {
    const L = 2.7, R = 12.5, x = sat(t / L), a = 2 * PI * x * x * (3 - 2 * x), b = 2 * PI * 6 * x * (1 - x) / L, d = 2 * PI * 6 * (1 - 2 * x) / (L * L), c = Math.cos(a), n = Math.sin(a), U = this.u, Q = this.r, s = -this.s, go = Math.max(this.v, 235);
    const pu = R * b * n, pr = R * s * b * c; A.copy(U).multiplyScalar(R * (d * n + b * b * c) + (pu - v.dot(U)) * 3).addScaledVector(Q, R * s * (d * c - b * b * n) + (pr - v.dot(Q)) * 3).addScaledVector(this.f, clamp((go - v.dot(this.f)) * 1.2, -12, 30)); u.copy(U).multiplyScalar(c).addScaledVector(Q, -s * n); f.copy(this.f).multiplyScalar(go).addScaledVector(U, pu).addScaledVector(Q, pr).normalize().addScaledVector(u, .075).normalize(); u.addScaledVector(f, -u.dot(f)).normalize();
    this.off.copy(U).multiplyScalar(R * (1 - c)).addScaledVector(Q, R * s * n); this.vap = .85 * S(0, .25, t) * (1 - S(L - .5, L, t)); o.boost = 1; return t < L;
  }
  // half a loop: up over the top when way is 1, down through the bottom when it is -1
  arc(v, way) { const s = Math.max(v.length(), 90), a = Math.min(186, s * 1.15), w = a / s; this.ang += w * this.dt; const c = Math.cos(this.ang), n = Math.sin(this.ang); f.copy(this.f).multiplyScalar(c).addScaledVector(this.u, n * way); u.copy(this.u).multiplyScalar(c).addScaledVector(this.f, -n * way); h.copy(f).multiplyScalar(s).sub(v); A.copy(u).multiplyScalar(way * a).addScaledVector(h, 2.5); this.look.copy(f); return s; }
  immel(t, F, v, o) {
    if (this.firm > .25) return false; const end = PI - Math.asin(clamp(this.f.y, -.7, .7)); o.boost = 1; if (!this.over) { const s = this.arc(v, 1); A.addScaledVector(f, clamp((226 - s) * 1.5, -14, 26)); this.top.copy(u); this.vap = .9 * S(0, .4, t); if (this.ang >= end) { this.over = t; this.f1 = f.clone(); this.u1 = u.clone(); } } else { f.copy(this.f1); u.copy(this.u1); this.bank(PI * this.s * S(0, .85, t - this.over)); this.look.copy(f); this.top.copy(u); h.copy(f).multiplyScalar(Math.max(v.length(), 200)).sub(v); A.copy(h).multiplyScalar(2.2); this.vap = 0; if (t - this.over > .9) return false; } this.tilt(); return true;
  }
  split(t, F, v, o) {
    if (this.firm > .25) return false; const end = PI + Math.asin(clamp(this.f.y, -.7, .7)); if (t < .62) { f.copy(this.f); u.copy(this.u); this.bank(PI * this.s * S(0, .6, t)); this.top.copy(u); A.copy(this.f).multiplyScalar(-clamp((v.length() - 188) * 3, 0, 62)); this.drift(v, this.f, 1); o.brake = 1; return true; } const s = this.arc(v, -1); A.addScaledVector(f, clamp((196 - s) * 1.5, -26, 20)); u.negate(); this.top.copy(u); this.vap = .9; o.brake = this.ang < 1.2; o.boost = this.ang > 2.4; this.tilt(); return this.ang < end;
  }
  // wings that pull stand a little steeper in the air than the way they go
  tilt() { const k = .085; h.copy(f); f.addScaledVector(u, k).normalize(); u.addScaledVector(h, -k).normalize(); }
  // keep to the line: take out what blows it aside
  drift(v, d, only) { r.crossVectors(d, this.u); A.addScaledVector(r, -v.dot(r) * 3); if (!only) A.addScaledVector(this.u, -(v.dot(this.u)) * 1.2); }
}
