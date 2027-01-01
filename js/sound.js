// Engines, guns, blasts, voices and music. The world is quiet until the first touch, as browsers want it
import { getBuffer, getJSON, note, clamp, damp, sat, store, rnd, mix } from './util.js';
import { LINES } from './mission.js';
import * as T from '../lib/three.module.min.js';
const a = new T.Vector3(), CN = { j20: 1, j35: 1, j16: 1 };
export class Snd {
  constructor() { this.c = null; this.raw = {}; this.buf = {}; this.off = { fx: 0, voice: 0 }; this.want = null; this.q = []; this.lv = { music: store.get('vMus', .7), sfx: store.get('vSfx', .9), voice: store.get('vVoc', .9) }; this.t = 0; this.vt = 0; this.bt = 0; this.beep = 0; this.near = new Map(); for (const n of ['pointerup', 'touchend', 'keydown', 'click']) addEventListener(n, () => this.wake(), { passive: true }); }
  async load() { try { this.J = await getJSON('snd/snd.json'); } catch (e) { note(e.message); return; } const one = async n => { try { this.raw[n] = await getBuffer(`snd/${n}.mp3`); if (this.c) await this.open(n); } catch (e) { note(e.message); } }; await one('menu'); await one('fx'); await one('voice'); for (const n of ['cruise', 'fight', 'ace', 'end', 'lost']) await one(n); }
  async open(n) {
    if (this.buf[n] || !this.raw[n]) return; const r = this.raw[n]; this.raw[n] = null; const b = await new Promise((ok, no) => { const p = this.c.decodeAudioData(r, ok, no); p && p.catch && p.catch(no); }); this.buf[n] = b;
    // each browser puts a slightly different silence before an mp3. a click at the front tells how much
    if (n === 'fx' || n === 'voice') { const d = b.getChannelData(0), m = Math.min(d.length, b.sampleRate * .16 | 0); let k = 0, h = 0; for (let i = 0; i < m; i++) if (Math.abs(d[i]) > h) { h = Math.abs(d[i]); k = i; } this.off[n] = k / b.sampleRate - .0203; } if (n === 'fx') this.engines(); if (n === this.want) this.music(n, true);
  }
  wake() {
    if (this.c) { if (this.c.state !== 'running' && !document.hidden) this.c.resume().catch(() => { }); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { }
    const c = (this.c = new A({ latencyHint: 'interactive' })); const g = (v, to) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; }; const co = c.createDynamicsCompressor(); co.threshold.value = -12; co.knee.value = 12; co.ratio.value = 5; co.attack.value = .004; co.release.value = .18; co.connect(c.destination); this.all = g(.95, co); this.mf = c.createBiquadFilter(); this.mf.type = 'lowpass'; this.mf.frequency.value = 20000; this.mf.connect(this.all); this.bM = g(this.lv.music * .62, this.mf); this.dM = g(1, this.bM); this.sf = c.createBiquadFilter(); this.sf.type = 'lowpass'; this.sf.frequency.value = 20000; this.sf.connect(this.all); this.bS = g(this.lv.sfx, this.sf); this.bU = g(this.lv.sfx * .8, this.all); this.bV = g(this.lv.voice * 1.25, this.all); this.G = g; c.resume().catch(() => { }); (async () => { for (const n of ['menu', 'fx', 'voice', 'cruise', 'fight', 'ace', 'end', 'lost']) await this.open(n).catch(e => note(n + ': ' + (e && e.message))); })();
  }
  level(k, v) { this.lv[k] = v; if (!this.c) return; const t = this.c.currentTime; if (k === 'music') this.bM.gain.setTargetAtTime(v * .62, t, .05); if (k === 'sfx') { this.bS.gain.setTargetAtTime(v, t, .05); this.bU.gain.setTargetAtTime(v * .8, t, .05); } if (k === 'voice') this.bV.gain.setTargetAtTime(v * 1.25, t, .05); }
  // ---- one sound from the strip
  one(n, g = 1, o = {}) { const b = this.buf.fx, s = this.J && this.J.fx[n]; if (!this.c || !b || !s || g < .004 || this.c.state !== 'running') return; const c = this.c, x = c.createBufferSource(), v = c.createGain(), t = c.currentTime + (o.wait || 0); x.buffer = b; x.playbackRate.value = o.rate || 1; v.gain.value = g; let e = v; if (o.low) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.low; v.connect(f); e = f; } if (o.pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1); e.connect(p); e = p; } e.connect(o.ui ? this.bU : this.bS); x.connect(v); x.start(t, Math.max(0, s[0] + this.off.fx), s[1]); return x; }
  loop(n) { const s = this.J.fx[n], c = this.c, x = c.createBufferSource(), v = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : null; x.buffer = this.buf.fx; x.loop = true; x.loopStart = s[0] + this.off.fx; x.loopEnd = s[0] + this.off.fx + s[1]; v.gain.value = 0; x.connect(v); if (p) { v.connect(p); p.connect(this.bS); } else v.connect(this.bS); x.start(0, x.loopStart + Math.random() * s[1] * .9); return { x, v: v.gain, r: x.playbackRate, p: p && p.pan }; }
  engines() { if (this.L || !this.J) return; this.L = {}; for (const n of ['eng', 'roar', 'wind', 'gun', 'growl', 'tone']) this.L[n] = this.loop(n); this.L.e1 = this.loop('roar'); this.L.e2 = this.loop('roar'); this.L.gunE = this.loop('gun'); }
  // where in the world: loudness, side, and the time the sound takes
  from(p, ref) { const v = this.v; if (!v) return { g: 1, pan: 0, d: 0 }; a.copy(p).sub(v.cam.position); const d = a.length(); a.applyQuaternion(v.cam.quaternion.clone().invert()); return { d, g: 1 / (1 + (d / ref) * (d / ref)), pan: clamp(a.x / Math.max(d, 1) * .8, -.8, .8) }; }
  // ---- what the fight reports
  gun(k) { if (!k.me) { this.eg = .14; this.ep = this.from(k.p, 260); } }
  launch(m) { const f = this.from(m.p, m.by.me ? 400 : 240); this.one('msl', m.by.me ? .62 : f.g * .8, { pan: f.pan, rate: rnd(.94, 1.06), low: m.by.me ? 0 : 3200 }); }
  fox() { this.radio('fox' + (1 + Math.random() * 4 | 0), 0, 1); }
  zip() { if (this.t - (this.zt || 0) < .05) return; this.zt = this.t; this.one('zip' + (Math.random() * 3 | 0), .42, { pan: rnd(-.8, .8), rate: rnd(.85, 1.2) }); }
  boom(p, k = 1) { const f = this.from(p, 520), w = Math.min(.9, f.d / 343 * .28); if (f.d < 1500) this.one('boom' + (Math.random() * 3 | 0), Math.min(1, f.g * 1.15 * k + .06), { pan: f.pan * .7, wait: w, rate: rnd(.86, 1.08), low: f.d > 700 ? 2600 : 0 }); this.one('far' + (Math.random() * 2 | 0), Math.min(.8, .34 * k + .3 * f.g), { pan: f.pan * .5, wait: w + .05, rate: rnd(.9, 1.1) }); }
  // through the speed of sound. your own you feel more than hear, that of another comes late and from its side
  sonic(k) { if (k.me) { this.one('sonic', .92, { rate: .96 }); this.one('mpass', .5, { rate: .8 }); return; } const f = this.from(k.p, 420); if (f.d < 3200) this.one('sonic', Math.min(.8, f.g * 1.1 + .05), { pan: f.pan * .8, wait: Math.min(1.1, f.d / 343 * .35), rate: rnd(.95, 1.06), low: f.d > 900 ? 1400 : 0 }); }
  hit(how) { this.one('hit' + (Math.random() * 3 | 0), how === 'gun' ? .5 : .95, { rate: rnd(.85, 1.15), pan: rnd(-.4, .4) }); if (how !== 'gun') this.one('boom0', .5, { rate: 1.15 }); }
  tick_() { if (this.t - (this.kt || 0) < .045) return; this.kt = this.t; this.one('tick', .34, { ui: 1, rate: rnd(.95, 1.05) }); }
  whoosh() { this.one('mpass', .8, { rate: rnd(.9, 1.1), pan: rnd(-.6, .6) }); }
  flare(k) { const f = this.from(k.p, 200); this.one('flare', k.me ? .7 : f.g * .7, { pan: f.pan }); if (k.me) this.cock('flare', 5); }
  special(id) { this.one(id === 'j35' ? 'ghost' : 'spec', .85); }
  scrape() { this.one('scrape', .9, { rate: rnd(.85, 1.1) }); }
  pass(w) { this.one('pass', .95, { wait: w, pan: .1 }); }
  thunder() { this.one('thunder', .7, { rate: rnd(.8, 1.05), pan: rnd(-.6, .6) }); }
  alarm() { this.cock('missile', 6.5); }
  ui(n) { this.one({ tick: 'utick' }[n] || n, n === 'go' ? .9 : .6, { ui: 1 }); if (n === 'ready') this.cock('ready', 12); if (n === 'on') this.cock('auto', 3); }
  // ---- voices: the jet itself, in its own language, and the people on the radio
  clip(n, g = 1) { const b = this.buf.voice, s = this.J && this.J.voice[n]; if (!this.c || !b || !s || this.c.state !== 'running') return 0; const x = this.c.createBufferSource(), v = this.c.createGain(); x.buffer = b; v.gain.value = g; x.connect(v); v.connect(this.bV); x.start(0, Math.max(0, s[0] + this.off.voice), s[1]); return s[1]; }
  cock(n, gap) { const k = 'c' + n; if (this.t - (this[k] ?? -99) < gap || this.t < this.bt || this.shh) return; this[k] = this.t; const d = this.clip((CN[this.id] ? 'z_' : 'b_') + n, .95); this.bt = this.t + d + .15; }
  say(id, wait = 0) { this.radio(id, wait); }
  radio(id, wait = 0, soft) { if (soft && (this.q.length || this.t < this.vt)) return; if (this.q.length > 3) this.q.splice(1, 1); this.q.push({ id, at: this.t + wait }); }
  talk() { const n = this.q[0]; if (!n || this.t < n.at || this.t < this.vt) return; this.q.shift(); const L = LINES[n.id], d = this.clip(n.id, L ? 1 : .8), est = d || (L ? L[1].length * .058 + .5 : .8); this.vt = this.t + est + .25; if (L && this.hud) this.hud.say(L[0], L[1], est + .9); if (this.c && d) { const g = this.dM.gain, t = this.c.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(.5, t, .06); g.setTargetAtTime(1, t + d, .35); } }
  // ---- music
  music(n, again) {
    if (n === this.want && !again) return; if (!again && n === this.playing) { this.want = n; return; } this.want = n; if (!this.c || !this.buf[n]) return; const c = this.c, t = c.currentTime, L = this.J.loop[n], fade = n === 'ace' || n === 'fight' ? .5 : 1.3; if (this.mu) { const o = this.mu; o.g.gain.cancelScheduledValues(t); o.g.gain.setValueAtTime(o.g.gain.value, t); o.g.gain.linearRampToValueAtTime(0, t + fade * 1.4); o.x.stop(t + fade * 1.4 + .1); }
    const x = c.createBufferSource(), g = c.createGain(); x.buffer = this.buf[n]; if (L) { x.loop = true; x.loopStart = .3; x.loopEnd = .3 + L; } g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(n === 'menu' ? 1.05 : n === 'cruise' ? 1.1 : 1, t + (L ? fade : .02)); x.connect(g); g.connect(this.dM); x.start(t, L ? .05 : 0); this.mu = { x, g }; this.playing = n;
  }
  hush(on) { this.shh = on; if (!this.c) return; const t = this.c.currentTime; this.mf.frequency.setTargetAtTime(on ? 420 : 20000, t, .12); if (document.hidden) { this.c.suspend().catch(() => { }); return; } if (this.c.state === 'suspended') this.c.resume().catch(() => { }); this.bS.gain.setTargetAtTime(on ? 0 : this.lv.sfx, t, .08); }
  quiet() { this.q.length = 0; this.vt = 0; }
  // ---- every picture
  tick(dt, g, v, slow) {
    this.t += dt; this.v = v; this.id = g.me ? g.me.id : ''; this.talk(); const L = this.L; if (!L || !this.c) return; const t = this.c.currentTime, S = (p, x, k = .06) => p.setTargetAtTime(x, t, k), me = g.me, fly = me && me.live, F = me && me.fly, inn = v.rig.mode === 'nose', far = fly ? 1 / (1 + Math.pow(me.p.distanceTo(v.cam.position) / 70, 2)) : 0, m = g.calm && !g.play ? .42 : 1; this.eg = Math.max(0, (this.eg || 0) - dt);
    if (fly) { const s = F.sp / 250; S(L.eng.v, (.17 + .10 * F.heat) * far * m * (inn ? .8 : 1)); S(L.eng.r, clamp(.72 + .30 * F.heat + .16 * F.boost + (s - 1) * .12, .5, 1.6) * mix(.55, 1, slow)); S(L.roar.v, (.05 * F.heat + .50 * F.boost) * far * m * (inn ? .55 : 1)); S(L.roar.r, (.86 + .16 * F.boost + (s - 1) * .06) * mix(.5, 1, slow)); S(L.wind.v, clamp((s - .4) * .13 + Math.abs(F.g) * .010 + F.brake * .10 + sat((120 - F.agl) / 120) * .08, 0, .42) * m); S(L.wind.r, clamp(.6 + s * .42 + Math.abs(F.al) * .5, .5, 1.8)); } else for (const n of ['eng', 'roar', 'wind']) S(L[n].v, 0, .15);
    const f = fly && g.firing > 0; S(L.gun.v, f ? .52 : 0, f ? .008 : .02); if (this.wf && !f) this.one('gunt', .4); this.wf = f; const e = this.eg > 0 && this.ep; S(L.gunE.v, e ? Math.min(.4, e.g * .6) : 0, .02); if (e && L.gunE.p) S(L.gunE.p, e.pan); S(L.gunE.r, .8);
    // other jets close by, bent by their speed
    const near = []; for (const c of g.crafts) if (c !== me && c.live) { const d = c.p.distanceTo(v.cam.position); near.push([d, c]); const o = this.near.get(c); if (o && o.d < 170 && d > o.d && !o.p) { this.one('fpass', .85 * (1 - o.d / 260), { pan: this.from(c.p, 100).pan, rate: rnd(.92, 1.08) }); o.p = 1; } if (o) { if (d > 400) o.p = 0; o.d = d; } else this.near.set(c, { d, p: 0 }); } if (this.near.size > 24) this.near.clear(); near.sort((x, y) => x[0] - y[0]); [L.e1, L.e2].forEach((l, i) => { const n = near[i]; if (!n) return S(l.v, 0); const q = this.from(n[1].p, 95); a.copy(n[1].p).sub(v.cam.position).normalize(); const vr = n[1].fly.b.v.dot(a) - v.cv.dot(a); S(l.v, Math.min(.42, q.g * .7)); S(l.r, clamp(343 / (343 + vr * .7), .55, 1.8)); l.p && S(l.p, q.pan); });
    // seeker and warnings
    const K = g.lock, ok = fly && !g.calm && K.t && g.rails.some(r => r >= 1); this.lk = ok && K.k >= 1 ? (this.lk || 0) + dt : 0; S(L.growl.v, ok && K.k > .02 && K.k < 1 ? .16 : 0, .03); S(L.growl.r, .9 + .5 * (K.k || 0)); S(L.tone.v, this.lk > 0 && this.lk < 1.1 ? .15 : 0, .03);
    let d = 1e9; if (fly) for (const q of g.arms.M) if (q.target === me && !q.lost) d = Math.min(d, q.p.distanceTo(me.p)); if (d < 1e8) { this.beep -= dt; if (this.beep < 0) { this.beep = clamp(d / 4200, .085, .5); this.one('beep', .55, { ui: 1, rate: d < 700 ? 1.35 : 1 }); } } else this.beep = 0; if (fly && g.low && !g.in.auto) this.cock('pull', 2.4); if (fly && me.hp < 26 && !g.calm) this.cock('hull', 11);
    S(this.sf.frequency, slow < .6 ? 700 : inn ? 5200 : 20000, .1); if (!this.shh) S(this.mf.frequency, slow < .6 ? 900 : 20000, .15);
  }
}
