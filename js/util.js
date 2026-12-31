// Small tools: numbers, chance, and fetching things so that one lost packet never stops the game
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), sat = x => (x < 0 ? 0 : x > 1 ? 1 : x), mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
export const TAU = Math.PI * 2, DEG = Math.PI / 180;
export const wrapAngle = a => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };
export const pick = a => a[(Math.random() * a.length) | 0], rnd = (a, b) => a + Math.random() * (b - a);
export function rand(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const $ = id => document.getElementById(id);
export const breathe = () => new Promise(r => { let d = 0; const f = () => d || ((d = 1), r()); requestAnimationFrame(() => setTimeout(f, 0)); setTimeout(f, 60); });

// ---- the diary of a start, shown when something goes wrong
export const diary = []; export const note = s => { diary.push((performance.now() / 1000).toFixed(1) + 's ' + String(s).slice(0, 300)); if (diary.length > 80) diary.splice(20, 1); };

// ---- fetching. Whatever gets lost is asked for again, first the same way, then the older way
const WAIT = [250, 900, 2200, 4500, 8000]; let free = 6; const line = [];
const slot = () => (free > 0 ? void free-- : new Promise(r => line.push(r))), leave = () => { const r = line.shift(); r ? r() : free++; };
export const progress = { want: 0, have: 0 };
const base = new URL('../', import.meta.url).href, at = n => new URL(n, base).href;
const usual = async (n, ms, as) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const r = await fetch(at(n), { signal: c.signal }); if (!r.ok) throw new Error('answer ' + r.status); return await r[as](); } finally { clearTimeout(t); } };
const older = (n, ms, as) => new Promise((ok, no) => { const x = new XMLHttpRequest(); x.open('GET', at(n)); x.responseType = as === 'arrayBuffer' ? 'arraybuffer' : as; x.timeout = ms; x.onload = () => (x.status === 200 && x.response ? ok(x.response) : no(new Error('answer ' + x.status))); x.onerror = () => no(new Error('no answer')); x.ontimeout = () => no(new Error('too slow')); x.send(); });
async function again(n, f) {
  progress.want++; await slot();
  try { for (let i = 0; ; i++) { try { const r = await f(i); progress.have++; return r; } catch (e) { note(n + ' did not come: ' + (e && e.message)); if (i >= WAIT.length) throw new Error('A part of the game did not arrive (' + n + ')'); if (navigator.onLine === false) await new Promise(r => { addEventListener('online', r, { once: true }); setTimeout(r, 20000); }); await new Promise(r => setTimeout(r, WAIT[i])); } } } finally { leave(); }
}
const get = (n, as) => again(n, i => (i & 1 ? older(n, 40000 + 20000 * i, as) : usual(n, 40000 + 20000 * i, as)));
export const getJSON = n => get(n, 'json'), getBuffer = n => get(n, 'arrayBuffer');
const picture = (src, ms) => new Promise((ok, no) => { const i = new Image(), t = setTimeout(() => end(new Error('too slow')), ms), end = e => { clearTimeout(t); i.onload = i.onerror = null; e ? no(e) : ok(i); }; i.onload = () => end(i.naturalWidth ? null : new Error('empty picture')); i.onerror = () => end(new Error('no picture')); i.src = src; });
export const getImage = n => again(n, async i => { if (!(i & 1)) return picture(at(n), 40000 + 20000 * i); const u = URL.createObjectURL(await older(n, 40000 + 20000 * i, 'blob')); try { return await picture(u, 20000); } finally { URL.revokeObjectURL(u); } });
// the plain numbers in a picture
export function pixels(img, w = img.naturalWidth, h = img.naturalHeight) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data; c.width = c.height = 1; return d; }

