// SPDX-License-Identifier: AGPL-3.0-or-later
// Score by Ear, drum kits: ready ones for the drum set and the drumline, and your own, where every drum can be
// tuned, made longer or shorter, louder, darker, or changed for another one. Every sound is made here, not recorded.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
var SBK = (function () {
"use strict";
var M = typeof SBM !== "undefined" ? SBM : require("./music.js"), RATE = 48000, TAU = 2 * Math.PI;

// ---- Making a drum from numbers
var seed = 7; function noise() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; }
function low(b, hz) { var a = 1 - Math.exp(-TAU * hz / RATE), y = 0; for (var i = 0; i < b.length; i++) { y += a * (b[i] - y); b[i] = y; } return b; }
function high(b, hz) { var a = 1 - Math.exp(-TAU * hz / RATE), y = 0; for (var i = 0; i < b.length; i++) { y += a * (b[i] - y); b[i] -= y; } return b; }
function hiss(b, gain, dec, lo, hi, at) { var a = Math.round((at || 0) * RATE), n = Math.min(b.length - a, Math.ceil(dec * 8 * RATE)); if (n <= 0) return; var h = new Float32Array(n), i; for (i = 0; i < n; i++) h[i] = noise() * Math.exp(-i / RATE / dec); if (lo) high(h, lo); if (hi) low(h, hi); for (i = 0; i < n; i++) b[a + i] += h[i] * gain; }
// A skin: the tone falls a little at the start. up: how much higher it begins, fall: how fast it comes down.
function skin(b, f, up, fall, dec, gain) { var p = 0, n = Math.min(b.length, Math.ceil(dec * 8 * RATE)); for (var i = 0; i < n; i++) { var t = i / RATE; p += TAU * f * (1 + (up - 1) * Math.exp(-t / fall)) / RATE; b[i] += Math.sin(p) * Math.exp(-t / dec) * gain * Math.min(1, i / 40); } }
var METAL = [1, 1.342, 1.523, 1.918, 2.371, 2.742, 3.113, 3.547, 4.077, 4.631];
var SHAPE = {
  drum: function (b, s) { skin(b, s.f, s.up || 1.6, s.fall || 0.02, s.d, 1); skin(b, s.f * 1.59, 1.2, 0.01, s.d * 0.45, s.over === undefined ? 0.25 : s.over); hiss(b, s.click || 0, 0.004, 1200, 9000); hiss(b, s.air || 0, s.d * 0.3, 0, 500); if (s.drive) for (var i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * s.drive) / Math.tanh(s.drive); },
  snare: function (b, s) { skin(b, s.f, 1.35, 0.012, s.d, s.body === undefined ? 0.6 : s.body); skin(b, s.f * 1.7, 1.2, 0.01, s.d * 0.6, 0.3); hiss(b, s.w, s.wd, s.lo || 1400, s.hi || 11000); hiss(b, s.crack || 0.5, 0.004, 900, 9000); if (s.rim) { skin(b, s.f * 3.4, 1.05, 0.004, 0.035, s.rim); skin(b, s.f * 5.6, 1, 0.004, 0.02, s.rim * 0.5); } },
  metal: function (b, s) { var n = Math.min(b.length, Math.ceil(s.d * 7 * RATE)), i; METAL.forEach(function (m, k) { var f = s.f * m, w = TAU * f / RATE, d = s.d / (1 + k * 0.12); if (f < 20000) for (i = 0; i < n; i++) b[i] += (Math.sin(w * i + k * 1.7) > 0 ? 1 : -1) * Math.exp(-i / RATE / d) * 0.09; }); high(b, s.lo); high(b, s.lo); hiss(b, s.wash === undefined ? 0.6 : s.wash, s.d * 0.8, s.lo, s.hi || 0); if (s.ping) { skin(b, s.ping, 1, 0.01, s.pd || 0.25, 0.35); skin(b, s.ping * 1.49, 1, 0.01, (s.pd || 0.25) * 0.7, 0.2); } if (s.slow) for (i = 0; i < b.length && i < s.slow * RATE; i++) b[i] *= i / RATE / s.slow; if (s.hi) low(b, s.hi); },
  brush: function (b, s) { var n = Math.min(b.length, Math.round(s.d * RATE)), h = new Float32Array(n), i; for (i = 0; i < n; i++) { var t = i / n; h[i] = noise() * Math.pow(Math.sin(Math.PI * Math.min(1, t * (s.tap ? 1 : 1))), 0.8) * (0.7 + 0.3 * Math.sin(t * 40)); } if (s.tap) for (i = 0; i < n; i++) h[i] = noise() * Math.exp(-i / RATE / (s.d * 0.25)) * Math.min(1, i / 150); high(h, 1500); low(h, 7500); for (i = 0; i < n; i++) b[i] += h[i]; if (s.f) skin(b, s.f, 1.2, 0.01, 0.05, 0.12); },
  tick: function (b, s) { skin(b, s.f, 1.03, 0.004, s.d, 0.8); skin(b, s.f * 2.63, 1, 0.004, s.d * 0.6, 0.3); hiss(b, 0.25, 0.003, 2000, 0); },
  clap: function (b, s) { [0, 0.011, 0.022, 0.03].forEach(function (t, k) { hiss(b, k === 3 ? 0.9 : 0.6, k === 3 ? s.d : 0.006, 900, 5000, t); }); }
};

// ---- Ready kits. In a kit every sound is either { y: how it is made, … }, or a change of the usual sound:
// p half steps, l how long it rings, v how loud, t darker or brighter.
function set(o) {
  var b = o.bass, s = o.snare, t = o.toms, r = o.ride, h = o.hat, c = o.crash, S = Object.assign({ y: "snare" }, s), tom = function (f, i) { return { y: "drum", f: f, up: t.up || 1.35, fall: t.fall || 0.03, d: t.d * [1.25, 1, 0.85][i], click: t.click === undefined ? 0.25 : t.click, over: 0.3, drive: t.drive }; };
  return Object.assign({ 36: Object.assign({ y: "drum" }, b), 38: S, 37: { y: "tick", f: o.click || 820, d: 0.018 }, 43: tom(t.f[0], 0), 47: tom(t.f[1], 1), 50: tom(t.f[2], 2), 51: { y: "metal", f: r.f || 410, lo: r.lo || 3500, d: r.d, wash: r.wash, ping: r.ping, pd: r.pd, hi: r.hi }, 53: { y: "metal", f: r.f || 410, lo: 2500, d: r.d * 0.8, wash: 0.1, ping: r.ping * 0.72, pd: 0.4 }, 42: { y: "metal", f: h.f || 420, lo: h.lo || 6500, d: h.d, hi: h.hi }, 44: { y: "metal", f: h.f || 420, lo: h.lo || 6000, d: h.d * 0.8, wash: 0.4, hi: h.hi }, 46: { y: "metal", f: h.f || 420, lo: h.lo || 6000, d: h.open || 0.28, hi: h.hi }, 49: { y: "metal", f: c.f || 330, lo: c.lo || 2600, d: c.d, wash: c.wash || 1, hi: c.hi }, 126: { y: "brush", d: 0.3 } }, o.more || {});
}
// The five marching basses and their sizes in inches, turned into half steps from the usual 18, 20, 22, 24 and 26.
var SIZES = { 96: 18, 97: 20, 98: 22, 99: 24, 100: 26, 101: 24, 36: 22, 109: 32 }, half = function (n, inches) { return 12 * Math.log(SIZES[n] / inches) / Math.LN2; };
function line(sizes, l, t) { var o = {}; [96, 97, 98, 99, 100].forEach(function (n, i) { o[n] = { p: half(n, sizes[i]), l: l, t: t }; }); o[101] = { p: half(101, sizes[3]), l: l, t: t }; return o; }
function all(ids, x) { var o = {}; ids.forEach(function (n) { o[n] = x; }); return o; }
var TEN = [90, 91, 92, 93, 94, 117, 118, 119, 120, 121], CYM = [103, 104, 105, 106, 107], LAT = [60, 61, 62, 63, 64, 65, 66];
// [id, name, what it is, its sounds, the number of the kit in General MIDI]
var KITS = {
  d: [
    ["", "Standard", "An all-round kit.", {}, 0],
    ["jazz", "Jazz, small and open", "A small bass drum that rings, high toms, a crisp snare and a dry ride.", set({ bass: { f: 74, up: 1.25, fall: 0.03, d: 0.26, click: 0.12, over: 0.35 }, snare: { f: 235, d: 0.09, w: 0.5, wd: 0.1, hi: 9500, crack: 0.35 }, toms: { f: [112, 158, 205], d: 0.3 }, ride: { ping: 3150, d: 0.75, wash: 0.22, pd: 0.3 }, hat: { d: 0.035, open: 0.25, lo: 6000 }, crash: { d: 0.8, lo: 2300 } }), 32],
    ["bebop", "Bebop, very high and dry", "Tuned very high, with a light, clear ride for fast tunes.", set({ bass: { f: 92, up: 1.2, fall: 0.025, d: 0.2, click: 0.15, over: 0.4 }, snare: { f: 280, d: 0.07, w: 0.45, wd: 0.075, crack: 0.45 }, toms: { f: [140, 196, 262], d: 0.24 }, ride: { ping: 3700, d: 0.5, wash: 0.13, pd: 0.22 }, hat: { d: 0.028, open: 0.2 }, crash: { d: 0.6, lo: 2900 } }), 32],
    ["bigband", "Big band", "A bigger bass drum, a full snare and wide cymbals.", set({ bass: { f: 58, up: 1.4, fall: 0.03, d: 0.3, click: 0.22 }, snare: { f: 205, d: 0.1, w: 0.7, wd: 0.13 }, toms: { f: [92, 130, 172], d: 0.34 }, ride: { ping: 2750, d: 1, wash: 0.4 }, hat: { d: 0.045, open: 0.35, lo: 5200 }, crash: { d: 1.2, lo: 1900 } }), 32],
    ["brush", "Jazz with brushes", "Brushes on the snare, soft toms and a quiet ride.", set({ bass: { f: 70, up: 1.2, fall: 0.03, d: 0.24, click: 0.04 }, snare: { f: 235, d: 0.08, w: 0.3, wd: 0.08 }, toms: { f: [108, 152, 200], d: 0.26, click: 0.08 }, ride: { ping: 2900, d: 0.5, wash: 0.3, hi: 9000 }, hat: { d: 0.03, open: 0.2, hi: 10000 }, crash: { d: 0.7, lo: 2300, hi: 9000 }, more: { 38: { y: "brush", d: 0.16, tap: 1, f: 220 }, 126: { y: "brush", d: 0.42 } } }), 40],
    ["rock", "Rock", "A deep, hard bass drum, a loud snare and long cymbals.", set({ bass: { f: 50, up: 2.4, fall: 0.018, d: 0.2, click: 0.6, drive: 1.6 }, snare: { f: 185, d: 0.12, w: 0.85, wd: 0.15, crack: 0.8, rim: 0.2 }, toms: { f: [72, 100, 134], d: 0.38, click: 0.45, drive: 1.3 }, ride: { ping: 2500, d: 1.1, wash: 0.5 }, hat: { d: 0.05, open: 0.4, lo: 5200 }, crash: { d: 1.4, lo: 2000 } }), 16],
    ["metal", "Metal", "Very hard and short, with a clicking bass drum.", set({ bass: { f: 54, up: 3.2, fall: 0.01, d: 0.12, click: 1.3, drive: 2 }, snare: { f: 215, d: 0.08, w: 0.8, wd: 0.11, crack: 1.1, rim: 0.35 }, toms: { f: [68, 94, 126], d: 0.26, click: 0.8, drive: 1.8 }, ride: { ping: 3000, d: 0.7, wash: 0.3 }, hat: { d: 0.035, open: 0.35, lo: 6500 }, crash: { d: 1.3, lo: 2700 } }), 16],
    ["funk", "Funk, tight and dry", "A short bass drum, a high, cracking snare and very short hi-hats.", set({ bass: { f: 62, up: 1.9, fall: 0.015, d: 0.11, click: 0.45 }, snare: { f: 265, d: 0.06, w: 0.75, wd: 0.075, crack: 0.9, rim: 0.3 }, toms: { f: [98, 138, 186], d: 0.18 }, ride: { ping: 2900, d: 0.6, wash: 0.25 }, hat: { d: 0.022, open: 0.2, lo: 7000 }, crash: { d: 0.8, lo: 2900 } }), 8],
    ["soul", "Soul, old studio", "Towels on the drums: short, warm and dark.", set({ bass: { f: 60, up: 1.4, fall: 0.02, d: 0.1, click: 0.1 }, snare: { f: 175, d: 0.06, w: 0.6, wd: 0.08, hi: 6000, crack: 0.35 }, toms: { f: [82, 112, 146], d: 0.13, click: 0.1 }, ride: { ping: 2300, d: 0.6, wash: 0.3, hi: 8000 }, hat: { d: 0.03, open: 0.22, lo: 4800, hi: 9000 }, crash: { d: 0.8, lo: 1800, hi: 8000 } }), 8],
    ["reggae", "Reggae", "A deep, soft bass drum, a ringing high snare and a loud rim click.", set({ click: 980, bass: { f: 48, up: 1.4, fall: 0.03, d: 0.18, click: 0.08 }, snare: { f: 320, d: 0.13, w: 0.4, wd: 0.08, crack: 0.5, rim: 0.35 }, toms: { f: [110, 160, 225], d: 0.2 }, ride: { ping: 2800, d: 0.6, wash: 0.25 }, hat: { d: 0.028, open: 0.18 }, crash: { d: 0.8 } }), 8],
    ["808", "Old drum machine, deep", "A long, humming bass drum, a thin snare and hissing hi-hats.", set({ click: 1700, bass: { f: 49, up: 1.8, fall: 0.025, d: 0.5, click: 0.08, over: 0 }, snare: { f: 180, d: 0.08, w: 0.6, wd: 0.09, lo: 2200, crack: 0.2 }, toms: { f: [80, 120, 165], d: 0.24, click: 0, up: 1.2 }, ride: { ping: 5400, d: 0.35, wash: 0.1, f: 540 }, hat: { d: 0.03, open: 0.25, f: 540, lo: 7500 }, crash: { d: 0.8, f: 540, lo: 3500 } }), 25],
    ["dance", "Dance machine, hard", "A punching bass drum, a noisy snare and bright hi-hats.", set({ click: 1500, bass: { f: 52, up: 4, fall: 0.028, d: 0.22, click: 0.35, over: 0, drive: 1.8 }, snare: { f: 195, d: 0.07, w: 1, wd: 0.13, lo: 1800, crack: 0.5 }, toms: { f: [84, 122, 168], d: 0.22, up: 1.8, click: 0.1 }, ride: { ping: 4200, d: 0.5, wash: 0.4, f: 480 }, hat: { d: 0.03, open: 0.3, f: 480, lo: 8000 }, crash: { d: 1, f: 480, lo: 4000 } }), 24]
  ],
  m: [
    ["", "Standard", "An all-round marching snare.", {}, 0],
    ["corps", "Drum corps, very tight", "Kevlar heads at the highest tension: short, dry and high.", { 84: { y: "snare", f: 410, d: 0.028, body: 0.7, w: 0.6, wd: 0.038, lo: 2400, crack: 1 }, 85: { y: "snare", f: 420, d: 0.05, body: 0.7, w: 0.6, wd: 0.045, lo: 2200, crack: 1.2, rim: 0.8 }, 124: { y: "drum", f: 400, up: 1.1, fall: 0.008, d: 0.05, click: 0.7 }, 87: { p: 2 }, 86: { p: 2 }, 89: { p: 1 } }, 0],
    ["show", "Show band, lower and fuller", "Looser heads, more snare sound and more body.", { 84: { y: "snare", f: 240, d: 0.07, body: 0.7, w: 0.8, wd: 0.09, lo: 1300, crack: 0.7 }, 85: { y: "snare", f: 250, d: 0.09, body: 0.7, w: 0.8, wd: 0.1, crack: 1, rim: 0.6 }, 124: { y: "drum", f: 235, up: 1.2, fall: 0.012, d: 0.12, click: 0.4 }, 87: { p: -2 }, 86: { p: -2 } }, 0],
    ["pipe", "Pipe band, highest and crisp", "Snares under both heads: very high, with a crisp buzz.", { 84: { y: "snare", f: 520, d: 0.022, body: 0.4, w: 1, wd: 0.055, lo: 3200, crack: 0.9 }, 85: { y: "snare", f: 530, d: 0.035, body: 0.5, w: 1, wd: 0.06, lo: 3000, crack: 1.1, rim: 0.6 }, 124: { y: "drum", f: 500, up: 1.05, fall: 0.006, d: 0.04, click: 0.6 }, 87: { p: 4 }, 86: { p: 4 } }, 0],
    ["field", "Old field drum with ropes", "A deep wooden drum with gut snares, as in a fife and drum corps.", { 84: { y: "snare", f: 135, d: 0.13, body: 0.9, w: 0.55, wd: 0.12, lo: 800, hi: 5500, crack: 0.45 }, 85: { y: "snare", f: 140, d: 0.13, body: 0.9, w: 0.55, wd: 0.12, lo: 800, hi: 6500, crack: 0.7, rim: 0.5 }, 124: { y: "drum", f: 130, up: 1.3, fall: 0.02, d: 0.2, click: 0.2 }, 87: { p: -5 }, 86: { p: -5 }, 89: { p: -3 } }, 0],
    ["indoor", "Indoor, short and soft", "Quieter and drier, for a sports hall.", { 84: { l: 0.55, v: 0.8, t: -1 }, 85: { l: 0.6, v: 0.85, t: -1 }, 124: { l: 0.6, v: 0.8 } }, 0]
  ],
  t: [["", "Standard", "An all-round set of tenors.", {}, 0], ["corps", "Drum corps, high", "Tuned high and dry.", all(TEN, { p: 3, l: 0.75, t: 1 }), 0], ["deep", "Deep and round", "Tuned low, with a longer tone.", all(TEN, { p: -4, l: 1.4, t: -1 }), 0], ["small", "Small drums", "Light, small tenors, very high.", all(TEN, { p: 6, l: 0.7 }), 0], ["soft", "Soft mallets", "Darker, without the hard attack.", all(TEN, { p: -1, l: 1.2, t: -3, v: 1.1 }), 0]],
  b: [["", "Standard, 18 to 26 inches", "Five drums: 18, 20, 22, 24 and 26 inches.", {}, 0], ["small", "Small line, 14 to 22 inches", "Five drums: 14, 16, 18, 20 and 22 inches. High and clear, for a small or young band.", line([14, 16, 18, 20, 22], 0.85, 1), 0], ["big", "Big line, 20 to 32 inches", "Five drums: 20, 22, 26, 28 and 32 inches. Deep, for a large field.", line([20, 22, 26, 28, 32], 1.3, 0), 0], ["corps", "Drum corps, 18 to 30 inches", "Five drums: 18, 20, 24, 28 and 30 inches. Clear steps, with a hard attack.", line([18, 20, 24, 28, 30], 0.9, 2), 0], ["show", "Show band, long and booming", "Five drums: 20, 22, 24, 26 and 28 inches, with little muffling.", line([20, 22, 24, 26, 28], 2.2, -1), 0], ["dry", "Indoor, muffled and short", "Five drums: 18, 20, 22, 24 and 26 inches, with much foam.", line([18, 20, 22, 24, 26], 0.45, -1), 0]],
  y: [["", "Standard, 20 inches", "An all-round cymbal line.", {}, 0], ["bright", "Small and bright, 16 inches", "Higher and shorter.", all(CYM, { p: 4, l: 0.7, t: 1 }), 0], ["dark", "Large and dark, 22 inches", "Lower and longer.", all(CYM, { p: -3, l: 1.4, t: -1 }), 0]],
  l: [["", "Standard", "An all-round set of Latin percussion.", {}, 0], ["deep", "Deep, wooden congas", "Lower and warmer.", all(LAT, { p: -3, l: 1.3, t: -1 }), 0], ["salsa", "Salsa, high and sharp", "Tuned high, to cut through a loud band.", all(LAT, { p: 3, l: 0.85, t: 1 }), 0]],
  p: [["", "Standard", "The usual concert percussion.", {}, 0], ["deep", "Large hall", "A deeper bass drum and gong, and longer cymbals.", { 109: { p: -4, l: 1.5 }, 110: { p: -4, l: 1.3 }, 103: { p: -2, l: 1.4 }, 111: { p: -2, l: 1.4 }, 108: { p: -2, l: 1.2 } }, 0]]
};
function kit(kind, id) { var l = KITS[kind] || []; return l.filter(function (x) { return x[0] === id; })[0] || l[0] || ["", "Standard", "", {}, 0]; }
function clean(k, kind) {
  if (!k || typeof k !== "object" || !KITS[kind]) return null; var id = kit(kind, k.id)[0], my = {}, some = false, ok = {}, num = function (x, a, b) { return typeof x === "number" && isFinite(x) ? Math.round(M.clamp(x, a, b) * 100) / 100 : null; }; sounds(kind).forEach(function (s) { ok[s[1]] = 1; });
  Object.keys(k.my && typeof k.my === "object" ? k.my : {}).forEach(function (n) { if (!ok[n]) return; var x = k.my[n] || {}, y = {}, p = num(x.p, -24, 24), l = num(x.l, 0.2, 4), v = num(x.v, 0, 2), t = num(x.t, -4, 4); if (p) y.p = p; if (l && l !== 1) y.l = l; if (v !== null && v !== 1) y.v = v; if (t) y.t = t; if (typeof x.s === "string" && other(x.s)) y.s = x.s; if (Object.keys(y).length) { my[n] = y; some = true; } });
  var o = { id: id }; if (some) o.my = my; if (typeof k.name === "string" && k.name.trim() && some) o.name = k.name.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 40); return id || some ? o : null;
}
// All the sounds of a kind: [name, number]
function sounds(kind) { var l = [], K = M.KITS[kind]; M.places(kind).forEach(function (q) { var e = K.at[q]; l.push([e[0], e[1]]); if (e[3]) l.push([e[3], e[4]]); }); return l; }
// "d:jazz:36" is the bass drum of the jazz kit
function other(s) { var p = s.split(":"), k = p.length === 3 && KITS[p[0]] ? KITS[p[0]].filter(function (x) { return x[0] === p[1]; })[0] : null; return k && sounds(p[0]).some(function (x) { return String(x[1]) === p[2]; }) ? { n: +p[2], x: k[3][p[2]] || {} } : null; }
// What one drum of a kit is made of, or null when it is the usual sound
function at(k, kind, n) {
  if (!k) return null; var base = kit(kind, k.id)[3][n], my = k.my && k.my[n], from = n; if (my && my.s) { var o = other(my.s); if (o) { base = o.x; from = o.n; } } if (!base && !my) return null; base = base || {}; my = my || {}; return { n: from, y: base.y ? base : null, p: (base.y ? 0 : base.p || 0) + (my.p || 0), l: (base.y ? 1 : base.l || 1) * (my.l || 1), v: (base.y ? 1 : base.v === undefined ? 1 : base.v) * (my.v === undefined ? 1 : my.v), t: (base.y ? 0 : base.t || 0) + (my.t || 0) };
}
var top = function (b) { var m = 0; for (var i = 0; i < b.length; i++) { var x = Math.abs(b[i]); if (x > m) m = x; } return m; };
// How long a sound takes to fade: the time in which it loses about two thirds
function fade(b) { var W = 480, l = [], i, j; for (i = 0; i + W <= b.length; i += W) { var s = 0; for (j = 0; j < W; j++) s += b[i + j] * b[i + j]; l.push(Math.sqrt(s / W)); } var m = 0; for (i = 0; i < l.length; i++) if (l[i] > l[m]) m = i; for (j = m; j < l.length && l[j] > l[m] * 0.1; j++); return Math.max(0.004, (j - m) * W / RATE / 2.3); }
// usual(n, len): the usual sound. Gives this drum of the kit, len numbers long.
function make(d, len, usual) {
  var ref = usual(d.n, len), b, i, up = Math.pow(2, d.p / 12); if (!(d.v > 0)) return new Float32Array(len); if (d.y) { seed = 7 + d.n * 131; b = new Float32Array(Math.ceil(len * Math.max(1, up))); SHAPE[d.y.y](b, d.y); } else b = up > 1 ? usual(d.n, Math.ceil(len * up)) : ref; var want = top(ref), was = b;
  if (d.p || d.y) { b = new Float32Array(len); for (i = 0; i < len; i++) { var q = i * up, j = q | 0; if (j + 1 >= was.length) break; b[i] = was[j] + (was[j + 1] - was[j]) * (q - j); } } else b = b.slice(0, len);
  if (d.l !== 1) { var f = fade(b), c = (1 - 1 / d.l) / f, last = 1; for (i = 0; i < len; i++) { var g = Math.exp(Math.min(3.2, i / RATE * c)); last = g; if (g >= 24.5) last = 24.5 * Math.exp(-(i / RATE - 3.2 / c) / (f * d.l)); b[i] *= last; } }
  if (d.t < 0) low(b, 9000 * Math.pow(0.5, -d.t)); if (d.t > 0) { var dark = low(b.slice(), 1800); for (i = 0; i < len; i++) b[i] = dark[i] * Math.pow(0.72, d.t) + (b[i] - dark[i]) * Math.pow(1.3, d.t); }
  var h = top(b), k = h > 0 ? want / h * d.v : 0; for (i = 0; i < len; i++) b[i] *= k; return b;
}
function name(k, kind) { return k && k.name ? k.name : kit(kind, k ? k.id : "")[1] + (k && k.my ? ", changed" : ""); }
return { KITS: KITS, SIZES: SIZES, kit: kit, clean: clean, sounds: sounds, other: other, at: at, make: make, name: name, half: half };
}());
if (typeof module !== "undefined") module.exports = SBK;
