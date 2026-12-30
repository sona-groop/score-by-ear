// SPDX-License-Identifier: AGPL-3.0-or-later
// Score by Ear, songs from a sound file: plays them slower without changing the pitch, and hears notes, beats and
// chords in them. Everything happens on this device. Copyright (C) 2026 Carol and Josh (jhdrummer3).
var SBW = (function () {
"use strict";
var node = typeof module !== "undefined", M = node ? require("./music.js") : SBM, H = node ? require("./theory.js") : SBT, J = node ? require("./jazz.js") : SBJ;
var RATE = 48000, LONGEST = 900;

// ---- Playing. A song is { name, pcm: whole numbers of 16 bits, one channel, 48000 a second }.
// A piece to play has the same shape as a score that is ready to play, so every system plays it in the same way.
function ready(song, o) {
  var len = song.pcm.length / RATE, a = Math.max(0, Math.min(o.a || 0, len)), b = Math.min(len, o.b === undefined ? len : o.b), sp = o.speed || 1, from = Math.max(a, Math.min(o.at === undefined ? a : o.at, b)); if (b - from < 0.05) from = a;
  var one = (b - a) / sp + 0.35, first = (b - from) / sp + 0.35; return { song: song, a: a, b: b, from: from, speed: sp, loop: !!o.loop, tone: o.tone || "all", one: one, first: first, secs: o.loop ? 7200 : first - 0.35, start: 0, ev: [] };
}
// The place in the song, for a time of playing
function place(R, t) { if (t < R.first) return Math.min(R.b, R.from + t * R.speed); if (!R.loop) return R.b; return Math.min(R.b, R.a + (t - R.first) % R.one * R.speed); }
// One stretch of the song at another speed: small pieces are laid over each other where they fit best.
function stretch(pcm, from, n, speed) {
  var out = new Float32Array(n), i, j; from = Math.round(from * RATE); if (Math.abs(speed - 1) < 0.001) { for (i = 0; i < n; i++) out[i] = (pcm[from + i] || 0) / 32768; return out; }
  var W = 2400, hop = W / 2, look = 600, prev = from; for (var k = 0; k * hop < n; k++) {
    var want = from + Math.round(k * hop * speed), at = want; if (k) { var next = prev + hop, best = -Infinity; for (var step = 24, mid = want, wide = look; step >= 3; step = step === 24 ? 3 : 0) { var top = mid; for (var d = -wide; d <= wide; d += step) { var c = mid + d, s = 0, e = 1; for (j = 0; j < hop; j += 6) { var y = pcm[c + j] || 0; s += (pcm[next + j] || 0) * y; e += y * y; } s /= Math.sqrt(e); if (s > best) { best = s; top = c; } } mid = top; wide = 24; } at = mid; }
    for (i = 0; i < W; i++) { var z = k * hop + i; if (z >= n) break; var w = k === 0 && i < hop ? 1 : 0.5 - 0.5 * Math.cos(2 * Math.PI * i / W); out[z] += w * (pcm[at + i] || 0) / 32768; } prev = at;
  } return out;
}
function filter(b, kind) { if (kind === "all") return b; var x = 0, y = 0, a = 1 - Math.exp(-2 * Math.PI * (kind === "low" ? 260 : 350) / RATE); for (var i = 0; i < b.length; i++) { x += a * (b[i] - x); y += a * (x - y); b[i] = kind === "low" ? y * 1.8 : (b[i] - x) * 1.5; } return b; }
function render(R, from, to) {
  var n = Math.round((to - from) * RATE), l = new Float32Array(n), t = from, i;
  // One time through the part is made as a whole and kept, so a repeat costs nothing and has no seams.
  if (R.b - R.a <= 90) { R.made = R.made || {}; }
  while (t < to - 1e-6) {
    var begin, long, src; if (t < R.first) { begin = 0; long = R.first; src = R.from; } else { if (!R.loop) break; begin = R.first + Math.floor((t - R.first) / R.one + 1e-9) * R.one; long = R.one; src = R.a; }
    var end = Math.min(to, begin + long), m = Math.round((end - t) * RATE), skip = Math.round((t - begin) * RATE), body = Math.round((long - 0.35) * RATE), o = Math.round((t - from) * RATE), b;
    if (R.made) { b = R.made[src]; if (!b) b = R.made[src] = filter(stretch(R.song.pcm, src, body, R.speed), R.tone); for (i = 0; i < m && o + i < n; i++) if (skip + i < body) l[o + i] = b[skip + i]; }
    else { // Long: made piece by piece. A little is made twice, and the two are blended.
      var want = Math.min(m, body - skip), pre = skip ? 2400 : 0; if (want > 0) { b = filter(stretch(R.song.pcm, src + (skip - pre) / RATE * R.speed, want + pre + 2400, R.speed), R.tone); for (i = 0; i < want && o + i < n; i++) l[o + i] = b[pre + i]; if (R.tail && R.tail.at === begin + skip / RATE) for (i = 0; i < 2400 && i < want; i++) { var f = i / 2400; l[o + i] = l[o + i] * f + R.tail.b[i] * (1 - f); } R.tail = { at: begin + (skip + want) / RATE, b: b.slice(pre + want, pre + want + 2400) }; } }
    for (i = 0; i < 480; i++) { var q = skip + i; if (q < 480 && o + i < n && i < m) l[o + i] *= q / 480; } var stop = body - skip; for (i = Math.max(0, stop - 480); i < stop && i < m && o + i < n; i++) l[o + i] *= Math.max(0, (stop - i) / 480);
    t = end;
  } for (i = 0; i < n; i++) l[i] = Math.max(-0.98, Math.min(0.98, l[i] * 0.9)); return { l: l, r: l.slice() };
}

// ---- Hearing. The song is looked at fifty times a second.
var SR = 12000, HOP = 240, N = 4096, LO = 28, HI = 96, FPS = SR / HOP;
function fft(re, im) { var n = re.length, i, j = 0, k, len, t; for (i = 1; i < n; i++) { var bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } } for (len = 2; len <= n; len <<= 1) { var h = len >> 1, st = n / len; for (i = 0; i < n; i += len) for (k = 0; k < h; k++) { var c = COS[k * st], s = -SIN[k * st], a = i + k, b = a + h, x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; } } }
var COS = new Float32Array(N / 2), SIN = new Float32Array(N / 2); for (var z = 0; z < N / 2; z++) { COS[z] = Math.cos(2 * Math.PI * z / N); SIN[z] = Math.sin(2 * Math.PI * z / N); }
function low(pcm, a, b) { var n = Math.floor((b - a) * SR), o = new Float32Array(n), s = Math.round(a * RATE), T = 24, w = [], sum = 0, i, j; for (i = -T; i <= T; i++) { var v = (i ? Math.sin(Math.PI * i / 4.4) / (Math.PI * i / 4.4) : 1) * (0.5 + 0.5 * Math.cos(Math.PI * i / (T + 1))); w.push(v); sum += v; } for (i = 0; i < n; i++) { var x = 0, c = s + i * 4; for (j = -T; j <= T; j++) x += w[j + T] * (pcm[c + j] || 0); o[i] = x / sum / 32768; } return o; }
var middle = function (l) { var s = Array.from(l).sort(function (a, b) { return a - b; }); return s.length ? s[s.length >> 1] : 0; };

// A long job, done in small steps so that the window stays awake. step(ms) gives how much is done, from 0 to 1.
function hear(song, a, b) {
  var x = low(song.pcm, a, b), F = Math.max(1, Math.floor(x.length / HOP)), sal = [], bass = [], chroma = [], flux = new Float32Array(F), loud = new Float32Array(F), last = null, f = 0, tune = 0, dev = [0, 0], re = new Float32Array(N), im = new Float32Array(N), long = new Float32Array(N), short = new Float32Array(2048), i; for (i = 0; i < N; i++) long[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N); for (i = 0; i < 2048; i++) short[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / 2048);
  var look = function (win) { var n = win.length, c = f * HOP + HOP / 2 - n / 2, m = new Float32Array(N / 2), i; re.fill(0); im.fill(0); for (i = 0; i < n; i++) re[i] = (x[c + i] || 0) * win[i]; fft(re, im); for (i = 0; i < N / 2; i++) m[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]) * 2 / n; return m; };
  var peak = function (m, hz, wide) { var c = hz * N / SR, lo = Math.max(1, Math.floor(c * (1 - wide))), hi = Math.min(N / 2 - 2, Math.ceil(c * (1 + wide))), v = 0; for (var i = lo; i <= hi; i++) if (m[i] > v) v = m[i]; return v; };
  var one = function () {
    var m = look(short), g = look(long), e = 0, i, p, h; for (i = 8; i < N / 2; i++) e += m[i] * m[i]; loud[f] = Math.sqrt(e); var now = new Float32Array(40); for (i = 8; i < N / 2; i++) now[Math.min(39, Math.floor(Math.log(i / 8) / Math.LN2 * 5))] += m[i]; for (i = 0; i < 40; i++) { now[i] = Math.log(1 + 300 * now[i]); if (last) flux[f] += Math.max(0, now[i] - last[i]); } last = now;
    // How far the whole song is out of tune
    for (i = 60; i < 700; i++) if (g[i] > g[i - 1] && g[i] >= g[i + 1] && g[i] > 0.004) { var d = 0.5 * (g[i - 1] - g[i + 1]) / (g[i - 1] - 2 * g[i] + g[i + 1] || 1), n = 69 + 12 * Math.log((i + d) * SR / N / 440) / Math.LN2, r = (n - Math.round(n)) * 2 * Math.PI; dev[0] += Math.cos(r) * g[i]; dev[1] += Math.sin(r) * g[i]; }
    tune = Math.atan2(dev[1], dev[0]) / 2 / Math.PI; var S = new Float32Array(HI - LO + 1), B = new Float32Array(HI - LO + 1), C = new Float32Array(12);
    for (p = LO; p <= HI; p++) { var hz = 440 * Math.pow(2, (p + tune - 69) / 12), s = 0, w = 1, q = p < 52 ? g : m, wide = p < 52 ? 0.014 : 0.018; for (h = 1; h <= 8 && hz * h < 5200; h++) { s += w * Math.sqrt(peak(q, hz * h, wide)); if (hz > 75) s -= w * 0.45 * Math.sqrt(peak(q, hz * (h - 0.5), 0.008)); w *= 0.78; } var own = Math.sqrt(peak(q, hz, wide)); S[p - LO] = Math.max(0, s) * (0.4 + Math.min(0.6, own * 8)); B[p - LO] = S[p - LO] * Math.sqrt(own); if (p >= 40 && p <= 84) C[p % 12] += Math.pow(peak(g, hz, 0.012), 0.8); }
    sal.push(S); bass.push(B); chroma.push(C); f++;
  };
  return { F: F, step: function (ms) { var t = Date.now(); while (f < F && Date.now() - t < ms) for (var i = 0; i < 4 && f < F; i++) one(); return f / F; }, get: function () { return { F: F, sal: sal, bass: bass, chroma: chroma, flux: flux, loud: loud, tune: tune, a: a, secs: F / FPS }; } };
}

