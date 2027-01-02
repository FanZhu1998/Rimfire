// How a jet flies. Thrust, lift, drag and sideways force are worked out from its speed and the angle of the air, and handed to Jolt as pushes.
// Between the stick and the wings sits a flight computer, as in the real ones: the pilot asks for a turn, it finds the bank, the angle and the spin.
import * as T from '../lib/three.module.min.js';
import { clamp, damp, sat, smooth, mix } from './util.js';
export const G = 9.81; const V = () => new T.Vector3(), UP = new T.Vector3(0, 1, 0), t1 = V(), t2 = V(), t3 = V(), t4 = V(), t5 = V(), m4 = new T.Matrix4(), q1 = new T.Quaternion(), q2 = new T.Quaternion(), q3 = new T.Quaternion(), VC = 212, AM = .40, KI = 36;
export class Flyer {
  constructor(phys, land, id, spec, sets, p, q, v) {
    this.ph = phys; this.land = land; this.id = id; this.spec = spec; this.b = phys.jet(id, sets, spec.mass, p, q, v); this.f = V(); this.r = V(); this.u = V(); this.vh = V(); this.ld = V(); this.sp = 250; this.al = 0; this.be = 0; this.g = 1; this.lift = G; this.agl = 1e3; this.vis = 1;
    this.gm = 15 * G * (.52 + .48 * spec.turn); this.rm = 4.1 * (.45 + .55 * spec.roll); this.dry = 15; this.wet = 28 + 12 * spec.speed; this.cd = this.dry / (340 * 340) / (.8 + .2 * spec.speed); this.boost = 0; this.brake = 0; this.heat = .5; this.tight = 0; this.c = { pitch: 0, roll: 0, yaw: 0, brake: 0, flap: 0, heat: .5, burn: 0 }; this.sense();
  }
  sense() {
    const b = this.b, e = b.q; this.f.set(0, 0, -1).applyQuaternion(e); this.r.set(1, 0, 0).applyQuaternion(e); this.u.set(0, 1, 0).applyQuaternion(e); this.sp = b.v.length(); if (this.sp > 1) this.vh.copy(b.v).divideScalar(this.sp); else this.vh.copy(this.f); this.al = Math.atan2(-b.v.dot(this.u), Math.max(1, b.v.dot(this.f))); this.be = Math.asin(clamp(this.vh.dot(this.r), -1, 1)); this.ld.crossVectors(this.r, this.vh).normalize(); const p = b.p; this.gnd = this.land.at(p.x, p.z); this.agl = p.y - this.gnd; this.mach = this.sp / (340.3 - .0041 * p.y); if (this.mach >= 1) { if (!this.sup) this.sup = this.bang = true; } else if (this.mach < .95) this.sup = false;
  }
  // the hardest turn the wings can give at this speed
  pull(k = 1) { return Math.min(this.gm * k, this.gm * 1.06 * k * (this.sp * this.sp) / (VC * VC)); }
  // want: which way to bend the path, m/s². ref: the up that the pilot sees; without it the jet may roll right over to pull
  fly(want, dt, o = {}) { o = { ...o };
    const b = this.b, s = Math.max(60, this.sp); if (s < 150) o.brake = 0; const tight = (this.tight = damp(this.tight, o.tight ? 1 : 0, 5, dt)), k = 1 + .38 * tight, am = AM * (1 + .9 * tight), gx = this.pull(k), ca = this.gm * 1.06 / (VC * VC * AM), L = t1.copy(want); L.y += G; L.addScaledVector(this.vh, -L.dot(this.vh)); let m = L.length(); const ud = t2;
    if (o.ref) { const U = o.ref, R = t3.crossVectors(this.vh, U).normalize(), x = L.dot(R), y = L.dot(U), a = Math.atan2(x, Math.max(y, 7 + Math.abs(x) * .10)) + (o.roll || 0); ud.copy(U).multiplyScalar(Math.cos(a)).addScaledVector(R, Math.sin(a)); } else if (m > 1.5) ud.copy(L).divideScalar(m); else ud.copy(this.ld);
    const e = Math.atan2(t4.crossVectors(this.ld, ud).dot(this.vh), clamp(this.ld.dot(ud), -1, 1)); let n = L.dot(this.ld); n = clamp(n, o.ref ? -.42 * gx : -.12 * gx, gx); if (!o.ref && Math.abs(e) > 1.7) n = Math.min(n, 0) * .2 + G * .4;
    const ad = clamp(n / (ca * s * s), -.5 * am, am), pd = o.spin ? o.spin : clamp(e * 5.2, -this.rm, this.rm); let qd = (this.lift - G * this.ld.y) / s + (ad - this.al) * 6.5; qd = clamp(qd, -1.4, 1.9 + tight); const rd = clamp(this.be * 5, -.8, .8);
    // the spin builds up over a moment: these things weigh twenty tonnes
    const w = b.w, wx = w.dot(this.r), wz = w.dot(this.f), wy = -w.dot(this.u), kq = 1 - Math.exp(-dt * 7.5), kp = 1 - Math.exp(-dt * 6.5), ax = wx + (qd - wx) * kq, az = wz + (pd - wz) * kp, ay = wy + (rd - wy) * kq; this.ph.spin(b, this.r.x * ax + this.f.x * az - this.u.x * ay, this.r.y * ax + this.f.y * az - this.u.y * ay, this.r.z * ax + this.f.z * az - this.u.z * ay);
    // the air
    const a = this.al, st = Math.abs(a) < am * 1.15 ? a : Math.sign(a) * am * 1.15 * Math.max(.55, 1 - (Math.abs(a) - am * 1.15) * 1.2); let lift = clamp(ca * st * s * s, -gx * .6, gx * 1.12); this.lift = lift; this.boost = damp(this.boost, o.boost ? 1 : 0, o.boost ? 7 : 4, dt); this.brake = damp(this.brake, o.brake ? 1 : 0, 6, dt);
    const drag = this.cd * s * s * (1 + 3.4 * this.brake) + KI * (1 + 1.1 * tight) * lift * lift / (s * s), vt = (o.speed || 250) * (o.boost ? 3 : o.brake ? .6 : 1), lim = o.boost ? this.wet * (o.power || 1) : s < 165 ? this.wet * .9 : this.dry * (o.power || 1), th = clamp(drag + (vt - s) * .8 + G * this.vh.y, 0, lim); this.heat = damp(this.heat, sat(th / this.dry), 4, dt); const side = -s * 2.1 * this.be;
    const F = t5.copy(this.f).multiplyScalar(th).addScaledVector(this.vh, -drag).addScaledVector(this.ld, lift).addScaledVector(t3.copy(this.r).addScaledVector(this.vh, -this.r.dot(this.vh)), side).multiplyScalar(b.mass); this.ph.push(b, F.x, F.y, F.z); this.g = damp(this.g, lift / G, 8, dt);
    const c = this.c; c.pitch = damp(c.pitch, clamp((qd - wx) * .9 + ad * 1.3, -1, 1), 12, dt); c.roll = damp(c.roll, clamp((pd - wz) * .55 + wz * .10, -1, 1), 14, dt); c.yaw = damp(c.yaw, clamp(rd * 1.4 + pd * .06, -1, 1), 10, dt); c.brake = this.brake; c.heat = this.heat; c.burn = this.boost; c.flap = damp(c.flap, smooth(175, 120, s), 3, dt);
  }
  // a figure of the air shows: keep the nose along f and the back towards u, and bend the path by A, m/s², whatever the wings would have to say about it
  figure(f, u, A, dt, o) {
    const b = this.b, turn = (q, out) => { const s = q.w < 0 ? -1 : 1, w = clamp(q.w * s, -1, 1), l = Math.sqrt(Math.max(0, 1 - w * w)), k = l > 1e-5 ? 2 * Math.acos(w) / l * s : 2 * s; return out.set(q.x * k, q.y * k, q.z * k); }; t1.crossVectors(f, u).normalize(); t2.crossVectors(t1, f); m4.makeBasis(t1, t2, t3.copy(f).negate()); q1.setFromRotationMatrix(m4);
    // the turn still missing, and the turn the figure itself makes
    turn(q2.copy(q1).multiply(q3.copy(b.q).invert()), t4).multiplyScalar(Math.min(9.5, .5 / dt)); if (this.qh) { turn(q2.copy(q1).multiply(q3.copy(this.qh).invert()), t5).divideScalar(dt); if (t5.length() < 12) t4.add(t5); } else this.qh = new T.Quaternion(); this.qh.copy(q1); const l = t4.length(); if (l > 8.5) t4.multiplyScalar(8.5 / l); this.ph.spin(b, t4.x, t4.y, t4.z); this.ph.push(b, A.x * b.mass, (A.y + G) * b.mass, A.z * b.mass);
    this.boost = damp(this.boost, o.boost ? 1 : 0, o.boost ? 7 : 4, dt); this.brake = damp(this.brake, o.brake ? 1 : 0, 6, dt); this.heat = damp(this.heat, o.boost ? 1 : .75, 4, dt); this.g = damp(this.g, (A.dot(this.u) + G * this.u.y) / G, 9, dt); this.tight = damp(this.tight, 0, 5, dt);
    const c = this.c; c.pitch = damp(c.pitch, clamp(t4.dot(this.r) * .42, -1, 1), 12, dt); c.roll = damp(c.roll, clamp(t4.dot(this.f) * .26, -1, 1), 14, dt); c.yaw = damp(c.yaw, clamp(-t4.dot(this.u) * .5, -1, 1), 10, dt); c.brake = this.brake; c.heat = this.heat; c.burn = this.boost; c.flap = damp(c.flap, smooth(175, 120, this.sp), 3, dt);
  }
  // bend the path until the nose points along d. lead: how fast d itself is turning
  toward(d, out, k = 2.6, nose = 0) { const h = t1.copy(this.vh).lerp(this.f, nose).normalize(), c = h.dot(d); t2.copy(d).addScaledVector(h, -c); const l = t2.length(), a = Math.atan2(l, c); if (l < 1e-4) { if (c > 0) return out.set(0, 0, 0); t2.copy(this.ld); } else t2.divideScalar(l); return out.copy(t2).multiplyScalar(Math.min(a * k * this.sp, this.pull() * 1.05)); }
  // Suppose the pilot goes on as now for `wait` seconds, then rolls level and pulls with all the wings have. Does the jet clear the ground? This is how the real ground-collision computers decide: they leave you alone until the last way out is about to close
  escape(want, wait, m) {
    const L = this.land, s = Math.max(this.sp, 80), p = t1.copy(this.b.p), v = t2.copy(this.b.v), U = t3.copy(UP).addScaledVector(this.vh, -this.vh.y), ul = U.length(), P = this.pull(); if (ul < .12) U.copy(this.ld); else U.divideScalar(ul); const roll = Math.acos(clamp(this.ld.dot(U), -1, 1)) / this.rm * 1.05 + .16, cur = Math.min(want.length(), P), h = .1; const w = t4.crossVectors(this.vh, want).divideScalar(s); if (cur < 1) w.set(0, 0, 0); let t = 0, ax = null, k = 1;
    for (let i = 0; i < 46; i++) {
      if (t < wait + roll) { if (t >= wait) k = .55; t5.crossVectors(w, v).multiplyScalar(k * h); v.add(t5).setLength(s); } else { if (!ax) { ax = w; t5.copy(v).divideScalar(s); U.copy(UP).addScaledVector(t5, -t5.y); if (U.lengthSq() < .01) U.copy(this.ld); U.normalize(); ax.crossVectors(t5, U).normalize(); } const c = v.y / s; if (c > .96) return true; const o = (P * .93 - G * Math.sqrt(1 - c * c)) / s * h; t5.crossVectors(ax, v).multiplyScalar(o); v.add(t5).setLength(s); }
      p.addScaledVector(v, h); t += h; if (p.y < L.top(p.x, p.z) + m) return false; if (p.y > L.hi + 60 && v.y > 0) return true;
    } return true;
  }
  shift(dx, dz) { }
  gone() { this.ph.drop(this.b); }
}
// the up of the pilot's world: level when left alone, but it goes along through loops, so that right is always right and up is always up on the screen
export class Horizon {
  constructor() { this.u = new T.Vector3(0, 1, 0); }
  set(f) { this.u.copy(UP).addScaledVector(f, -f.y).normalize(); }
  move(vh, y, dt) { const u = this.u; u.addScaledVector(vh, -u.dot(vh)); if (u.lengthSq() < 1e-6) u.set(0, 0, 1).addScaledVector(vh, -vh.z); u.normalize(); t1.copy(UP).addScaledVector(vh, -vh.y); const w = t1.length(); if (w < .08) return; t1.divideScalar(w); const c = u.dot(t1), e = Math.atan2(t2.crossVectors(u, t1).dot(vh), c), a = Math.abs(y), k = c > .1 ? 2.4 * (1 - .75 * a) : 2.0 * (1 - smooth(.12, .4, a)), s = clamp(e * k * w * w, -2.6, 2.6) * dt; u.multiplyScalar(Math.cos(s)).addScaledVector(t2.crossVectors(vh, t3.copy(u)), Math.sin(s)).normalize(); }
}
