// Opens the page, keeps the pictures coming, and carries news between the fight, the eyes and the ears
import * as T from '../lib/three.module.min.js';
import { $, clamp, damp, sat, store, note, diary, progress, breathe, rnd, pick } from './util.js';
import { View } from './view.js';
import { Game } from './game.js';
import { openPhys } from './phys.js';
import { Hud } from './hud.js';
import { Input, buzz } from './input.js';
import { Ui } from './ui.js';
import { Mission } from './mission.js';
import { Snd } from './sound.js';
import { WORLDS } from './worlds.js';
import { IDS, JETS } from './jets.js';
const Q = new URLSearchParams(location.search), phone = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 820;
// what this machine is asked to draw at first. sharpness goes up and down by itself afterwards
const TIER = phone ? { msaa: 2, blur: 8, crisp: 1, refl: .42, reflTaps: 4, reflFx: 0, reflReach: .4, waves: 128, trains: 24, bloom: 5, shafts: 9, aniso: 2, detail: 1, far: 90000, lod: 1, shadows: true, shadow: 1024, woodFar: 1100, woodNear: 190, skin: 1, rocks: 36, puffs: 1300, ribs: 2200, sparks: 450, glows: 150, reach: .82, cloudSteps: 44, cloudRes: 4, cloudFar: 42000, runs: 3, tex: 512, plume: 280, lamps: 4, billows: 0, volumes: 56, smokeRes: 3, smokeSteps: 6, smokeFine: 0, tube: 3, parts: 2600, sites: 4800, fires: 2, dpr: 2, scale: .74, min: .46 } : { msaa: 4, blur: 12, crisp: 1, refl: .5, reflTaps: 4, reflFx: 1, reflReach: .55, waves: 256, trains: 32, bloom: 6, shafts: 14, aniso: 8, detail: 2, far: 120000, lod: 0, shadows: true, shadow: 2048, woodFar: 1700, woodNear: 340, skin: 2, rocks: 80, puffs: 2400, ribs: 3600, sparks: 800, glows: 170, reach: 1, cloudSteps: 64, cloudRes: 4, cloudFar: 60000, runs: 4, tex: 1024, plume: 450, lamps: 8, billows: 1, volumes: 110, smokeRes: 2, smokeSteps: 9, smokeFine: 1, tube: 5, parts: 6000, sites: 6500, fires: 3, dpr: 1.5, scale: .85, min: .42 };
class App {
  constructor() { this.q = { ...TIER, debug: Q.has('debug') }; this.easy = store.get('easy', false); this.assist = store.get('aim', 1); this.cam = 'chase'; this.state = 'boot'; this.slow = 1; this.avg = 1 / 60; this.last = 0; this.pic = store.get('pic', 'auto'); this.scale = this.q.scale; this.cap = 1; this.ft = []; this.wait = 2; this.hold = 0; }
  tell(t) { $('tell').textContent = t; }
  async open() {
    const bar = setInterval(() => { const p = progress; $('bar').style.transform = `scaleX(${clamp(p.have / Math.max(p.want, 36), .04, 1)})`; }, 120);
    try {
      this.v = new View($('view'), this.q); this.v.blur = +store.get('blur', matchMedia('(prefers-reduced-motion:reduce)').matches ? .4 : 1); $('view').addEventListener('webglcontextlost', e => { e.preventDefault(); this.dead = true; this.ui && this.ui.trouble('The phone took the graphics memory back, usually because many other tabs are open. Close a few and try again.', diary.join('\n')); });
      this.quality(this.pic); addEventListener('resize', () => this.fit()); addEventListener('orientationchange', () => setTimeout(() => this.fit(), 200)); this.snd = new Snd(); this.hud = new Hud(); this.snd.hud = this.hud; this.input = new Input({ press: k => this.press(k), kind: () => this.fit(), key: e => this.key(e), tap: (x, y) => this.choose(x, y) }); this.ui = new Ui(this); document.body.classList.toggle('touch', this.input.touch); this.phys = openPhys(Q.has('simple')).then(p => { this.ph = p; note('physics: ' + (p.jolt ? 'Jolt' : 'stand-in')); return p; });
      const id = this.ui.jet, w = this.ui.world; await this.v.open(); this.tell('Carving ' + WORLDS[w].name); await Promise.all([this.v.world(w), this.v.jets([id])]); this.tell('Warming the engines'); const g = (this.g = new Game(await openPhys(true), this.news())); g.fx = this.v.fx; g.snd = this.snd; g.meta = {}; g.assist = this.assist; g.guard = store.get('guard', true); this.v.g = g; this.learn(); g.field(this.v.land); this.m = new Mission(this); await breathe(); this.show(); this.v.thunder = () => setTimeout(() => this.snd.thunder(), rnd(700, 2600)); await this.v.warmly(); this.last = performance.now(); requestAnimationFrame(t => this.frame(t)); clearInterval(bar); $('bar').style.transform = 'scaleX(1)'; await breathe(); $('boot').classList.add('off'); this.ui.menu(true); setTimeout(() => $('boot').remove(), 900);
      // the rest arrives while you choose
      this.rest = this.v.jets(IDS).then(() => this.learn()); this.snd.load(); this.rest.catch(e => note(e.message));
    } catch (e) { clearInterval(bar); note((e && e.stack) || e); console.error(e); (this.ui || new Ui(this)).trouble(/arrive/.test(e && e.message) ? 'Part of the game got lost on the way. That is usually a weak connection. Try again and it picks up what is missing.' : 'Something in this browser stopped the graphics from starting.', diary.slice(-6).map(l => l.split('\n')[0]).join('\n')); }
  }
  learn() { for (const k in this.v.J) { this.g.hulls[k] = this.v.J[k].sets; this.g.meta[k] = this.v.J[k].meta; } }
  fit() { const w = innerWidth, h = innerHeight, q = this.q; this.v.gfx.size(w, h, Math.min(devicePixelRatio || 1, q.dpr), Q.has('scale') ? +Q.get('scale') : this.scale); }
  quality(v) { this.pic = v; const q = this.q; this.scale = v === 'low' ? .55 : v === 'high' ? 1 : TIER.scale; q.woodFar = TIER.woodFar * (v === 'low' ? .6 : 1); q.cloudRes = TIER.cloudRes * (v === 'low' ? 1.35 : 1); q.refl = TIER.refl * (v === 'low' ? .8 : v === 'high' ? 1.25 : 1); q.reflFx = v === 'low' ? 0 : TIER.reflFx; q.fires = v === 'low' ? 1 : TIER.fires; q.lamps = v === 'low' ? 3 : TIER.lamps; this.fit(); }
  // sharper when there is time to spare, softer when there is not. If going softer does not help, the phone itself is holding the pace back (to save its battery, say): then stay sharp
  adapt(raw) {
    if (this.pic !== 'auto' || Q.has('scale') || document.hidden) return; if (this.skip > 0) { this.skip--; return; } const F = this.ft; F.push(raw); if (F.length < 45) return; const s = F.slice().sort((a, b) => a - b), mid = s[22], bad = s[39], goal = this.goal || 1 / 60, lo = this.q.min; F.length = 0; this.hold--;
    if (mid > goal * 1.17 || bad > goal * 1.7) { if (!this.slowed) this.slowed = { at: this.scale, mid }; if (this.up) { this.cap = Math.max(lo, this.scale - .05); this.up = 0; } if (this.scale <= lo * 1.13 && mid > this.slowed.mid * .92 && mid > goal * 1.17) { this.goal = mid; this.scale = Math.max(lo, this.slowed.at * .92); this.slowed = null; note('pace held at ' + (1 / mid).toFixed(0)); } else this.scale = Math.max(lo, this.scale * (mid > goal * 1.6 ? .80 : .90)); this.hold = 5; this.fit(); }
    else { this.slowed = null; if (this.hold <= 0 && mid < goal * 1.06 && this.scale < Math.min(this.cap, 1)) { this.scale = Math.min(this.cap, 1, this.scale + .05); this.up = 1; this.hold = 4; this.fit(); } else if (this.hold < 0) this.up = 0; }
  }
  // ---- the menu: your jet on its way across the land you picked
  show() { this.skip = 50; const g = this.g, v = this.v; v.clear(); g.start(this.ui.jet, { hero: 1 }); g.calm = true; g.play = false; g.in.auto = true; g.cruise = true; this.state = 'menu'; this.mt = 0; this.sp = this.sp || [0, 0]; v.rig.set('orbit', this.view()); this.hud.show(false); this.snd.music('menu'); }
  view() { const p = innerWidth < innerHeight, s = this.sp || [0, 0]; return { a: (this.v.w.hero[4] || 3.75) + s[0], e: clamp(.11 + s[1], -.5, 1.1), d: p ? 3.0 : 1.6, y: p ? .15 : .0, x: 0 }; }
  spin(x, y) { this.sp[0] += x; this.sp[1] = clamp(this.sp[1] + y, -.55, .9); const o = this.view(); Object.assign(this.v.rig.o, { a: o.a, e: o.e }); }
  async pickJet(id) { try { await this.v.jets([id]); this.learn(); if (this.state === 'menu' && this.ui.jet === id) { const g = this.g, p = g.me.p.clone(), q = g.me.q.clone(), vv = g.me.fly.b.v.clone(), t = this.v.rig.t; this.v.clear(); g.start(id, { hero: 1 }); g.calm = true; g.in.auto = true; g.ph.put(g.me.fly.b, p, q); g.ph.setV(g.me.fly.b, vv.x, vv.y, vv.z); this.v.rig.t = t; } this.snd.ui('tick'); } catch (e) { note(e.message); } }
  // the files come first, with the menu still alive. Only the building of the land holds the picture still
  async pickWorld(i) {
    if (this.moving !== undefined) { this.nextW = i; return; } const was = WORLDS.indexOf(this.v.w), show = n => { this.ui.world = n; store.set('world', n); this.ui.paint(); }; show(i); this.snd.ui('tick'); if (was === i) return; this.moving = i; this.ui.busy(i); let ok = false;
    try { await this.v.fetch(i); this.fade = 0; this.still = true; await this.v.world(i); this.g.field(this.v.land); this.sp = [0, 0]; ok = true; if (this.state === 'menu') this.show(); } catch (e) { note(e.message); show(was); }
    this.still = false; this.fade = 1; this.ui.busy(-1); this.moving = undefined; const n = this.nextW; this.nextW = undefined; if (n !== undefined && n !== i) return this.pickWorld(n); if (!ok && this.state === 'menu') this.ui.short(WORLDS[i].name + ' did not come through. Check the connection, then pick it again.');
  }
  async launch() {
    if (this.state !== 'menu' || this.going || !this.rest) return; this.going = true; this.snd.wake(); this.snd.ui('go'); buzz(18); const b = $('go'); b.disabled = true; b.textContent = 'Starting engines'; const want = this.ui.world; try { while (this.moving !== undefined) await new Promise(r => setTimeout(r, 80)); if (this.ui.isOpen || (this.ui.world !== want && this.v.w !== WORLDS[this.ui.world])) { b.disabled = false; b.textContent = 'Launch'; this.going = false; return; } await Promise.all([this.phys, this.rest]); this.fade = 0; await new Promise(r => setTimeout(r, 240)); const g = this.g; if (g.ph !== this.ph) { g.clear(); g.ph = this.ph; } g.field(this.v.land); g.cruise = false; this.ui.menu(false); this.m.fail = 0; this.m.auto = false; this.fly(0); } catch (e) { note(e.message); this.ui.short('The connection dropped while the jets were loading. Press Launch again and it carries on from there.'); this.rest = this.v.jets(IDS).then(() => this.learn()); this.rest.catch(() => { }); this.fade = 1; } b.disabled = false; b.textContent = 'Launch'; this.going = false;
  }
  fly(from) { this.skip = 70; this.state = 'fly'; this.input.reset(); this.input.live = true; this.m.hurt = 0; this.v.ready(IDS); this.v.pit.build(this.ui.jet); this.v.pit.o.visible = true; this.v.warm(); this.v.pit.o.visible = false; this.m.begin(this.ui.world, this.ui.jet, from); this.sync(); this.fade = 1; this.v.gfx.cut(); }
  sync() { const a = $('bAuto'); a.setAttribute('aria-pressed', String(!!this.g.in.auto)); $('bSpc').querySelector('span').textContent = JETS[this.ui.jet].skill.split(' ')[0]; }
  save() { }
  async again(from) { this.ui.close(); this.snd.ui('go'); this.fade = 0; await new Promise(r => setTimeout(r, 220)); this.m.retry = from > 0 || this.state === 'lost'; if (this.state !== 'lost') this.m.fail = 0; this.fly(from); }
  async nextWorld(i) { this.ui.close(); this.hud.show(false); this.fade = 0; await new Promise(r => setTimeout(r, 260)); this.state = 'cross'; const w = $('wait'); w.lastElementChild.textContent = 'Crossing to ' + WORLDS[i].name; w.firstElementChild.src = `ui/${WORLDS[i].id}.webp`; w.hidden = false; await breathe(); await this.pickWorld(i); w.hidden = true; this.m.fail = 0; if (this.v.w === WORLDS[i]) return this.fly(0); await this.home(); this.ui.short(WORLDS[i].name + ' did not come through. Check the connection, then pick it again.'); }
  async home() { this.ui.close(); this.m.on = false; this.input.live = false; this.fade = 0; await new Promise(r => setTimeout(r, 240)); this.slow = 1; this.snd.quiet(); this.show(); this.fade = 1; this.ui.menu(true); }
  won(m) { this.state = 'won'; this.input.live = false; this.ui.won(m); }
  lost(m) { this.state = 'lost'; this.input.live = false; m.auto = !!this.g.in.auto; this.ui.lost(m); }
  pause() { if (this.state !== 'fly' || this.ui.isOpen) return; this.paused = true; this.input.live = false; this.input.reset(); this.snd.hush(true); this.ui.pause(); }
  resume() { this.ui.close(); this.paused = false; this.input.live = true; this.snd.hush(false); this.last = performance.now(); }
  press(k) {
    if (this.state !== 'fly' || this.paused) return; this.snd.wake(); const g = this.g; if (k === 'pause') return this.pause(); if (k === 'view') { this.cam = this.cam === 'chase' ? 'nose' : 'chase'; if (this.v.rig.mode === 'chase' || this.v.rig.mode === 'nose') this.v.rig.set(this.cam); return; } if (k === 'auto') { g.in.auto = !g.in.auto; g.hand = 0; this.m.auto = g.in.auto; this.sync(); this.snd.ui(g.in.auto ? 'on' : 'off'); this.hud.say('', g.in.auto ? 'Autopilot has the stick. Weapons are yours.' : 'You have the stick.', 1.8); return; } if (g.calm && k !== 'evade') return; let r = 0;
    if (k === 'missile') { r = g.fireMissile(); if (r === 1) buzz(22); } else if (k === 'special') { r = g.special(); if (r === 1) buzz([30, 40, 30]); } else if (k === 'evade') { r = g.evade(); if (r === 1) buzz(16); } else if (k === 'target') { g.next(); return; } if (r < 0) { this.snd.ui('no'); if (r === -2) this.hud.say('', k === 'special' ? 'No target in reach.' : 'Point the nose at a target first.', 1.4); }
  }
  // keys and gamepad on the menus
  key(e) {
    const c = e.code, U = this.ui; if (!U || this.state === 'boot' || (this.state === 'menu' && !this.rest)) return; const act = document.activeElement, on = act && act.closest('button,input,a');
    if (U.isOpen) {
      if (c === 'Escape' || (c === 'KeyP' && this.paused)) { if (U.esc) { e.preventDefault(); U.esc(); } return; } if (on && on.type === 'range' && /^Arrow(Left|Right)$/.test(c)) { if (e.pad) { on.value = +on.value + (c === 'ArrowRight' ? 5 : -5); on.dispatchEvent(new Event('input')); } return; }
      if (/^Arrow/.test(c)) { e.preventDefault(); U.hop(/Down|Right/.test(c) ? 1 : -1); } else if (e.pad && c === 'Enter' && on) on.click(); return;
    }
    if (this.state !== 'menu' || this.going) return; const w = U.world; if (c === 'ArrowLeft' || c === 'KeyA') U.step(-1); else if (c === 'ArrowRight' || c === 'KeyD') U.step(1); else if (c === 'ArrowUp' || c === 'KeyW') this.pickWorld((w + 3) % 4); else if (c === 'ArrowDown' || c === 'KeyS') this.pickWorld((w + 1) % 4); else if (/^Digit[1-4]$/.test(c)) this.pickWorld(+c[5] - 1); else if (c === 'Enter' || c === 'Space') { if (on && !e.pad) return; this.launch(); } else return; e.preventDefault();
  }
  // a tap on a jet makes it the target
  choose(x, y) { if (this.state !== 'fly' || this.paused) return; const g = this.g; let b = 64, t = null; for (const c of g.foes()) if (this.hud.at(c.p, this.v.cam)) { const d = Math.hypot(this.hud.sx - x, this.hud.sy - y); if (d < b) { b = d; t = c; } } if (t && t !== g.lock.t) { g.lock.t = t; g.lock.k = 0; g.lock.hold = 9; this.snd.ui('tick'); } }
  // said once in a lifetime, and only when nobody else is talking
  hint(id, text) { const h = this.hints || (this.hints = store.get('hints', {})); if (h[id] || this.hud.st > 0 || this.snd.t < this.snd.vt || this.snd.q.length) return; h[id] = 1; store.set('hints', h); this.hud.say('', text, 4.2); }
  teach() { const g = this.g, m = this.m, t = this.input.touch, me = g.me; if (!me || !me.live || g.in.auto) return; if (m.s === 'intro' && m.t > 3.2) this.hint('steer', t ? 'Drag anywhere on the left to steer.' : 'Steer with the mouse or WASD. P pauses and lists every key.'); if (g.calm) return; for (const q of g.arms.M) if (q.target === me && !q.lost && q.p.distanceTo(me.p) < 1500) return this.hint('evade', t ? 'A missile is on you. Tap Evade.' : 'A missile is on you. Press F to evade.'); if (g.lock.t && g.off < .5 && g.range < 3300) this.hint('lock', t ? 'Keep the nose near the red box. When it locks, tap Missile.' : 'Keep the nose near the red box. When it locks, press E.'); if (g.lock.t && g.off < .25 && g.range < 1200) this.hint('gun', t ? 'Close enough for guns. Put the cross on the circle and hold Gun.' : 'Close enough for guns. Put the cross on the circle and hold Space.'); if (m.t > 16) this.hint('auto', t ? 'Autopilot hunts and dodges for you. The weapons stay yours.' : 'T turns on the autopilot. It hunts and dodges, you shoot.'); if (g.spec >= 1 && m.t > 9) this.hint('spec', JETS[me.id].skill + ' is ready. ' + JETS[me.id].skillLine); }
  // ---- what happened, told to the eyes and ears
  news() {
    const v = this.v, s = () => this.snd, p = new T.Vector3(); return {
      born: c => v.born(c), gone: c => v.gone(c), shift: (x, z) => { v.shift(x, z); },
      hurt: (c, n, by, at, how) => { if (how === 'gun') v.fx.hit(p.copy(c.p).add(at), c.fly.b.v, c.me ? 5 : 9); if (c.me) { this.m.hurt = (this.m.hurt || 0) + Math.min(n, 60); this.red = Math.min(1, (this.red || 0) + n * .03 + .2); v.rig.kick(how === 'gun' ? .35 : 1.3); buzz(how === 'gun' ? 12 : 60); s().hit(how); } else if (by && by.me && how === 'gun') s().tick_(); },
      down: (c, by, how) => { v.burst(c, how); s().boom(c.p, c.ace ? 1.5 : 1); v.gone(c); if (by === this.g.me) { buzz([40, 30, 60]); v.rig.kick(.5); } this.m.down(c, by); }, lost: (c, by, how) => { v.burst(c, how); s().boom(c.p, 1.4); v.gone(c); buzz([80, 40, 120]); this.m.dead(); },
      gun: (c, q) => { v.muzzle(c, q); s().gun(c); }, launch: m => { if (m.by.me) { v.rig.kick(.28); if (Math.random() < .35) s().fox(m); } }, flares: c => s().flare(c), special: (id, l) => { s().special(id); v.special(this.g.me); this.hud.say('', JETS[id].skill, 1.4); }, warn: m => s().alarm(m), missed: () => { if (this.g.over) return; s().whoosh(); }, target: () => { }, loaded: () => { }, charged: () => { s().ui('ready'); }, bump: (c, h, hard) => { p.set(...h.at); v.fx.sparks(p, c.fly.b.v, 26, 50, .5, [24, 13, 5], 1.2); if (!hard) { v.fx.dust(p, c.fly.b.v, 2.4); s().scrape(); v.rig.kick(1.1); buzz(50); } }, thud: (q, k) => s().boom(q, .5), step: () => { }
    };
  }
  frame(t) {
    if (this.dead) return; requestAnimationFrame(q => this.frame(q)); let raw = (t - this.last) / 1000; this.last = t; if (!(raw > 0)) return; const over = raw > .25; raw = clamp(raw, .002, .066); if (!this.input.live) this.input.menu(); if (this.still || document.hidden) return; this.avg += (raw - this.avg) * .12; const d = Math.abs(raw - this.avg) < .0045 ? this.avg : raw; if (!over) this.adapt(raw); if (this.paused) return; this.step(d); this.v.draw(d);
  }
  step(d) {
    const g = this.g, v = this.v, m = this.m; if (this.state === 'fly') { const I = this.input.read(d); g.in.x = I.x; g.in.y = I.y; g.in.gun = I.gun; g.in.boost = I.boost; g.in.brake = I.brake; g.wide = this.input.touch; } else { g.in.x = g.in.y = 0; g.in.gun = g.in.boost = g.in.brake = false; }
    this.slow = damp(this.slow, m.on ? m.slow : 1, 9, d); const dt = d * this.slow; if (dt > .023) { g.step(dt / 2); g.step(dt / 2); } else g.step(dt); if (this.state === 'fly') m.tick(dt, d);
    if (this.state === 'menu' && g.me) { this.mt += d; if (this.mt > 34 && !this.going) { this.fade = 0; if (this.mt > 34.5) { const r = v.rig.t; this.show(); v.rig.t = r; this.fade = 1; } } }
    v.tick(dt, g, d); if (this.state === 'fly') { this.hud.tick(d, g, v.cam); if (m.on) this.teach(); } this.snd.tick(d, g, v, this.slow); const u = v.gfx.u; this.red = Math.max(0, (this.red || 0) - d * 1.7); u.uHurt.value = Math.max(this.red, this.state === 'fly' && g.me && g.me.live ? sat(.32 - g.me.hp / g.me.max) * 1.6 : 0); this.fd = damp(this.fd ?? 0, this.fade ?? 1, this.fade === 0 ? 14 : 4.5, d); u.uFade.value = this.fd; u.uSpeed.value = v.rig.boost;
  }
}
const app = new App(); if (Q.has('debug')) window.app = app; document.addEventListener('visibilitychange', () => { if (document.hidden) { if (app.state === 'fly' && !app.paused) app.pause(); app.snd && app.snd.hush(true); } else { app.last = performance.now(); if (!app.paused) app.snd && app.snd.hush(false); } }); app.open();