// One line of notes: the best way through all the frames, where changing the note costs something. Gives [{ t, d, n }] in seconds.
// Two ways to listen: to one voice or instrument alone, and to a band, where the melody is mostly the highest line.
var ALONE = { slope: 0.012, rise: 1, loud: 1.2, silence: 0.45, jump: 1.6 }, BAND = { slope: 0.04, rise: 0.9, loud: 1.12, silence: 0.5, jump: 1.6 };
function line(D, lo, hi, alone) {
  var P = alone ? ALONE : BAND;
  var K = hi - lo + 1, F = D.F, top = [], i, k, f, cap = middle(D.loud), all = [], up = []; for (k = 0; k < K; k++) up.push(lo < 40 ? 1 : 1 + P.slope * (Math.min(lo + k, 79) - 60)); for (f = 0; f < F; f++) { var m = 0; for (k = 0; k < K; k++) m = Math.max(m, D.sal[f][lo - LO + k] * up[k]); top.push(m); if (D.loud[f] > cap * 0.3) all.push(m); }
  all.sort(function (a, b) { return a - b; }); var norm = all.length ? all[Math.floor(all.length * 0.8)] : 1; if (!(norm > 0.01)) return []; var score = new Float32Array(K + 1), back = [], silence = P.silence;
  for (f = 0; f < F; f++) { var bi = 0; for (k = 1; k <= K; k++) if (score[k] > score[bi]) bi = k; var nx = new Float32Array(K + 1), bk = new Uint8Array(K + 1), jump = score[bi] - P.jump; for (k = 0; k <= K; k++) { var v = k === K ? silence : Math.min(1.3, D.sal[f][lo - LO + k] * up[k] / norm) * 0.6 + D.sal[f][lo - LO + k] * up[k] / (top[f] || 1) * 0.4 * Math.min(1, top[f] / norm * 2); if (score[k] >= jump) { nx[k] = score[k] + v; bk[k] = k; } else { nx[k] = jump + v; bk[k] = bi; } } score = nx; back.push(bk); }
  var s = 0, path = new Array(F); for (k = 1; k <= K; k++) if (score[k] > score[s]) s = k; for (f = F - 1; f >= 0; f--) { path[f] = s; s = back[f][s]; }
  // The same note again: its strength falls and rises anew
  var out = [], mark = strikes(D); for (f = 0; f < F;) { var e = f; while (e < F && path[e] === path[f]) e++; if (path[f] < K && e - f >= 4) { var cut = [f]; for (i = f + 5; i < e - 4; i++) if (mark[i] && i - cut[cut.length - 1] >= 6) { var q = lo - LO + path[f], before = Math.min(D.sal[i - 1][q], D.sal[i - 2][q], D.sal[Math.max(0, i - 3)][q]), after = Math.max(D.sal[Math.min(F - 1, i + 2)][q], D.sal[Math.min(F - 1, i + 4)][q]), l0 = Math.min(D.loud[i - 1], D.loud[i - 2], D.loud[i - 3]), l1 = Math.max(D.loud[Math.min(F - 1, i + 2)], D.loud[Math.min(F - 1, i + 4)]); if (after > before * P.rise && l1 > l0 * P.loud) cut.push(i); } cut.push(e); for (i = 0; i + 1 < cut.length; i++) out.push({ t: cut[i] / FPS, d: (cut[i + 1] - cut[i]) / FPS, n: lo + path[f] }); } f = e; }
  return out;
}
function strikes(D) { if (D.mark) return D.mark; var F = D.F, m = D.mark = new Uint8Array(F), all = middle(D.flux), i, j; for (i = 2; i < F - 2; i++) { var s = 0, c = 0; for (j = Math.max(0, i - 25); j < Math.min(F, i + 25); j++) { s += D.flux[j]; c++; } if (D.flux[i] >= D.flux[i - 1] && D.flux[i] > D.flux[i + 1] && D.flux[i] > s / c * 1.6 + all * 0.3 + 0.4) m[i] = 1; } return m; }

