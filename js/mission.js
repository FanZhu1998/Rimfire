// How a sortie runs: a fly-past, three groups, and then the one pilot everybody warned you about
import * as T from '../lib/three.module.min.js';
import { WORLDS } from './worlds.js';
import { JETS } from './jets.js';
import { rnd, pick, clamp, smooth, store, DEG } from './util.js';
const V = () => new T.Vector3(), a = V(), b = V(), UP = new T.Vector3(0, 1, 0);
// whatever you take up, the other side comes to meet you: Chinese jets if yours is American, American jets if it is Chinese
export const PLAN = {
  canyon: { groups: { cn: [[['j35', 2]], [['j16', 2], ['j35', 1]], [['j20', 2], ['j35', 2]]], us: [[['f35', 2]], [['f22', 1], ['f35', 2]], [['f22', 2], ['f35', 2]]] }, ace: { id: { cn: 'j20', us: 'f22' }, paint: 'ace0', name: 'Ember', hp: 520, skill: .72 }, hello: 'c0', call: 'a0', talk: 'e0' },
  rockies: { groups: { cn: [[['j35', 3]], [['j16', 2], ['j35', 2]], [['j20', 3], ['j35', 2]]], us: [[['f35', 3]], [['f22', 2], ['f35', 2]], [['f22', 3], ['f35', 2]]] }, ace: { id: { cn: 'j35', us: 'f35' }, paint: 'ace1', name: 'Whiteout', hp: 540, skill: .78 }, hello: 'c1', call: 'a1', talk: 'e1' },
  redrock: { groups: { cn: [[['j16', 2], ['j35', 1]], [['j20', 2], ['j35', 2]], [['j20', 2], ['j16', 1], ['j35', 2]]], us: [[['f35', 3]], [['f22', 2], ['f35', 2]], [['f22', 3], ['f35', 2]]] }, ace: { id: { cn: 'j16', us: 'f35' }, paint: 'ace2', name: 'Brass', hp: 620, skill: .78 }, hello: 'c2', call: 'a2', talk: 'e2' },
  slick: { groups: { cn: [[['j35', 3]], [['j20', 2], ['j35', 3]], [['j16', 2], ['j20', 3]]], us: [[['f35', 3]], [['f22', 2], ['f35', 3]], [['f22', 3], ['f35', 2]]] }, ace: { id: { cn: 'j20', us: 'f22' }, paint: 'ace3', name: 'Nocturne', hp: 560, skill: .86 }, hello: 'c3', call: 'a3', talk: 'e3' }
};
export const against = (w, id) => { const P = PLAN[w], t = JETS[id].team === 'us' ? 'cn' : 'us'; return { ...P, groups: P.groups[t], ace: { ...P.ace, id: P.ace.id[t] } }; };
const HP = { f22: 90, f35: 85, j20: 100, j35: 75, j16: 130 }, SK = { f22: .55, f35: .3, j20: .45, j35: .4, j16: .3 };
// who says what
export const LINES = {
  c0: ['Overlook', 'Rimfire, Overlook. The canyon is yours. Not for long.'], c1: ['Overlook', 'Rimfire, Overlook. Clear air over the Rockies. Mind the peaks.'], c2: ['Overlook', 'Rimfire, Overlook. A storm is building. Finish this before it lands.'], c3: ['Overlook', 'Rimfire, Overlook. Sun is coming up. Do not lose them in it.'],
  n2: ['Overlook', 'Two bandits, twelve o\'clock.'], n3: ['Overlook', 'Three bandits, dead ahead.'], n4: ['Overlook', 'Four bandits inbound.'], n5: ['Overlook', 'Five bandits inbound. Pick your shots.'],
  clear1: ['Overlook', 'Sky is clear. Another group is on its way.'], clear2: ['Overlook', 'Good work. One more group, climbing.'], clear3: ['Overlook', 'That is the last of them. Wait. Something else is out there.'],
  k1: ['Overlook', 'Splash one.'], k2: ['Overlook', 'Good kill.'], k3: ['Overlook', 'Target destroyed.'], k4: ['Overlook', 'He is going down.'],
  a0: ['Overlook', 'Single contact, fast. Black jet, red sun on the wing. That is Ember.'], a1: ['Overlook', 'Single contact, high. White jet. That is Whiteout.'], a2: ['Overlook', 'One big return, coming straight at you. That is Brass.'], a3: ['Overlook', 'I can hardly see this one. Violet jet. That is Nocturne.'],
  e0: ['Ember', 'This canyon has room for one of us.'], e1: ['Whiteout', 'Thin air up here. Try to keep breathing.'], e2: ['Brass', 'I brought enough missiles for both of us.'], e3: ['Nocturne', 'You will not see me until I want you to.'],
  half: ['Overlook', 'He is hurt. Stay on him.'], win: ['Overlook', 'Ace down. The sky is yours, Rimfire.'], lost: ['Overlook', 'Rimfire is down. I have a chute.'], back: ['Overlook', 'Rimfire, welcome back. They are still here.']
};
export class Mission {
  constructor(app) { this.app = app; this.on = false; this.slow = 1; }
  begin(i, id, from = 0) {
    const { g, v, hud, snd } = this.app, w = WORLDS[i]; this.i = i; this.id = id; this.w = w; this.plan = against(w.id, id); this.on = true; this.n = from; this.t = 0; this.slow = 1; this.late = []; this.all = 0; this.kt = 0; g.boss = null; hud.bossBar(null); hud.foes(0, 0); v.clear(); g.start(id); g.calm = true; g.play = true; g.assist = this.app.assist; g.spec = from ? 1 : .4; this.fail = from || this.retry ? this.fail : 0; g.base = clamp((this.app.easy ? .3 : 0) + (this.fail || 0) * .16, 0, .75); g.in.auto = this.auto || false; this.retry = false;
    this.go('intro'); v.rig.set('fly', { ahead: 300, side: from ? -15 : 15, h: 3 }); hud.show(false); hud.big(w.name, w.when); snd.music('cruise'); snd.say(from ? 'back' : this.plan.hello, .9); snd.pass(1.1);
  }
  go(s) { this.s = s; this.t = 0; }
  spawn(list, ace) {
    const g = this.app.g, me = g.me, f = a.copy(me.fly.vh).setY(0).normalize().clone(), n = list.length, land = g.land; list.forEach((id, k) => { let best = null, bs = -1e9; for (let q = 0; q < 14; q++) { const an = (k - (n - 1) / 2) * .16 + rnd(-.5, .5) * (q / 9), r = (ace ? 4200 : 4700) + rnd(0, 500), x = f.x * Math.cos(an) - f.z * Math.sin(an), z = f.z * Math.cos(an) + f.x * Math.sin(an), px = me.p.x + x * r, pz = me.p.z + z * r, gr = land.top(px, pz), y = clamp(me.p.y + rnd(-150, 350), gr + 260, gr + 1500); let s = -Math.abs(an) * 300 - Math.abs(y - me.p.y); for (let t = 0; t < 1600; t += 200) s -= Math.max(0, land.top(px - x * t, pz - z * t) + 120 - y) * 3; if (s > bs) { bs = s; best = [px, y, pz, x, z]; } } const [px, y, pz, x, z] = best, o = ace ? { ...ace, role: 'ace' } : { hp: HP[id], skill: clamp(SK[id] + this.n * .05 - g.base * .3, .1, .9), paint: this.w.id }; const c = g.add(id, { side: 1, p: V().set(px, y, pz), dir: V().set(-x, 0, -z), v: 280, ...o }); if (ace) g.boss = c; });
  }
  group() { const L = this.plan.groups[this.n], ids = []; for (const [id, n] of L) for (let i = 0; i < n; i++) ids.push(id); this.all = ids.length; const now = Math.min(3, ids.length); this.spawn(ids.slice(0, now)); if (ids.length > now) this.late = [{ t: 11, ids: ids.slice(now) }]; this.app.snd.say('n' + ids.length); }
  left() { const g = this.app.g; let n = g.foes().length; for (const l of this.late) n += l.ids.length; return n; }
  tick(dt, raw) {
    if (!this.on) return; const { g, v, hud, snd } = this.app; this.t += dt; const me = g.me;
    if (this.s === 'intro') { if (this.t > 2.9 && v.rig.mode === 'fly') { v.rig.set(this.app.cam); hud.show(true); } if (this.t > 5.2) { g.calm = false; this.n < 3 ? (this.go('group'), this.group(), snd.music('fight')) : this.go('gap'); } }
    else if (this.s === 'group') { for (let i = this.late.length - 1; i >= 0; i--) { const l = this.late[i]; l.t -= dt; if (l.t < 0 || g.foes().length <= 1) { this.late.splice(i, 1); this.spawn(l.ids); } } const n = this.left(); hud.foes(n, this.all); if (!n) { this.n++; g.calm = true; g.base = Math.max(0, g.base - .02); snd.say('clear' + this.n, 1.2); this.app.save(this); this.go('gap'); } }
    else if (this.s === 'gap') { me.hp = Math.min(me.max, me.hp + dt * 9); g.spec = Math.min(1, g.spec + dt * .05); if (this.n < 3) { if (this.t > 6) { g.calm = false; this.group(); this.go('group'); } } else if (this.t > 5.4) { this.spawn([this.plan.ace.id], this.plan.ace); this.go('meet'); hud.show(false); v.rig.set('watch', { c: g.boss, d: 34, a: 2.5, w: .26, h: 5, fov: 46 }); hud.big(this.plan.ace.name, JETS[this.plan.ace.id].name); snd.music('ace'); snd.say(this.plan.call, .3); snd.pass(.2); } }
    else if (this.s === 'meet') { if (this.t > 3.9) { v.rig.set(this.app.cam); hud.show(true); hud.bossBar(g.boss); g.calm = false; this.go('ace'); snd.say(this.plan.talk, 1.6); this.half = false; } }
    else if (this.s === 'ace') { const c = g.boss; if (c && c.live && !this.half && c.hp < c.max * .5) { this.half = true; snd.say('half'); } }
    else if (this.s === 'won') { this.slow = this.t < .62 ? .16 : Math.min(1, this.slow + raw * .5); if (this.t > 1.5 && v.rig.mode === 'watch') { v.rig.set('orbit', { a: 2.6, e: .10, d: 1.9 }); snd.say('win'); } if (this.t > 5.6) { this.on = false; this.app.won(this); } }
    else if (this.s === 'lost') { this.slow = this.t < .5 ? .3 : Math.min(1, this.slow + raw * .7); if (this.t > 3.2) { this.on = false; this.app.lost(this); } }
    this.kt -= dt;
  }
  down(c, by) {
    const { g, v, hud, snd } = this.app; if (c.side !== 1 || !this.on) return; if (c.ace) { this.go('won'); g.calm = true; hud.bossBar(null); hud.show(false); v.rig.set('watch', { c, d: 165, a: 2.5, w: .10, h: 34, fov: 48 }); v.rig.wp = c.p.clone(); v.rig.wv = c.fly.b.v.clone().multiplyScalar(.5); for (const m of g.arms.M) m.lost = true; me_(g).safe = 99; snd.music('end'); } else if (this.kt < 0 && by === g.me) { this.kt = 5; snd.say(pick(['k1', 'k2', 'k3', 'k4']), .5); }
  }
  dead() { if (!this.on || this.s === 'won') return; this.go('lost'); this.fail = (this.fail || 0) + 1; this.app.v.rig.set('lost'); this.app.hud.show(false); this.app.snd.music('lost'); this.app.snd.say('lost', 1.1); }
  rank() { const g = this.app.g, s = g.stat, acc = s.shots ? s.hits / s.shots : 0; const p = 100 - (this.hurt || 0) * .16 - Math.max(0, s.t - 230) * .09 - (this.fail || 0) * 14 + acc * 10; return p > 90 ? 'S' : p > 76 ? 'A' : p > 58 ? 'B' : 'C'; }
}
const me_ = g => g.me;