// ---- numbers packed as a grey PNG, so that any host will carry them. Unpacked by hand, so that no browser can touch the colours
export async function getPacked(n) {
  const b = new Uint8Array(await getBuffer(n)), v = new DataView(b.buffer); let o = 8, w = 0, h = 0; const parts = [];
  while (o < b.length) { const len = v.getUint32(o), t = String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7]); if (t === 'IHDR') { w = v.getUint32(o + 8); h = v.getUint32(o + 12); } else if (t === 'IDAT') parts.push(b.subarray(o + 8, o + 8 + len)); else if (t === 'IEND') break; o += 12 + len; }
  const raw = await inflate(parts), out = new Uint8Array(w * h); for (let y = 0; y < h; y++) out.set(raw.subarray(y * (w + 1) + 1, (y + 1) * (w + 1)), y * w); return out;
}
async function inflate(parts) {
  if (typeof DecompressionStream === 'function') try { return new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); } catch (e) { note('built-in unpacking failed: ' + e.message); }
  let n = 0; for (const p of parts) n += p.length; const a = new Uint8Array(n); n = 0; for (const p of parts) { a.set(p, n); n += p.length; } return slowInflate(a);
}
// RFC 1951, for browsers that cannot do it themselves
function slowInflate(src) {
  let p = 2, bit = 0, nb = 0, out = new Uint8Array(src.length * 4), o = 0; const need = k => { if (o + k > out.length) { const t = new Uint8Array(Math.max(out.length * 2, o + k)); t.set(out); out = t; } };
  const bits = n => { while (nb < n) { bit |= src[p++] << nb; nb += 8; } const r = bit & ((1 << n) - 1); bit >>>= n; nb -= n; return r; };
  const tree = L => { const c = new Uint16Array(16), s = new Uint16Array(L.length), f = new Uint16Array(16); for (const l of L) c[l]++; c[0] = 0; for (let i = 1; i < 16; i++) f[i] = f[i - 1] + c[i - 1]; for (let i = 0; i < L.length; i++) if (L[i]) s[f[L[i]]++] = i; return { c, s }; };
  const sym = t => { let code = 0, first = 0, idx = 0; for (let l = 1; l < 16; l++) { code |= bits(1); const n = t.c[l]; if (code - n < first) return t.s[idx + (code - first)]; idx += n; first = (first + n) << 1; code <<= 1; } throw new Error('bad data'); };
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0], DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DX = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13], OR = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  for (let last = 0; !last;) {
    last = bits(1); const t = bits(2); if (t === 0) { bit = nb = 0; const n = src[p] | (src[p + 1] << 8); p += 4; need(n); out.set(src.subarray(p, p + n), o); o += n; p += n; continue; }
    let lt, dt; if (t === 1) { const L = new Uint8Array(288); L.fill(8, 0, 144); L.fill(9, 144, 256); L.fill(7, 256, 280); L.fill(8, 280); lt = tree(L); dt = tree(new Uint8Array(30).fill(5)); }
    else { const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, C = new Uint8Array(19); for (let i = 0; i < nc; i++) C[OR[i]] = bits(3); const ct = tree(C), L = new Uint8Array(nl + nd); for (let i = 0; i < nl + nd;) { const s = sym(ct); if (s < 16) L[i++] = s; else { let q = 0, k; if (s === 16) { q = L[i - 1]; k = 3 + bits(2); } else k = s === 17 ? 3 + bits(3) : 11 + bits(7); while (k--) L[i++] = q; } } lt = tree(L.subarray(0, nl)); dt = tree(L.subarray(nl)); }
    for (;;) { const s = sym(lt); if (s < 256) { need(1); out[o++] = s; } else if (s === 256) break; else { const n = LB[s - 257] + bits(LX[s - 257]), d = sym(dt), k = DB[d] + bits(DX[d]); need(n); for (let i = 0; i < n; i++, o++) out[o] = out[o - k]; } }
  }
  return out.subarray(0, o);
}
export const fromBase64 = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
export const store = { get(k, d) { try { const v = JSON.parse(localStorage.getItem('rimfire') || '{}')[k]; return v === undefined ? d : v; } catch { return d; } }, set(k, v) { try { const o = JSON.parse(localStorage.getItem('rimfire') || '{}'); o[k] = v; localStorage.setItem('rimfire', JSON.stringify(o)); } catch { } } };