// The beat: how fast, and where every beat is
function beats(D, bpm) {
  var F = D.F, x = new Float32Array(F), i, j, s = 0; for (i = 0; i < F; i++) s += D.flux[i]; s /= F; for (i = 1; i < F - 1; i++) x[i] = Math.max(0, (D.flux[i - 1] + 2 * D.flux[i] + D.flux[i + 1]) / 4 - s * 0.7);
  var per = bpm ? FPS * 60 / bpm : 0; if (!per) { var ac = function (L) { var v = 0, a = Math.floor(L), r = L - a; for (var i = 0; i + a + 1 < F; i++) v += x[i] * (x[i + a] * (1 - r) + x[i + a + 1] * r); return v / Math.max(1, F - L); }, best = 0; for (var q = 50; q <= 210; q += 0.5) { var L = FPS * 60 / q, o = Math.log(q / 110) / Math.LN2, v = (ac(L) + ac(2 * L) + 0.7 * ac(4 * L) + 0.7 * ac(L / 2)) * Math.exp(-0.5 * o * o / 0.7); if (v > best) { best = v; per = L; } } if (!per) per = 25; }
  var c = new Float32Array(F), from = new Int32Array(F).fill(-1), lo = Math.round(per * 0.6), hi = Math.round(per * 1.6), big = 0; for (i = 0; i < F; i++) big = Math.max(big, x[i]); for (i = 0; i < F; i++) { var b = -Infinity, w = -1; for (j = Math.max(0, i - hi); j <= i - lo; j++) { var g = Math.log((i - j) / per), y = c[j] - 60 * g * g * (bpm ? 2 : 1); if (y > b) { b = y; w = j; } } c[i] = x[i] / (big || 1) * 6 + (w >= 0 && b > 0 ? b : 0); if (w >= 0 && b > 0) from[i] = w; }
  var e = F - 1; for (i = Math.max(0, F - Math.ceil(per)); i < F; i++) if (c[i] > c[e]) e = i; var l = []; while (e >= 0) { l.push(e / FPS); e = from[e]; } l.reverse(); var gap = l.length > 3 ? (l[l.length - 1] - l[0]) / (l.length - 1) : per / FPS; if (l.length < 2) l = [0, gap]; while (l[0] > gap * 0.3) l.unshift(l[0] - gap); while (l[l.length - 1] < D.secs) l.push(l[l.length - 1] + gap); return { at: l, bpm: 60 / gap };
}
function onBeat(l, t) { var i = 0, hi = l.length - 2; while (i < hi) { var m = (i + hi + 1) >> 1; if (l[m] <= t) i = m; else hi = m - 1; } return i + (t - l[i]) / (l[i + 1] - l[i]); }

