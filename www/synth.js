// SPDX-License-Identifier: AGPL-3.0-or-later
// Score by Ear: makes every sound. Instruments, whole scores with their dynamics and repeats, WAV files
// and MIDI files. No recordings are used. Copyright (C) 2026 Carol and Josh (jhdrummer3).
var SBY = (function () {
"use strict";
var M = typeof SBM !== "undefined" ? SBM : require("./music.js"), TH = typeof SBT !== "undefined" ? SBT : require("./theory.js"), KT = typeof SBK !== "undefined" ? SBK : require("./kits.js"), RATE = 48000, TAU = Math.PI * 2, seed = 1;
function noise() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x3fffffff - 1; }
var hz = function (n) { return 440 * Math.pow(2, (n - 69) / 12); };
// Adds a fading sine wave. A turning pair of numbers makes it, which is much faster than Math.sin.
function sine(out, f, amp, fade, attack, phase) {
  if (f > RATE * 0.45) return;
  var w = TAU * f / RATE, c = Math.cos(w), s = Math.sin(w), x = Math.cos(phase || 0), y = Math.sin(phase || 0), k = fade ? Math.exp(-1 / (fade * RATE)) : 1, e = amp, a = Math.max(1, (attack || 0.002) * RATE), n = out.length;
  for (var i = 0; i < n; i++) { var t = x * c - y * s; y = x * s + y * c; x = t; out[i] += y * (i < a ? e * i / a : e); e *= k; if (e < 1e-5) break; }
}
function lowpass(b, f) { var k = 1 - Math.exp(-TAU * f / RATE), v = 0; for (var i = 0; i < b.length; i++) { v += (b[i] - v) * k; b[i] = v; } return b; }
function highpass(b, f) { var k = 1 - Math.exp(-TAU * f / RATE), v = 0; for (var i = 0; i < b.length; i++) { v += (b[i] - v) * k; b[i] -= v; } return b; }
var MAKE = {
  piano: function (n, len) {
    var b = new Float32Array(len), f = hz(n), long = 2.6 * Math.pow(2, (60 - n) / 24), B = 0.0004;
    for (var p = 1; p <= 9; p++) { var g = [0, 1, 0.55, 0.32, 0.2, 0.13, 0.08, 0.05, 0.035, 0.025][p], pf = f * p * Math.sqrt(1 + B * p * p); sine(b, pf * 0.9997, g * 0.5, long / Math.pow(p, 0.8), 0.003, p); sine(b, pf * 1.0004, g * 0.5, long * 0.7 / Math.pow(p, 0.8), 0.003, p * 2); }
    var h = new Float32Array(Math.min(len, 1400)); for (var i = 0; i < h.length; i++) h[i] = noise() * Math.exp(-i / 220) * 0.12; lowpass(h, 1800); for (i = 0; i < h.length; i++) b[i] += h[i];
    return b;
  },
  epiano: function (n, len) {
    var b = new Float32Array(len), w = TAU * hz(n) / RATE, d = 1.9 * Math.pow(2, (60 - n) / 30);
    for (var i = 0; i < len; i++) { var t = i / RATE, m = Math.sin(w * i) * 1.3 * Math.exp(-t * 2.2) + Math.sin(w * 14 * i) * 0.18 * Math.exp(-t * 14); b[i] = Math.sin(w * i + m) * Math.exp(-t / d) * Math.min(1, i / 90) * (1 + 0.12 * Math.sin(TAU * 4.6 * t)); }
    return b;
  },
  // A plucked string: a burst of noise going round in a short circle, getting softer.
  guitar: function (n, len) {
    var b = new Float32Array(len), per = RATE / hz(n) - 0.5, N = Math.floor(per), fr = per - N, ring = new Float32Array(N + 1), i, v = 0;
    for (i = 0; i <= N; i++) { v += (noise() - v) * 0.55; ring[i] = v; }
    var pick = Math.max(1, Math.floor(N * 0.17)), src = ring.slice(); for (i = 0; i <= N; i++) ring[i] = src[i] - 0.7 * src[(i + N + 1 - pick) % (N + 1)];
    var p = 0, keep = Math.pow(0.001, 1 / (hz(n) * 4.2 * Math.pow(2, (60 - n) / 36))), last = 0;
    for (i = 0; i < len; i++) { var a = ring[p], c = ring[p + 1 > N ? 0 : p + 1], y = a + (c - a) * (1 - fr); var o = (y + last) * 0.5 * keep; last = y; ring[p] = o; p = p + 1 > N ? 0 : p + 1; b[i] = y * 1.5; }
    return highpass(b, 70);
  },
  organ: function (n, len) { var b = new Float32Array(len), f = hz(n); [[0.5, 0.35], [1, 0.8], [1.4983, 0.25], [2, 0.5], [3, 0.22], [4, 0.2], [6, 0.06], [8, 0.08]].forEach(function (p, i) { sine(b, f * p[0], p[1] * 0.45, 0, 0.006, i); }); for (var i = 0; i < len; i++) b[i] *= 1 + 0.1 * Math.sin(TAU * 5.8 * i / RATE); return b; },
  strings: function (n, len) { return saws(n, len, [0.994, 0.998, 1.003, 1.007], 2600, 0.14); },
  pad: function (n, len) { return saws(n, len, [0.996, 1, 1.004], 900, 0.3); },
  bells: function (n, len) { var b = new Float32Array(len), f = hz(n + 12); [[1, 0.6, 1.8], [2.76, 0.3, 0.8], [5.4, 0.16, 0.35], [0.5, 0.25, 2.2]].forEach(function (p, i) { sine(b, f * p[0], p[1], p[2], 0.001, i); }); return b; },
  bass: function (n, len) { var b = new Float32Array(len), f = hz(n); [1, 0.6, 0.3, 0.14, 0.07].forEach(function (g, i) { sine(b, f * (i + 1), g * 0.75, 1.5 / (i + 1), 0.006, 0); }); for (var i = 0; i < Math.min(len, 900); i++) b[i] += noise() * 0.1 * Math.exp(-i / 160); return b; }
};
function saws(n, len, tune, cut, attack) {
  var b = new Float32Array(len), f = hz(n);
  tune.forEach(function (d, k) { var p = (k * 0.37) % 1, st = f * d / RATE; for (var i = 0; i < len; i++) { p += st; if (p >= 1) p -= 1; var v = 2 * p - 1; if (p < st) v -= (function (x) { return x + x - x * x - 1; })(p / st); else if (p > 1 - st) v -= (function (x) { return x * x + x + x + 1; })((p - 1) / st); b[i] += v * 0.3; } });
  lowpass(b, cut); lowpass(b, cut * 1.6); var a = attack * RATE; for (var i = 0; i < Math.min(len, a); i++) b[i] *= i / a; return b;
}
// Instruments that hold their note: one round of the wave is made from its overtones, dull and bright, and read
// again and again, with vibrato. The attack goes from dull to bright, as when a player starts to blow or bow.
var SIZE = 2048;
function round(amp, f) { var t = new Float32Array(SIZE + 1), top = 0, k, i; for (k = 1; k * f < 15000 && k <= 40; k++) { var a = amp(k, k * f); if (a < 0.0008) continue; for (i = 0; i <= SIZE; i++) t[i] += a * Math.sin(TAU * k * i / SIZE + k * k * 0.7); } for (i = 0; i < SIZE; i++) top += t[i] * t[i]; top = Math.sqrt(top / SIZE) || 1; for (i = 0; i <= SIZE; i++) t[i] = t[i] / top * 0.4; return t; }
function held(n, len, o) {
  var f = hz(n), dull = round(function (k, g) { return o.amp(k, g) * Math.exp(-(k - 1) * 0.7); }, f), bright = round(o.amp, f), b = new Float32Array(len), p = 0, a = o.attack * RATE, st = SIZE * f / RATE, breath = 0;
  for (var i = 0; i < len; i++) {
    var t = i / RATE, grow = Math.min(1, i / a), vib = o.vib ? Math.sin(TAU * o.rate * t) * Math.min(1, Math.max(0, (t - 0.25) / 0.5)) : 0, j = p | 0, r = p - j, x = dull[j] + (dull[j + 1] - dull[j]) * r, y = bright[j] + (bright[j + 1] - bright[j]) * r, m = Math.min(1, t / (o.attack * 2.5));
    if (o.air) breath += (noise() - breath) * 0.25; b[i] = (x + (y - x) * m) * grow * (1 + vib * 0.08) + breath * (o.air || 0) * grow * (1 + 3 * Math.exp(-t * 18)); p += st * (1 + vib * o.vib); if (p >= SIZE) p -= SIZE;
  } return b;
}
var peak = function (f, at, w) { var x = (f - at) / w; return Math.exp(-x * x); };
MAKE.flute = function (n, len) { return held(n, len, { attack: 0.05, vib: 0.004, rate: 5, air: 0.03, amp: function (k) { return [0, 1, 0.35, 0.16, 0.05, 0.02][k] || 0; } }); };
MAKE.clarinet = function (n, len) { return held(n, len, { attack: 0.035, vib: 0, rate: 5, air: 0.008, amp: function (k) { return (k % 2 ? 1 : 0.08 + 0.02 * k) / Math.pow(k, 1.15); } }); };
MAKE.oboe = function (n, len) { return held(n, len, { attack: 0.03, vib: 0.004, rate: 5.4, amp: function (k, f) { return (0.25 + peak(f, 1150, 500) * 1.6 + peak(f, 3000, 900) * 0.7) / Math.pow(k, 0.55); } }); };
MAKE.sax = function (n, len) { return held(n, len, { attack: 0.03, vib: 0.006, rate: 5.2, air: 0.03, amp: function (k, f) { return (0.5 + peak(f, 700, 500) + peak(f, 1900, 800) * 0.6) / Math.pow(k, 0.95); } }); };
MAKE.trumpet = function (n, len) { return held(n, len, { attack: 0.025, vib: 0.003, rate: 5.2, amp: function (k, f) { return (0.35 + peak(f, 1300, 900)) * Math.exp(-k * 0.09); } }); };
MAKE.trombone = function (n, len) { return held(n, len, { attack: 0.04, vib: 0.002, rate: 5, amp: function (k, f) { return (0.4 + peak(f, 600, 500)) * Math.exp(-k * 0.13); } }); };
MAKE.horn = function (n, len) { return held(n, len, { attack: 0.055, vib: 0, rate: 5, amp: function (k, f) { return (0.5 + peak(f, 420, 300)) * Math.exp(-k * 0.38); } }); };
MAKE.voice = function (n, len) { return held(n, len, { attack: 0.09, vib: 0.009, rate: 5.3, air: 0.02, amp: function (k, f) { return (0.12 + peak(f, 720, 190) + peak(f, 1120, 220) * 0.7 + peak(f, 2700, 500) * 0.25) / Math.pow(k, 0.5); } }); };
MAKE.violin = function (n, len) { return held(n, len, { attack: 0.07, vib: 0.006, rate: 5.8, air: 0.006, amp: function (k, f) { return (0.6 + peak(f, 480, 160) * 0.5 + peak(f, 2600, 1100) * 0.7) / Math.pow(k, 1.05); } }); };
MAKE.harpsi = function (n, len) { var b = new Float32Array(len), f = hz(n), long = 1.6 * Math.pow(2, (60 - n) / 30); for (var p = 1; p <= 18; p++) sine(b, f * p * (1 + 0.00005 * p * p), 0.22 / Math.pow(p, 0.35) * (p % 5 ? 1 : 0.4), long / Math.pow(p, 0.4), 0.0008, p); return b; };
MAKE.marimba = function (n, len) { var b = new Float32Array(len), f = hz(n), d = 0.55 * Math.pow(2, (60 - n) / 20); sine(b, f, 0.9, d, 0.001); sine(b, f * 3.93, 0.25, d * 0.25, 0.0006); sine(b, f * 9.6, 0.08, d * 0.08, 0.0004); return b; };
MAKE.harp = function (n, len) { var b = new Float32Array(len), f = hz(n), d = 2.2 * Math.pow(2, (60 - n) / 26); [1, 0.5, 0.28, 0.12, 0.07, 0.03].forEach(function (g, i) { sine(b, f * (i + 1), g * 0.7, d / Math.pow(i + 1, 1.1), 0.002, i); }); return b; };
// Drums: the note is the MIDI number of the drum.
MAKE.drums = function (n, len) {
  var b = new Float32Array(len), i, v = 0, hiss = function (amp, fade, lo, hi, late) { var m = Math.min(len, Math.round(fade * RATE * 7)), h = new Float32Array(m); for (i = 0; i < m; i++) h[i] = noise(); if (hi) lowpass(h, hi); if (lo) highpass(highpass(h, lo), lo); var at = Math.round((late || 0) * RATE), k = Math.exp(-1 / (fade * RATE)), e = amp; for (i = 0; i < m && i + at < len; i++) { b[i + at] += h[i] * e; e *= k; } };
  var thump = function (f0, f1, fall, fade, amp) { var ph = 0, m = Math.min(len, Math.round(fade * RATE * 7)); for (i = 0; i < m; i++) { var t = i / RATE; ph += TAU * (f1 + (f0 - f1) * Math.exp(-t / fall)) / RATE; b[i] += Math.sin(ph) * amp * Math.exp(-t / fade) * Math.min(1, i / 40); } }; void v;
  if (n === 126) { hiss(0.32, 0.16, 1800, 7000); hiss(0.16, 0.1, 2600, 9000, 0.06); } else if (n >= 60 && n <= 75) latin(n, b, hiss, thump); else if (n >= 84) corps(n, b, len, hiss, thump); else if (n === 36) { thump(150, 52, 0.035, 0.16, 1.1); hiss(0.25, 0.004, 0, 4000); } else if (n === 38) { thump(260, 185, 0.02, 0.07, 0.55); hiss(0.75, 0.075, 900, 9000); } else if (n === 37) { sine(b, 1720, 0.5, 0.018, 0.0003); sine(b, 850, 0.4, 0.012, 0.0003); hiss(0.3, 0.004, 1200, 0); }
  else if (n === 43 || n === 47 || n === 50) { var f = n === 43 ? 82 : n === 47 ? 124 : 172; thump(f * 1.7, f, 0.05, 0.24, 0.9); hiss(0.14, 0.012, 200, 3500); } else if (n === 39) { hiss(0.7, 0.007, 900, 5000); hiss(0.6, 0.007, 900, 5000, 0.011); hiss(0.9, 0.06, 900, 5000, 0.022); }
  else { var c = { 42: [0.032, 0.5, 6500], 44: [0.045, 0.32, 5200], 46: [0.3, 0.45, 6000], 49: [0.75, 0.6, 3200], 51: [0.55, 0.22, 4500] }[n] || [0.05, 0.4, 5000]; hiss(c[1], c[0], c[2], 0); [3127, 4211, 5449, 6793].forEach(function (g, q) { sine(b, g * (n === 51 ? 0.82 : 1), (n === 51 ? 0.1 : 0.05), c[0] * (n === 51 ? 1.1 : 0.7), 0.0004, q); }); if (n === 51) sine(b, 2280, 0.16, 0.06, 0.0004); }
  return b;
};
function latin(n, b, hiss, thump) {
  var f = { 60: 420, 61: 300, 62: 235, 63: 210, 64: 155, 65: 330, 66: 240 }[n]; if (f) { var mute = n === 62, metal = n >= 65; thump(f * 1.25, f, 0.012, mute ? 0.03 : n < 62 ? 0.07 : 0.13, 0.9); sine(b, f * 1.6, 0.2, 0.05, 0.0005); if (metal) { sine(b, f * 2.9, 0.22, 0.09, 0.0004); sine(b, f * 4.3, 0.12, 0.05, 0.0004); } hiss(mute ? 0.5 : 0.25, 0.006, 900, 6000); }
  else if (n === 75) { sine(b, 2480, 0.8, 0.028, 0.0003); sine(b, 5100, 0.15, 0.01, 0.0003); } else if (n === 73) for (var i = 0; i < 11; i++) hiss(0.3 + i * 0.02, 0.005, 2200, 9000, i * 0.017); else if (n === 69) { hiss(0.5, 0.018, 5000, 0); hiss(0.35, 0.03, 6000, 0, 0.025); } else { hiss(0.2, 0.02, 4000, 0); hiss(0.55, 0.018, 4000, 0, 0.03); }
}
// The drums of a marching band, and concert percussion. Numbers: see KITS in music.js.
function corps(n, b, len, hiss, thump) {
  var ring = function (l) { l.forEach(function (p, i) { sine(b, p[0], p[1], p[2], 0.0004, i); }); }, tenor = function (k, g) { var f = [415, 310, 246, 196, 155][k]; thump(f * 1.3, f, 0.018, 0.13, 0.85 * g); ring([[f * 1.59, 0.22 * g, 0.07], [f * 2.14, 0.13 * g, 0.045], [f * 2.65, 0.08 * g, 0.03]]); hiss(0.3 * g, 0.006, 1200, 8000); }, bass = function (k, g) { var f = [112, 93, 78, 66, 56][k]; thump(f * 1.5, f, 0.03, 0.2, 1.05 * g); ring([[f * 1.59, 0.16 * g, 0.09]]); hiss(0.22 * g, 0.006, 0, 2600); }, snare = function (g) { thump(430, 345, 0.012, 0.03, 0.5 * g); hiss(0.85 * g, 0.042, 1500, 11000); }, crack = function (g) { ring([[640, 0.4 * g, 0.045], [1480, 0.35 * g, 0.03], [2350, 0.2 * g, 0.018]]); hiss(0.5 * g, 0.006, 1200, 0); }, plate = function (g, fade, cut) { hiss(0.62 * g, fade, cut, 0); [2870, 3740, 4910, 6230].forEach(function (f, q) { sine(b, f, 0.05 * g, fade * 0.7, 0.0004, q); }); };
  if (n === 84) snare(1); else if (n === 85) { snare(1); crack(1); } else if (n === 86) { ring([[2150, 0.55, 0.016], [1290, 0.35, 0.013]]); hiss(0.3, 0.004, 1500, 0); } else if (n === 87) { ring([[1180, 0.6, 0.026], [590, 0.4, 0.02]]); hiss(0.25, 0.004, 900, 0); } else if (n === 88) { ring([[2680, 0.6, 0.014], [3950, 0.3, 0.009]]); hiss(0.25, 0.003, 1800, 0); } else if (n === 89) { crack(0.9); hiss(0.4, 0.03, 1500, 11000); }
  else if (n <= 94) tenor(n - 90, 1); else if (n === 95) { ring([[1720, 0.6, 0.02], [2480, 0.3, 0.013]]); hiss(0.25, 0.004, 1200, 0); } else if (n <= 100) bass(n - 96, 1); else if (n === 101) [0, 1, 2, 3, 4].forEach(function (k) { bass(k, 0.42); }); else if (n === 102) { ring([[920, 0.65, 0.022], [1510, 0.3, 0.015]]); hiss(0.25, 0.004, 700, 0); }
  else if (n === 103) plate(1, 0.8, 2600); else if (n === 104) { plate(1.1, 0.045, 2600); hiss(0.3, 0.02, 800, 5000, 0.02); } else if (n === 105) plate(0.42, 0.28, 3600); else if (n === 106) { plate(0.6, 0.16, 2600); for (var i = 1; i < 9; i++) hiss(0.38 * Math.pow(0.82, i), 0.02, 3200, 0, i * 0.036); } else if (n === 107) plate(0.95, 0.075, 4200);
  else if (n === 108 || n === 125) { thump(240, 188, 0.02, 0.085, 0.5); hiss(0.62, 0.095, 900, 8500); if (n === 125) crack(0.9); } else if (n === 109) { thump(78, 44, 0.05, 0.42, 1.15); hiss(0.12, 0.02, 0, 900); } else if (n === 110) { ring([[92, 0.5, 1.5], [139, 0.3, 1.2], [187, 0.3, 1.3], [263, 0.2, 0.9], [391, 0.14, 0.7], [612, 0.1, 0.5]]); hiss(0.2, 0.7, 300, 2800, 0.04); } else if (n === 111) plate(0.6, 1, 3000);
  else if (n === 112) { ring([[1060, 0.8, 0.03], [1690, 0.35, 0.018]]); hiss(0.2, 0.004, 700, 0); } else if (n === 113) { hiss(0.6, 0.03, 5200, 0); hiss(0.45, 0.075, 6500, 0, 0.012); ring([[7100, 0.1, 0.09], [8350, 0.08, 0.08]]); } else if (n === 114) ring([[4120, 0.4, 1], [5930, 0.26, 0.8], [8270, 0.16, 0.6], [2790, 0.08, 0.6]]); else if (n === 115) { ring([[562, 0.5, 0.11], [845, 0.5, 0.1], [1690, 0.2, 0.05], [2530, 0.12, 0.03]]); hiss(0.15, 0.004, 1200, 0); }
  else if (n === 116) { hiss(0.3, 0.025, 5200, 0); hiss(0.55, 0.035, 5200, 0, 0.035); } else if (n <= 121) { tenor(n - 117, 0.9); crack(0.8); } else if (n === 122) [0, 0.028, 0.061, 0.1].forEach(function (at, i) { hiss(0.4 / (1 + i * 0.4), 0.03, 6200, 0, at); ring([[5230 + i * 610, 0.12, 0.12]]); }); else if (n === 123) { hiss(1.1, 0.006, 900, 7000); hiss(0.9, 0.022, 900, 7000, 0.009); } else { thump(330, 252, 0.018, 0.09, 0.8); hiss(0.25, 0.01, 900, 7000); }
}
MAKE.mello = function (n, len) { return held(n, len, { attack: 0.035, vib: 0.002, rate: 5, amp: function (k, f) { return (0.45 + peak(f, 700, 450)) * Math.exp(-k * 0.2); } }); };
MAKE.flugel = function (n, len) { return held(n, len, { attack: 0.035, vib: 0.003, rate: 5, amp: function (k, f) { return (0.4 + peak(f, 800, 600)) * Math.exp(-k * 0.24); } }); };
MAKE.euph = function (n, len) { return held(n, len, { attack: 0.045, vib: 0.003, rate: 5, amp: function (k, f) { return (0.5 + peak(f, 480, 350)) * Math.exp(-k * 0.24); } }); };
MAKE.glock = function (n, len) { var b = new Float32Array(len), f = hz(n); [[1, 0.75, 1.3], [2.76, 0.28, 0.5], [5.4, 0.12, 0.2]].forEach(function (p, i) { sine(b, f * p[0], p[1], p[2], 0.0006, i); }); return b; };
MAKE.xylo = function (n, len) { var b = new Float32Array(len), f = hz(n), d = 0.2 * Math.pow(2, (72 - n) / 24); [[1, 0.85, d], [3, 0.4, d * 0.4], [6.1, 0.16, d * 0.15]].forEach(function (p, i) { sine(b, f * p[0], p[1], p[2], 0.0004, i); }); return b; };
MAKE.vibes = function (n, len) { var b = new Float32Array(len), f = hz(n); [[1, 0.85, 2.4], [4, 0.2, 0.7], [10, 0.05, 0.12]].forEach(function (p, i) { sine(b, f * p[0], p[1], p[2], 0.0015, i); }); for (var i = 0; i < len; i++) b[i] *= 1 - 0.18 * (1 - Math.cos(TAU * 5 * i / RATE)); return b; };
MAKE.chimes = function (n, len) { var b = new Float32Array(len), f = hz(n); [[0.5, 0.18, 1.6], [1, 0.55, 2.2], [1.5, 0.3, 1.4], [2.05, 0.32, 1.1], [2.7, 0.2, 0.7], [3.42, 0.14, 0.4]].forEach(function (p, i) { sine(b, f * p[0], p[1], p[2], 0.0008, i); }); return b; };
MAKE.timpani = function (n, len) { var b = new Float32Array(len), f = hz(n), h = new Float32Array(Math.min(len, 2400)), i; [[1, 0.85, 1], [1.5, 0.45, 0.7], [1.98, 0.3, 0.5], [2.44, 0.18, 0.35], [0.85, 0.25, 0.09]].forEach(function (p, k) { sine(b, f * p[0], p[1], p[2], 0.002, k); }); for (i = 0; i < h.length; i++) h[i] = noise() * Math.exp(-i / 400) * 0.7; lowpass(h, 700); for (i = 0; i < h.length; i++) b[i] += h[i]; return b; };
MAKE.pizz = function (n, len) { var b = new Float32Array(len), f = hz(n), d = 0.75 * Math.pow(2, (40 - n) / 30); [1, 0.75, 0.4, 0.2, 0.1, 0.06].forEach(function (g, i) { sine(b, f * (i + 1), g * 0.65, d / Math.pow(i + 1, 0.9), 0.005, i); }); var h = new Float32Array(Math.min(len, 1500)), i; for (i = 0; i < h.length; i++) h[i] = noise() * Math.exp(-i / 260) * 0.5; lowpass(h, 1100); for (i = 0; i < h.length; i++) b[i] += h[i]; return b; };
MAKE.jguitar = function (n, len) { return lowpass(lowpass(MAKE.guitar(n, len), 1900), 2600); };
MAKE.banjo = function (n, len) { var b = MAKE.guitar(n, len); for (var i = 0; i < len; i++) b[i] *= Math.exp(-i / RATE * 5); return highpass(b, 350); };
MAKE.reed = function (n, len) { return held(n, len, { attack: 0.03, vib: 0.003, rate: 5.6, amp: function (k, f) { return (0.5 + peak(f, 1700, 1000)) / Math.pow(k, 0.75); } }); };
MAKE.eguitar = function (n, len) { var b = MAKE.guitar(n, len); for (var i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * 2.2) * 0.6; return lowpass(b, 3200); };
// How loud each instrument is, so that they match: sounds that fade are a little louder than sounds that stay.
var LEVEL = { piano: 0.13, epiano: 0.12, guitar: 0.28, organ: 0.1, strings: 0.15, bells: 0.12, bass: 0.17, flute: 0.13, clarinet: 0.115, oboe: 0.095, sax: 0.1, trumpet: 0.095, trombone: 0.12, horn: 0.135, voice: 0.12, violin: 0.1, harpsi: 0.19, marimba: 0.19, harp: 0.14, eguitar: 0.2, drums: 0.3, mello: 0.12, flugel: 0.115, euph: 0.13, glock: 0.13, xylo: 0.2, pizz: 0.2, jguitar: 0.34, banjo: 0.34, reed: 0.085, vibes: 0.15, chimes: 0.13, timpani: 0.14 };
var CLICK = {
  tick: function () { var b = new Float32Array(RATE * 0.06); sine(b, 1050, 0.5, 0.012, 0.0004); return b; },
  tock: function () { var b = new Float32Array(RATE * 0.06); sine(b, 1580, 0.6, 0.014, 0.0004); return b; }
};
// Sounds that were made are kept, so the next time is quick. The oldest go when there are many.
var made = new Map(), kept = 0;
// kit: { k: the kit of the staff, d: its kind }, only for drums
function tone(inst, n, secs, kit) {
  var drum = kit && kit.k && inst === "drums" ? KT.at(kit.k, kit.d, n) : null, len = Math.ceil(secs * 2) / 2, key = inst + "|" + n + (drum ? JSON.stringify(drum) : ""), have = made.get(key);
  if (have && have.secs >= len) { made.delete(key); made.set(key, have); return have.b; }
  if (have) { kept -= have.b.length; made.delete(key); }
  seed = 1000 + (n | 0) * 77; var b = drum ? KT.make(drum, Math.ceil(len * RATE), function (m, l) { seed = 1000 + m * 77; return MAKE.drums(m, l); }) : CLICK[n] ? CLICK[n]() : MAKE[inst](n, Math.ceil(len * RATE)); have = { b: b, secs: CLICK[n] ? 99 : len }; made.set(key, have); kept += b.length;
  while (kept > 24e6 && made.size > 1) { var k = made.keys().next().value; kept -= made.get(k).b.length; made.delete(k); }
  return b;
}
// Lays one note into the mix.
function lay(l, r, b, at, hold, tail, gain, pan) {
  var n = l.length, a = Math.min(b.length, hold + tail), gl = gain * Math.min(1, 1 - pan), gr = gain * Math.min(1, 1 + pan), p = at, i = 0, step = 1 / tail;
  a = Math.min(a, n - at);
  for (; i < a; i++) { var x = b[i]; if (i > hold) x *= 1 - (i - hold) * step; l[p] += x * gl; r[p] += x * gr; p++; }
}
// How far a note is from its place, in half steps, at a moment of its life: a scoop, a fall and so on.
function curve(kind, t, long, far) {
  var a = Math.min(0.13, long * 0.45), z = Math.min(0.45, long * 0.55), u = (t - (long - z)) / z, f; if (kind === "scoop") { f = Math.min(1, t / a); return -2.6 * (1 - f) * (1 - f); } if (kind === "plop") { f = Math.min(1, t / a); return 6 * (1 - f) * (1 - f); }
  if (kind === "bend") { f = t / Math.min(0.5, long * 0.8); return f < 1 ? -1.1 * Math.sin(Math.PI * f) * Math.sin(Math.PI * f) : 0; } if (kind === "shake") { f = Math.max(0, t - 0.08); return 1.5 * (1 - Math.cos(TAU * 6.5 * f)); }
  if (kind === "gliss") { u = (t - long * 0.45) / (long * 0.55); return u <= 0 ? 0 : (far || 0) * Math.min(1, u); } return u <= 0 ? 0 : (kind === "fall" ? -8 : 7) * u * u * (u > 1.4 ? 1.96 / (u * u) : 1);
}
// The sound read faster and slower along such a line. b must be long enough: a fall reads less, a doit more.
function bent(b, n, kind, long, far) { var o = new Float32Array(n), p = 0, k = 1, end = kind === "fall" || kind === "doit"; for (var i = 0; i < n; i++) { if (i % 64 === 0) k = Math.pow(2, curve(kind, i / RATE, long, far) / 12); var j = p | 0; if (j + 1 >= b.length) break; o[i] = (b[j] + (b[j + 1] - b[j]) * (p - j)) * (end && i > long * RATE * 0.5 ? Math.max(0.15, 1 - (i / RATE / long - 0.5) * 1.3) : 1); p += k; } return o; }
// Stops the mix from ever going over the top, gently.
function soften(l, r) { [l, r].forEach(function (b) { for (var i = 0; i < b.length; i++) { var x = b[i]; if (x > 0.7) b[i] = 0.7 + 0.3 * Math.tanh((x - 0.7) / 0.3) * 0.98; else if (x < -0.7) b[i] = -0.7 - 0.3 * Math.tanh((-x - 0.7) / 0.3) * 0.98; } }); }
var TAIL = { guitar: 0.16, eguitar: 0.12, bells: 0.6, strings: 0.22, organ: 0.05, bass: 0.07, harp: 0.5, marimba: 0.3, voice: 0.14, violin: 0.12, horn: 0.1, drums: 0.5, mello: 0.08, pizz: 0.08, jguitar: 0.12, banjo: 0.1, glock: 0.5, xylo: 0.2, vibes: 0.3, chimes: 0.9, timpani: 0.6 };

// ---- How a score is played
// Loudness at every moment, from the dynamics and hairpins of a staff (and of the other hand, for a piano).
function loudness(S, st) {
  var s0 = st, s1 = st, marks = [], hair = []; if (S.staves[st].brace && S.staves[st + 1]) s1++; else if (st && S.staves[st - 1].brace) s0--;
  for (var k = s0; k <= s1; k++) for (var v = 0; v < 2; v++) { var open = null, I = M.info(S, k); S.staves[k].bars.forEach(function (b, bar) { var t = I[bar].t; b[v].forEach(function (x) { var e = t + M.dur(x) * I[bar].r; if (x.dy && x.dy !== "sfz") marks.push([t, x.dy === "fp" ? 50 : value(x.dy)]); if (x.he && open) { open[1] = e; hair.push(open); open = null; } if (x.hs) open = [t, e, x.hs]; t = e; }); }); }
  marks.sort(function (a, b) { return a[0] - b[0]; }); hair.sort(function (a, b) { return a[0] - b[0]; });
  var line = [[-1, 77]], now = 77, mi = 0; var upTo = function (t) { while (mi < marks.length && marks[mi][0] <= t) { now = marks[mi][1]; line.push([marks[mi][0], now]); mi++; } };
  hair.forEach(function (h) { upTo(h[0]); var next = marks.filter(function (m) { return m[0] > h[0] && m[0] <= h[1] + 96; })[0], to = next && (h[2] === "<") === (next[1] > now) ? next[1] : M.clamp(now + (h[2] === "<" ? 22 : -22), 20, 125); line.push([h[0], now]); line.push([h[1], to]); now = to; while (mi < marks.length && marks[mi][0] < h[1]) mi++; }); upTo(Infinity);
  return function (t) { var i = 0; while (i < line.length - 1 && line[i + 1][0] <= t) i++; var a = line[i], b = line[i + 1], ramp = b && hair.some(function (h) { return h[0] === a[0] && h[1] === b[0]; }); return ramp ? a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]) : a[1]; };
}
var value = function (d) { return M.DYN.filter(function (x) { return x[0] === d; })[0][2]; };
// Everything that is played, in the order it is played. o: { bar, tick } where to start, { bars } how many bars, { click }, { count }, { only: staff }
function perform(S, o) {
  o = o || {}; var I = M.info(S), ord = M.order(S), begin = o.bar ? Math.max(0, ord.indexOf(o.bar)) : 0, ev = [], map = [], tempos = [], meters = [], holds = [], T = 0, skip = o.tick || 0, solo = S.staves.some(function (s) { return s.solo; });
  if (o.bar && ord.indexOf(o.bar) < 0) { ord = []; for (var q = o.bar; q < S.bars.length; q++) ord.push(q); } ord = ord.slice(begin); if (o.bars) ord = ord.slice(0, o.bars);
  var beat = M.beatOf(I[ord[0]].m), speed = M.tempoMap(S), own = S.staves.map(function (_s, st) { return M.info(S, st); }), pace = function (t, q) { if (tempos[tempos.length - 1][1] !== q) { if (tempos[tempos.length - 1][0] === t) tempos.pop(); tempos.push([t, q]); } };
  tempos.push([0, speed[ord[0]][0]]); if (o.count) { var n = Math.round(I[ord[0]].len < M.barLen(I[ord[0]].m) ? M.barLen(I[ord[0]].m) / beat : I[ord[0]].len / beat); for (var c = 0; c < n; c++) ev.push({ t: c * beat, d: 10, n: c ? "tick" : "tock", v: 90, st: -1 }); T = n * beat; }
  var loud = S.staves.map(function (s, st) { return loudness(S, st); }), heard = S.staves.map(function (s, st) { return o.only !== undefined ? o.only === st || (o.pair && o.only + 1 === st) : solo ? s.solo : !s.mute; }), ties = {}, slurs = {}, start = T;
  // A slash in the staff of an instrument with notes means: play the chord that stands above the music.
  var syms = null, chordAt = function (t) { if (!syms) { syms = []; S.staves.forEach(function (s, k) { s.bars.forEach(function (b, i) { b.forEach(function (l) { var y = own[k][i].t; l.forEach(function (x) { if (x.ch) syms.push([y, TH.parse(x.ch)]); y += M.dur(x) * own[k][i].r; }); }); }); }); syms.sort(function (p, q) { return p[0] - q[0]; }); } var c = null; syms.forEach(function (y) { if (y[0] <= t + 0.5) c = y[1]; }); return c; }, turnBack = function (i) { return ord[i + 1] !== ord[i] + 1; };
  ord.forEach(function (bar, turn) {
    var J = I[bar], from = turn ? 0 : Math.min(skip, J.len), at = T - from; var q0 = speed[bar][0], q1 = speed[bar][1]; if (q0 === q1) { if (turn ? S.bars[bar].tp || S.bars[bar].mm || speed[bar - 1] && speed[bar - 1][0] !== speed[bar - 1][1] : true) pace(T, q0); } else for (var u = 0; u < J.len - 0.01; u += 24) if (u + 24 > from) pace(at + Math.max(u, from), q0 + (q1 - q0) * Math.min(1, (u + 12) / J.len)); if (!meters.length || meters[meters.length - 1][1] !== J.m) meters.push([T, J.m]); map.push([T, bar, from]);
    if (o.click) for (var b = 0; b < J.len; b += M.beatOf(J.m)) if (b >= from) ev.push({ t: at + b, d: 10, n: b ? "tick" : "tock", v: !b || strong(J.m, b) ? 88 : Array.isArray(J.m[2]) ? 52 : 80, st: -1 });
    S.staves.forEach(function (s, st) { for (var v = 0; v < 2; v++) { var t = 0, id = st + "." + v, inst = M.INST[s.inst], R = own[st][bar].r; s.bars[bar][v].forEach(function (x, xi) {
      var d = M.dur(x) * R, a = t; t += d; if (x.ss) slurs[id] = true; var legato = slurs[id] && !x.se; if (x.se) slurs[id] = false; if (a < from - 0.01) return; if (x.ar && x.ar.indexOf("fermata") >= 0) { var h = at + t; if (!holds.some(function (y) { return Math.abs(y[0] - h) < 1; })) holds.push([h, Math.max(48, d * 0.7)]); }
      if (!x.n.length || !heard[st]) return; if (x.n[0].h === "s" && !inst.drum) { var sy = chordAt(J.t + a); if (sy) { x = Object.assign({}, x, { n: TH.spread(sy, 27) }); } }
      var ar = x.ar || [], has = function (m) { return ar.indexOf(m) >= 0; }, vel = loud[st](J.t + a) + (has("accent") ? inst.drum ? 24 : 14 : 0) + (has("marcato") ? inst.drum ? 30 : 20 : 0) + (x.dy === "sfz" ? 26 : x.dy === "fp" ? 42 : 0), bend = inst.drum ? null : ["scoop", "plop", "bend", "shake", "fall", "doit", "gliss"].filter(has).pop() || null, far = 0; if (has("ghost")) vel *= 0.55; if (bend === "gliss") { var nx = s.bars[bar][v][xi + 1] || !turnBack(turn) && s.bars[bar + 1] && s.bars[bar + 1][v][0]; if (nx && nx.n.length) far = M.midi(nx.n[0]) - M.midi(x.n[0]); else bend = null; } var w0 = swing(S, a), w1 = swing(S, t), gate = has("staccato") ? 0.45 : has("marcato") ? 0.7 : has("breath") ? 0.65 : legato || has("tenuto") ? 1.01 : 0.94;
      // Grace notes: quick ones just before the note, or long ones that take half of it.
      // On drums they are soft, very quick, and just before the beat: a flam, a drag.
      if (x.g && inst.drum && x.g.k === "a") { var few = x.g.n.length, step = Math.min(6, w1 - w0), first = Math.max(start, at + w0 - few * step); x.g.n.forEach(function (n, i) { ev.push({ t: first + (at + w0 - first) * i / few, d: 24, n: M.drum(n, inst.drum)[1], v: M.clamp(Math.round(loud[st](J.t + a)) - 26, 12, 127), st: st, s: inst.sound }); }); if (first >= at + w0 - 0.01) w0 += Math.min(few * 5, (w1 - w0) / 2); }
      else if (x.g) { var many = x.g.n.length, all = w1 - w0, part = x.g.k === "p" ? all * (x.d ? 2 / 3 : 0.5) : Math.min(all * 0.5, 9 * many); x.g.n.forEach(function (n, i) { ev.push({ t: at + w0 + part * i / many, d: part / many, n: inst.drum ? M.drum(n, inst.drum)[1] : M.midi(n), v: M.clamp(Math.round(vel) - 6, 12, 127), st: st, s: inst.sound }); }); w0 += part; }
      x.n.forEach(function (n) {
        var m = inst.drum ? M.drum(n, inst.drum)[1] : M.midi(n), key = id + "." + m, on = at + w0, len = w1 - w0, old = ties[key]; if (old && Math.abs(old.end - (at + a)) < 1) { old.e.d = on + len * (n.l ? 1 : gate) - old.e.t; if (bend && /^(fall|doit|gliss)$/.test(bend)) { old.e.b = bend; old.e.far = far; } if (n.l) old.end = at + t; else delete ties[key]; return; }
        var put = function (t0, d0, pitch) { var e = { t: t0, d: d0, n: pitch, v: M.clamp(Math.round(vel), 12, 127), st: st, s: inst.sound }; if (s.kit && inst.drum) e.kit = { k: s.kit, d: inst.drum }; if (bend) { e.b = bend; if (far) e.far = far; } ev.push(e); return e; }, up = M.at(M.pos(n) + 1, 0), dn = M.at(M.pos(n) - 1, 0); up.a = M.keyAlter(J.k[0], up.s); dn.a = M.keyAlter(J.k[0], dn.s);
        if (x.tr === 4) { var c4 = Math.max(3, Math.round(len / 5)); for (var g4 = 0; g4 < c4; g4++) { var e4 = put(on + g4 * len / c4, 24, m); if (g4) e4.v = M.clamp(Math.round(vel * 0.62), 12, 127); } } else if (x.tr && !n.l) { var e0 = Math.min(96, x.b) / Math.pow(2, x.tr) * M.fac(x) * R, c0 = Math.max(1, Math.round(len / e0)); for (var g0 = 0; g0 < c0; g0++) put(on + g0 * len / c0, len / c0 * 0.95, m); } else if (inst.drum) put(on, inst.drum === "c" ? Math.min(len, 60) : /^(103|110|111|114)$/.test(m) ? Math.max(len, 192) : Math.max(len, 24), m); else if (has("trill") && len >= 48) { var k = Math.floor(len / 14), one = len / k; for (var i = 0; i < k; i++) put(on + i * one, one, i % 2 ? M.midi(up) : m); } else if (has("mordent") && len >= 48) { put(on, 10, m); put(on + 10, 10, M.midi(dn)); put(on + 20, (len - 20) * gate, m); } else if (has("turn") && len >= 48) { var u = Math.min(16, len / 5); put(on, u, M.midi(up)); put(on + u, u, m); put(on + 2 * u, u, M.midi(dn)); put(on + 3 * u, (len - 3 * u) * gate, m); }
        else { var e = put(on, len * (n.l ? 1 : gate), m); if (n.l) ties[key] = { e: e, end: at + t }; }
      });
    }); } }); T += J.len - from;
  });
  return { ev: ev.sort(function (a, b) { return a.t - b.t; }), map: map, tempos: tempos, meters: meters, holds: holds.sort(function (a, b) { return a[0] - b[0]; }), end: T, start: start };
}
function swing(S, t) { if (!S.swing) return t; var u = S.swing === 16 ? 24 : 48, r = ((t % (2 * u)) + 2 * u) % (2 * u); return Math.abs(r - u) < 0.5 ? t + u / 3 : t; }
// Does a group of beats start here, in a bar such as 3 plus 2 plus 2?
function strong(m, t) { if (!Array.isArray(m[2])) return false; var e = 0; return M.groups(m).some(function (g) { var y = Math.abs(e - t) < 0.01; e += g; return y; }); }
// Ticks into seconds, with every tempo and fermata on the way.
function clock(P) { return function (t) { var s = 0; for (var i = 0; i < P.tempos.length; i++) { var a = P.tempos[i], b = P.tempos[i + 1], e = b ? Math.min(t, b[0]) : t; if (e > a[0]) s += (e - a[0]) * 60 / 96 / a[1]; for (var h = 0; h < P.holds.length; h++) { var y = P.holds[h][0]; if (y > a[0] && (!b || y <= b[0]) && y <= t + 0.5) s += P.holds[h][1] * 60 / 96 / a[1]; } if (!b || t <= b[0]) break; } return s; }; }
function ready(S, o) { var P = perform(S, o), c = clock(P); return { ev: P.ev.map(function (e) { var a = c(e.t); return { t: a, d: Math.max(0.04, c(e.t + e.d - 1) - a), n: e.n, v: e.v, st: e.st, s: e.s, b: e.b, far: e.far, kit: e.kit }; }), secs: c(P.end), start: c(P.start), map: P.map.map(function (m) { return [c(m[0]), m[1]]; }), ticks: P, vol: S.staves.map(function (s) { return s.vol; }) }; }
// Where the music is after so many seconds: { bar, tick }
function whereIs(R, sec) { if (R.song) return { bar: 0, tick: 0 }; var c = clock(R.ticks), lo = R.ticks.start, hi = R.ticks.end; for (var i = 0; i < 24; i++) { var mid = (lo + hi) / 2; if (c(mid) <= sec) lo = mid; else hi = mid; } var m = R.ticks.map, k = 0; while (k < m.length - 1 && m[k + 1][0] <= lo + 0.2) k++; return { bar: m[k][1], tick: Math.max(0, lo + 0.2 - m[k][0] + m[k][2]) }; }
// A little room around the sound: four echoes that never meet at the same time.
function room(l, r) { [[l, [1423, 1777, 2137, 2411]], [r, [1481, 1693, 2207, 2333]]].forEach(function (c) { var b = c[0], n = b.length, wet = new Float32Array(n); c[1].forEach(function (d) { var ring = new Float32Array(d), p = 0, low = 0; for (var i = 0; i < n; i++) { var y = ring[p]; low += (y - low) * 0.45; ring[p] = b[i] + low * 0.74; if (++p === d) p = 0; wet[i] += y; } }); for (var i = 0; i < n; i++) b[i] = b[i] * 0.9 + wet[i] * 0.055; }); }
// Makes the sound between two moments (in seconds). A long score is made piece by piece while it plays; what rings over goes on in the next one.
function render(R, from, to) {
  if (R.song) return (typeof SBW !== "undefined" ? SBW : require("./listen.js")).render(R, from, to);
  from = from || 0; to = to === undefined ? R.secs + 2.5 : to; var pre = Math.min(from, 1.2), a0 = Math.round((from - pre) * RATE), cut = Math.round(from * RATE) - a0, n = Math.round(to * RATE) - a0, l = new Float32Array(n), r = new Float32Array(n), many = R.vol.length;
  R.ev.forEach(function (e) {
    var tail = Math.round((e.kit ? 1.2 : TAIL[e.s] || 0.12) * RATE), at = Math.round(e.t * RATE) - a0, hold = Math.round(e.d * RATE); if (at >= n || at + hold + tail <= 0) return; var b, g, pan;
    if (e.st < 0) { b = tone("click", e.n, 0); hold = b.length; tail = 1; g = 0.5; pan = 0; } else { b = tone(e.s, e.n, (e.d + tail / RATE) * (e.b ? 1.7 : 1), e.kit); if (e.b) b = bent(b, hold + tail, e.b, e.d, e.far); g = Math.pow(e.v / 90, 1.6) * LEVEL[e.s] * R.vol[e.st] / 80; pan = many > 2 ? (e.st / (many - 1) - 0.5) * 0.7 : M.clamp((e.n - 62) / 70, -0.35, 0.35); }
    if (at < 0) { if (-at >= b.length) return; b = b.subarray(-at); hold += at; at = 0; if (hold < 0) { b = b.subarray(0, Math.max(0, tail + hold)); g *= Math.max(0, 1 + hold / tail); tail = Math.max(1, tail + hold); hold = 0; } } lay(l, r, b, at, hold, tail, g, pan);
  });
  room(l, r); var all = 1.1 / Math.sqrt(Math.max(1, many / 4)); for (var z = 0; z < n; z++) { l[z] *= all; r[z] *= all; } soften(l, r); return { l: l.subarray(cut), r: r.subarray(cut) };
}
// A few notes, one after another or together: [[when, [notes], how long, loudness], ...] in seconds.
function notes(list, inst, kit) {
  var end = 0; list.forEach(function (x) { end = Math.max(end, x[0] + x[2]); });
  var n = Math.ceil((end + 0.4) * RATE), l = new Float32Array(n), r = new Float32Array(n), tail = Math.round(0.3 * RATE);
  list.forEach(function (x) { x[1].forEach(function (m, i) { var one = tone(inst, m, (x[2] + 0.3) * (x[4] ? 1.7 : 1), x[5] ? x[5][i] : kit); if (x[4]) one = bent(one, Math.round((x[2] + 0.3) * RATE), x[4], x[2], 0); lay(l, r, one, Math.round(x[0] * RATE), Math.round(x[2] * RATE), tail, (x[3] || 0.9) * LEVEL[inst], M.clamp((m - 62) / 60, -0.35, 0.35)); }); });
  soften(l, r); return { l: l, r: r };
}
// The app's own short sounds.
var UI = { paste: [[0, 67, 0.08], [0.07, 74, 0.2]], copy: [[0, 74, 0.12]], gone: [[0, 62, 0.08], [0.07, 55, 0.18]], edge: [[0, 43, 0.12]], done: [[0, 67, 0.12], [0.11, 72, 0.12], [0.22, 76, 0.12], [0.33, 84, 0.5]], on: [[0, 72, 0.12]], off: [[0, 65, 0.12]], bar: [[0, 91, 0.05]] };
function ui(name) { return notes((UI[name] || UI.on).map(function (x) { return [x[0], [x[1]], x[2], 0.6]; }), "bells"); }
function header(n, bits, fmt) {
  var h = new DataView(new ArrayBuffer(44)), w = function (o, s) { for (var i = 0; i < 4; i++) h.setUint8(o + i, s.charCodeAt(i)); }, by = bits / 4;
  w(0, "RIFF"); h.setUint32(4, 36 + n * by, true); w(8, "WAVE"); w(12, "fmt "); h.setUint32(16, 16, true); h.setUint16(20, fmt, true); h.setUint16(22, 2, true); h.setUint32(24, RATE, true); h.setUint32(28, RATE * by, true); h.setUint16(32, by, true); h.setUint16(34, bits, true); w(36, "data"); h.setUint32(40, n * by, true);
  return new Uint8Array(h.buffer);
}
// For playing: 32-bit numbers just as they are. For keeping: 24-bit, which every music program opens.
function wavFloat(b) { var n = b.l.length, f = new Float32Array(n * 2); for (var i = 0; i < n; i++) { f[2 * i] = b.l[i]; f[2 * i + 1] = b.r[i]; } var out = new Uint8Array(44 + n * 8); out.set(header(n, 32, 3)); out.set(new Uint8Array(f.buffer), 44); return out; }
function wav24(b) { var n = b.l.length, out = new Uint8Array(44 + n * 6), o = 44; out.set(header(n, 24, 1)); for (var i = 0; i < n; i++) for (var c = 0; c < 2; c++) { var s = Math.round(Math.max(-1, Math.min(1, c ? b.r[i] : b.l[i])) * 8388607); out[o++] = s & 255; out[o++] = (s >> 8) & 255; out[o++] = (s >> 16) & 255; } return out; }
function midi(S) {
  var P = perform(S), TPQ = 480, X = TPQ / 96, vlq = function (n) { var o = [n & 127]; while (n >>= 7) o.unshift((n & 127) | 128); return o; }, str = function (s) { return s.replace(/[^\x20-\x7e]/g, "?").split("").map(function (c) { return c.charCodeAt(0); }); };
  var track = function (list) { list.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }); var b = [], last = 0; list.forEach(function (e) { vlq(e[0] - last).concat(e[2]).forEach(function (y) { b.push(y); }); last = e[0]; }); b.push(0, 0xff, 0x2f, 0); return str("MTrk").concat([b.length >>> 24, (b.length >> 16) & 255, (b.length >> 8) & 255, b.length & 255], b); };
  var name = function (s) { var c = str(s).slice(0, 100); return [0, 0, [0xff, 3, c.length].concat(c)]; }, head = [name(S.title || "Score")];
  P.tempos.forEach(function (t) { var us = Math.round(6e7 / t[1]); head.push([Math.round(t[0] * X), 1, [0xff, 0x51, 3, us >> 16, (us >> 8) & 255, us & 255]]); }); P.meters.forEach(function (t) { head.push([Math.round(t[0] * X), 0, [0xff, 0x58, 4, t[1][0], Math.round(Math.log(t[1][1]) / Math.LN2), 24, 8]]); });
  var k = M.info(S)[0].k; head.push([0, 0, [0xff, 0x59, 2, k[0] & 255, /^(minor|dorian|phrygian|locrian)$/.test(k[1]) ? 1 : 0]]); var tracks = [track(head)];
  var set = 0; S.staves.forEach(function (s) { if (s.kit && M.INST[s.inst].drum === "d") set = set || KT.kit("d", s.kit.id)[4]; });
  S.staves.forEach(function (s, st) { var c = st % 15; if (c >= 9) c++; if (M.INST[s.inst].drum) c = 9; var slides = c !== 9 && P.ev.some(function (e) { return e.st === st && e.b; }), clock1 = clock(P), list = [name(s.name), [0, 1, [0xc0 | c, c === 9 ? set : M.INST[s.inst].program]], [0, 1, [0xb0 | c, 7, Math.min(127, Math.round(s.vol * 1.25))]]].concat(slides ? [[0, 1, [0xb0 | c, 101, 0]], [0, 1, [0xb0 | c, 100, 0]], [0, 1, [0xb0 | c, 6, 12]]] : []); P.ev.forEach(function (e) { if (e.st !== st) return; var a = Math.round(e.t * X), nn = c === 9 ? M.gm(e.n) : e.n; list.push([a, 3, [0x90 | c, nn, e.v]]); list.push([a + Math.max(20, Math.round(e.d * X) - 4), 2, [0x80 | c, nn, 0]]); if (e.b && slides) { var secs = clock1(e.t + e.d) - clock1(e.t), wheel = function (h) { var y = M.clamp(Math.round(8192 + h / 12 * 8192), 0, 16383); return [0xe0 | c, y & 127, y >> 7]; }; for (var q = 0; q < 24; q++) list.push([a + Math.round(e.d * X * q / 24), 2.5, wheel(curve(e.b, secs * q / 24, secs, e.far))]); list.push([a + Math.round(e.d * X), 1, wheel(0)]); } }); tracks.push(track(list)); });
  return Uint8Array.from(str("MThd").concat([0, 0, 0, 6, 0, 1, tracks.length >> 8, tracks.length & 255, TPQ >> 8, TPQ & 255], tracks.reduce(function (a, t) { return a.concat(t); }, [])));
}
return { RATE: RATE, LEVEL: LEVEL, UI: Object.keys(UI), tone: tone, perform: perform, ready: ready, whereIs: whereIs, render: render, notes: notes, ui: ui, wavFloat: wavFloat, wav24: wav24, midi: midi };
})();
if (typeof module !== "undefined") module.exports = SBY;