// Chords: which one fits the sound of every beat, where changing costs something
var KINDS = [["", [0, 4, 7]], ["m", [0, 3, 7]], ["7", [0, 4, 7, 10]], ["m7", [0, 3, 7, 10]], ["maj7", [0, 4, 7, 11]]];
function chords(D, at, shift, meter) {
  var n = at.length - 1, T = [], i, j, k; for (var r = 0; r < 12; r++) KINDS.forEach(function (q) { var v = new Float32Array(12), s = 0; q[1].forEach(function (h, i) { v[(r + h) % 12] = i === 0 ? 1.1 : i === 3 ? 0.75 : 1; }); for (var i = 0; i < 12; i++) s += v[i] * v[i]; for (i = 0; i < 12; i++) v[i] /= Math.sqrt(s); T.push({ r: r, k: q[0], v: v, less: q[1].length > 3 ? 0.035 : 0 }); });
  var score = new Float32Array(T.length), back = [], quiet = []; for (i = 0; i < n; i++) { var c = new Float32Array(12), a = Math.max(0, Math.round(at[i] * FPS)), b = Math.min(D.F, Math.round(at[i + 1] * FPS)), l = 0, s = 0, low = new Float32Array(12); for (j = a; j < b; j++) { for (k = 0; k < 12; k++) c[k] += D.chroma[j][k]; for (k = LO; k < 52; k++) low[k % 12] += D.bass[j][k - LO]; l += D.loud[j]; } for (k = 0; k < 12; k++) s += c[k] * c[k]; s = Math.sqrt(s) || 1; var lt = Math.max.apply(null, Array.from(low)) || 1; quiet.push(b <= a || l / Math.max(1, b - a) < middle(D.loud) * 0.12);
    var bi = 0, nx = new Float32Array(T.length), bk = new Uint8Array(T.length); for (j = 1; j < T.length; j++) if (score[j] > score[bi]) bi = j; var pay = score[bi] - (M.mod(i - shift, meter) === 0 ? 0.16 : M.mod(i - shift, meter) * 2 === meter ? 0.26 : 0.5); for (j = 0; j < T.length; j++) { var v = 0; for (k = 0; k < 12; k++) v += T[j].v[k] * c[k] / s; v += 0.2 * low[T[j].r] / lt - T[j].less; if (score[j] >= pay) { nx[j] = score[j] + v; bk[j] = j; } else { nx[j] = pay + v; bk[j] = bi; } } score = nx; back.push(bk); }
  var e = 0, path = []; for (j = 1; j < T.length; j++) if (score[j] > score[e]) e = j; for (i = n - 1; i >= 0; i--) { path[i] = quiet[i] ? null : T[e]; e = back[i][e]; } return path;
}
var MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
function keyOf(w) { var best = null, fit = function (p, r) { var a = 0, b = 0, x = 0, y = 0, z = 0, i; for (i = 0; i < 12; i++) { a += w[i] / 12; b += p[i] / 12; } for (i = 0; i < 12; i++) { var u = w[(i + r) % 12] - a, v = p[i] - b; x += u * v; y += u * u; z += v * v; } return x / Math.sqrt(y * z || 1); }; for (var r = 0; r < 12; r++) [["major", MAJOR, 0], ["minor", MINOR, 3]].forEach(function (q) { var s = fit(q[1], r); if (!best || s > best.s) { var f = M.mod((r + q[2]) * 7, 12); best = { s: s, k: [f > 6 ? f - 12 : f, q[0]] }; } }); return best.k; }

// Where the first beat of the bar is: where chords, low notes and loud beats begin
function downbeat(D, at, meter, notes) { var n = at.length - 1, v = new Array(meter).fill(0), m = middle(D.flux) + 0.01, prev = null; for (var i = 0; i < n; i++) { var a = Math.max(0, Math.round(at[i] * FPS)), b = Math.min(D.F, Math.round(at[i + 1] * FPS)), c = new Float32Array(12), s = 0, k; for (var j = a; j < b; j++) for (k = 0; k < 12; k++) c[k] += D.chroma[j][k]; for (k = 0; k < 12; k++) s += c[k] * c[k]; s = Math.sqrt(s) || 1; var d = 0; for (k = 0; k < 12; k++) { c[k] /= s; if (prev) d += Math.abs(c[k] - prev[k]); } prev = c; var f = 0; for (j = Math.max(0, a - 2); j < Math.min(D.F, a + 3); j++) f = Math.max(f, D.flux[j]); v[i % meter] += (i ? d : 0) + Math.min(6, f / m) * 0.06; }
  notes.forEach(function (x) { var q = onBeat(at, x.t), i = Math.round(q); if (Math.abs(q - i) < 0.2) v[M.mod(i, meter)] += Math.min(3, onBeat(at, x.t + x.d) - q) * 0.12; }); for (var k = 0; k < meter; k++) v[k] /= Math.max(1, Math.ceil((n - k) / meter)); return v.indexOf(Math.max.apply(null, v)); }

// Notes in seconds become notes on a grid of beats. grid: how many places a beat has.
function snap(notes, at, grid) { var l = []; notes.forEach(function (x) { var a = Math.round(onBeat(at, x.t) * grid), b = Math.max(a + 1, Math.round(onBeat(at, x.t + x.d) * grid)), p = l[l.length - 1]; if (p && a < p.b) { if (a <= p.a) { if (b - a > 1 && b > p.b) { a = p.b; if (b <= a) return; } else return; } else p.b = a; } l.push({ a: a, b: b, n: x.n }); }); for (var i = 0; i + 1 < l.length; i++) if (l[i + 1].a - l[i].b === 1 || (l[i + 1].a - l[i].b) / grid <= 0.5) l[i].b = l[i + 1].a; return l; }
function gridOf(notes, at) { var err = function (g) { var s = 0; notes.forEach(function (x) { var q = onBeat(at, x.t) * g; s += Math.abs(q - Math.round(q)) / g; }); return s / Math.max(1, notes.length); }; return err(4) < err(2) * 0.62 && err(4) < 0.09 ? 4 : 2; }

var WHAT = [["melody", "Only the melody"], ["lead", "Melody and chords"], ["all", "Melody, chords and bass"], ["bass", "Only the bass line"]];
// Writes what was heard as a new score. o: { what, meter, grid (0: finds it), bpm (0: finds it), inst, shift, name }
function score(D, o) {
  var meter = o.meter || 4, B = beats(D, o.bpm), at = B.at, mel = o.what === "bass" ? [] : line(D, 48, 88, o.alone), bas = o.what === "bass" || o.what === "all" ? line({ F: D.F, sal: D.bass, loud: D.loud, flux: D.flux, mark: strikes(D) }, LO, 55) : [], main = mel.length ? mel : bas; if (!main.length && o.what !== "lead" && o.what !== "all") return null;
  var first = downbeat(D, at, meter, main), begin = main.length ? Math.floor(onBeat(at, main[0].t) + 0.13) : 0, zero = first + (o.shift || 0); while (zero > (o.what === "lead" || o.what === "all" ? 0.5 : begin)) zero -= meter; if (o.what === "melody" || o.what === "bass") while (zero + meter <= begin) zero += meter;
  var grid = o.grid || gridOf(main, at), w = new Float32Array(12), i; D.chroma.forEach(function (c) { for (i = 0; i < 12; i++) w[i] += c[i]; }); var wn = new Float32Array(12); main.forEach(function (x) { wn[x.n % 12] += x.d; }); var sw = 0, sn = 0; for (i = 0; i < 12; i++) { sw += w[i]; sn += wn[i]; } for (i = 0; i < 12; i++) w[i] = w[i] / (sw || 1) + wn[i] / (sn || 1); var key = keyOf(w);
  var last = Math.max(mel.length ? onBeat(at, mel[mel.length - 1].t + mel[mel.length - 1].d) : 0, bas.length ? onBeat(at, bas[bas.length - 1].t + bas[bas.length - 1].d) : 0, o.what === "lead" || o.what === "all" ? at.length - 1.5 : 0), bars = M.clamp(Math.ceil((last - zero) / meter - 0.02), 1, 400), inst = [];
  if (o.what !== "bass") inst.push(o.inst || "voice"); if (o.what === "lead" || o.what === "all") inst.push("piano"); if (bas.length) inst.push("bassg"); var S = M.create({ title: o.name || "From a song", inst: inst, bars: bars, key: key, tempo: M.clamp(Math.round(B.bpm), 20, 300) }); S.bars[0].m = [meter, 4]; M.mend(S);
  var put = function (st, a, b, ns, ch) { a = Math.round(a); b = Math.min(Math.round(b), bars * meter * 96); a = Math.max(0, a); var L = meter * 96, begun = true; while (a < b - 1) { var bar = Math.floor(a / L), e = Math.min(b, (bar + 1) * L), ps = grid === 3 && ((a % 96) || (e % 96)) ? null : M.pieces(e - a); if (!ps) ps = [[96, 0]]; ps.forEach(function (p, i) { if (a >= b - 1) return; var x = { b: p[0], d: p[1], t: 0, n: M.clone(ns) }, full = M.dur(x); if (a + full < b - 1) x.n.forEach(function (n) { n.l = 1; }); if (begun && ch) x.ch = ch; begun = false; M.write(S, st, 0, bar, a % L, x); a += full; }); } };
  var staff = 0, lay = function (st, notes) { snap(notes, at, grid === 3 ? 2 : grid).forEach(function (x) { var g = grid === 3 ? 2 : grid, a = (x.a / g - zero) * 96, b = (x.b / g - zero) * 96; if (b > 0) put(st, a, b, [M.spell(x.n, key[0])]); }); };
  if (o.what !== "bass") lay(staff++, mel);
  if (o.what === "lead" || o.what === "all") { var list = chords(D, at, zero, meter), near = 59, flat = key[0] < 0, names = flat ? ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"] : ["C", "C#", "D", key[0] < 3 ? "Eb" : "D#", "E", "F", "F#", "G", key[0] < 3 ? "Ab" : "G#", "A", key[0] < 5 ? "Bb" : "A#", "B"]; for (i = 0; i < list.length;) { var e = i + 1; while (e < list.length && list[e] === list[i]) e++; if (list[i] && e - zero > 0) { var sym = names[list[i].r] + list[i].k, c = H.parse(sym), v = J.voicing(c, near); near = 59 * 0.4 + v.mid * 0.6; var full = c.kind.pcs.slice(0, 4).map(function (h) { return 48 + (list[i].r + h) % 12; }).sort(function (a, b) { return a - b; }); put(staff, (i - zero) * 96, (e - zero) * 96, full.map(function (m) { return M.spell(m, key[0]); }), sym); } i = e; } staff += 2; }
  if (bas.length) lay(staff, bas); if (o.swing || grid === 3) S.swing = true; M.mend(S); return { score: M.tidy(S), bpm: B.bpm, key: key, notes: mel.length + bas.length };
}

// ---- Learning by ear: your notes next to the notes that the app hears. Gives a list of [kind, place in heard, place in yours].
function align(a, b) { var n = a.length, m = b.length, D = [], i, j; for (i = 0; i <= n; i++) { D.push([i]); for (j = 1; j <= m; j++) D[i][j] = i ? Math.min(D[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : a[i - 1] % 12 === b[j - 1] % 12 ? 0.5 : 1.1), D[i - 1][j] + 1, D[i][j - 1] + 1) : j; } var out = []; i = n; j = m; while (i || j) { var c = D[i][j]; if (i && j && Math.abs(c - D[i - 1][j - 1] - (a[i - 1] === b[j - 1] ? 0 : a[i - 1] % 12 === b[j - 1] % 12 ? 0.5 : 1.1)) < 1e-6) { i--; j--; out.push([a[i] === b[j] ? "same" : a[i] % 12 === b[j] % 12 ? "octave" : "other", i, j]); } else if (i && Math.abs(c - D[i - 1][j] - 1) < 1e-6) out.push(["missing", --i, j]); else out.push(["extra", i, --j]); } return out.reverse(); }

// ---- YouTube: the eleven letters of a video, and where it starts, from any kind of address
function tube(t) { t = String(t || "").trim(); var m = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/)([\w-]{11})(?![\w-])/i.exec(t) || /^([\w-]{11})$/.exec(t); if (!m) return null; var s = /[?&#](?:t|start)=(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?(?=$|[&#\s])/.exec(t); return { id: m[1], at: s ? (+s[1] || 0) * 3600 + (+s[2] || 0) * 60 + (+s[3] || 0) : 0 }; }
function sayTime(s) { s = Math.round(s * 10) / 10; var m = Math.floor(s / 60 + 1e-9), r = Math.round((s - m * 60) * 10) / 10; return (m ? m + (m === 1 ? " minute" : " minutes") + (r ? " " : "") : "") + (r || !m ? r + (r === 1 ? " second" : " seconds") : ""); }
function readTime(t) { t = String(t || "").trim().replace(",", "."); var m = /^(?:(\d+):)?(\d+(?:\.\d+)?)$/.exec(t); return m ? (+m[1] || 0) * 60 + +m[2] : null; }

return { RATE: RATE, LONGEST: LONGEST, WHAT: WHAT, ready: ready, place: place, render: render, hear: hear, line: line, beats: beats, score: score, align: align, tube: tube, sayTime: sayTime, readTime: readTime };
}());
if (typeof module !== "undefined") module.exports = SBW;
