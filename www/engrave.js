// SPDX-License-Identifier: AGPL-3.0-or-later
// Score by Ear: draws the sheet music. It decides where every note goes, on pages for printing or in a small picture for
// the screen, and makes the PDF file. Copyright (C) 2026 Carol and Josh (jhdrummer3).
// Everything is measured in staff spaces (the room between two lines of a staff); down is positive.
// The drawing is a list: ["g", symbol, x, y, size], ["l", x1, y1, x2, y2, width], ["p", points], ["c", 8 numbers, width], ["t", x, y, text, size, style, align]
var SBE = (function () {
"use strict";
var M = typeof SBM !== "undefined" ? SBM : require("./music.js"), F = typeof SBG !== "undefined" ? { SBG: SBG, SBW: SBW, SBWB: SBWB, SBWI: SBWI } : require("./glyphs.js"), G = F.SBG, HEAD = 1.18;
var gw = function (n) { return G[n][3] / 250; };
function textWidth(t, size, style) { var w = style === "b" ? F.SBWB : style === "i" ? F.SBWI : F.SBW, s = 0; for (var i = 0; i < t.length; i++) s += w[t.charCodeAt(i) - 32] || 500; return s / 1000 * size; }
var CLEF = { treble: ["gClef", 1], treble8: ["gClef8vb", 1], bass: ["fClef", -1], bass8: ["fClef8vb", -1], alto: ["cClef", 0], tenor: ["cClef", -1], perc: ["perc", 0], line: ["perc", 0] };   // the sign, and how far below the middle line it stands
var KEYPOS = { sharp: [4, 1, 5, 2, -1, 3, 0], flat: [0, 3, -1, 2, -2, 1, -3] };   // where sharps and flats stand in a treble clef, counted from the middle line
var KEYSHIFT = { treble: 0, treble8: 0, bass: -2, bass8: -2, alto: -1, tenor: 1 };
function keySign(d, k, clef, x) { var n = Math.abs(k), kind = k > 0 ? "sharp" : "flat"; for (var i = 0; i < n; i++) { var p = KEYPOS[kind][i] + KEYSHIFT[clef]; if (clef === "tenor" && kind === "sharp" && (i === 0 || i === 2)) p -= 7; d.push(["g", kind, x + i * (k > 0 ? 1.05 : 0.95), 2 - p / 2, 1]); } return n * (k > 0 ? 1.05 : 0.95) + (n ? 0.6 : 0); }
// A time signature: two numbers, a sum of groups over a number, or the C sign. Gives how wide it is.
function timeParts(m) { return Array.isArray(m[2]) ? m[2].join("+") : String(m[0]); }
function timeW(m) { return m[2] === "c" ? 1.75 : Math.max(timeParts(m).split("").reduce(function (a, c) { return a + (c === "+" ? 1.5 : 1.75); }, 0), String(m[1]).length * 1.75); }
function timeSign(d, m, x) {
  if (m[2] === "c") { d.push(["g", m[1] === 2 ? "cut" : "common", x + 0.1, 2, 1]); return; } var w = Math.max(2, timeW(m));
  [[timeParts(m), 1], [String(m[1]), 3]].forEach(function (r) { var all = r[0].split("").reduce(function (a, c) { return a + (c === "+" ? 1.5 : 1.75); }, 0), X = x + w / 2 - all / 2; r[0].split("").forEach(function (c) { if (c === "+") { d.push(["g", "tsplus", X + 0.15, r[1], 0.6]); X += 1.5; } else { d.push(["g", "ts" + c, X, r[1], 1]); X += 1.75; } }); });
}
// A small note in the words above the music, as in "quarter note = 100". Gives how wide it is.
function noteSign(d, u, X, y) { var dot = u % 9 === 0, b = dot ? u * 2 / 3 : u, g = b >= 384 ? "headW" : b === 192 ? "headH" : "headB", w = gw(g) * 0.75; d.push(["g", g, X, y - 0.3, 0.75]); if (b < 384) d.push(["l", X + w - 0.05, y - 0.4, X + w - 0.05, y - 2.7, 0.1]); if (b < 96) d.push(["g", "f" + 384 / b + "U", X + w - 0.1, y - 2.7, 0.75]); if (dot) d.push(["g", "dot", X + w + (b < 96 ? 0.6 : 0.3), y - 0.3, 0.75]); return w + (b < 96 ? 0.7 : 0.1) + (dot ? 0.6 : 0) + 0.3; }
// The head of a note: round, or a cross, diamond, triangle or slash.
function headOf(n, b) { var h = n.h || n.p && M.drum(n)[2] || ""; if (!h) return b === 768 ? "headBr" : b === 384 ? "headW" : b === 192 ? "headH" : "headB"; return { x: "x", d: "dia", t: "tri", s: "sla" }[h] + (b >= 384 ? "W" : b === 192 ? "H" : "B"); }
var graceW = function (x, a, key) { return x.g ? x.g.n.reduce(function (s, _n, j) { return s + 1.05 + (a[key + ".g" + j] ? 0.7 : 0); }, 0.35) : 0; }, K = function (t) { return Math.round(t * 100) / 100; };
var ideal = function (g) { return g < 12 ? 1.4 : 1.4 + 0.85 * Math.log(g / 12) / Math.LN2; };
var REST = { 768: "r0", 384: "r1", 192: "r2", 96: "r4", 48: "r8", 24: "r16", 12: "r32", 6: "r64", 3: "r128" }, LETTERS = 2.1;

// ---- One bar: where every moment stands
function measure(W, list, bar, I, verses, own) {
  var T = {}, add = function (t) { return T[t] || (T[t] = { l: 0, r: 0, ly: [] }); }, acc = {}, any = false;
  list.forEach(function (st, k) {
    var keys = W.staves[st].keys, a = acc[st] = M.accidentals(W, st, bar, keys ? keys[bar] : I.k[0]);
    var J = own[st][bar]; (J.cuts || []).forEach(function (c) { add(K(c)).cut = true; });
    for (var v = 0; v < 2; v++) { var t = 0; W.staves[st].bars[bar][v].forEach(function (x, i) {
      any = true; var c = add(K(t * J.r)), n = x.n.filter(function (_n, j) { return a[v + "." + i + "." + j]; }).length, two = x.n.some(function (m, j) { return j && M.pos(m) - M.pos(x.n[j - 1]) === 1; });
      var before = x.ar && /scoop|plop|ghost/.test(x.ar.join()) ? 1.35 : 0; if (x.ar && /fall|doit|gliss|ghost/.test(x.ar.join())) c.r = Math.max(c.r, HEAD + 1.7);
      c.l = Math.max(c.l, (n ? Math.min(3, n) * 1.15 + 0.15 : 0) + graceW(x, a, v + "." + i) + before, two ? 1.1 : 0); c.r = Math.max(c.r, (x.n.length ? Math.max(HEAD, gw(headOf(x.n[0], x.b))) : Math.max(HEAD, gw(REST[x.b]))) + (x.d ? 0.4 + 0.55 * x.d : 0) + (two ? 1.1 : 0) + (x.b < 96 && x.n.length ? 0.5 : 0));
      (x.ly || []).forEach(function (w, j) { if (w) { c.ly.push([k + "." + j, textWidth(w, LETTERS) + 0.5]); verses[st] = Math.max(verses[st] || 0, j + 1); } }); if (x.ch) c.ly.push([k + ".ch", 2 * textWidth(x.ch, 2.3, "b") + 1, true]); if (x.fn) c.ly.push([k + ".fn", textWidth(x.fn, LETTERS) + 0.6]); t += M.dur(x); }); }
  });
  var ts = Object.keys(T).map(Number).sort(function (a, b) { return a - b; }), x = 0.6, right = {}; ts.forEach(function (t, i) {
    var c = T[t]; if (c.cut) c.l += 0.95; if (i) { var p = T[ts[i - 1]]; x = Math.max(p.x + ideal(t - ts[i - 1]), p.x + p.r + c.l + 0.35); } else x += c.l;
    c.ly.forEach(function (w) { x = Math.max(x, (right[w[0]] || -9) + (w[2] ? 0 : w[1] / 2 - HEAD / 2)); }); c.x = x; c.ly.forEach(function (w) { right[w[0]] = x + HEAD / 2 + w[1] / 2; });
  });
  var end = ts.length ? x + Math.max(ideal(I.whole - ts[ts.length - 1]), T[ts[ts.length - 1]].r + 0.6) : 6; for (var w in right) end = Math.max(end, right[w] - 0.3); return { T: T, ts: ts, w: any ? Math.max(end, 5) : 7, acc: acc };
}

// ---- The whole score: systems, one below the other
function layout(S, o) {
  o = o || {}; var W = o.written === false ? S : M.written(S), I = M.info(W), list = o.staves || W.staves.map(function (_s, i) { return i; }), wide = o.width || 100, verses = {}, own = W.staves.map(function (_s, st) { return M.info(W, st); }), bars = W.bars.map(function (_b, bar) { return measure(W, list, bar, I[bar], verses, own); });
  // Room for the time signatures of a bar: every staff can have another one.
  var timeAt = function (st, bar) { return bar === 0 ? own[st][0].m : M.shown(W, own[st], bar); }, times = W.bars.map(function (_b, bar) { return list.reduce(function (w, st) { var m = timeAt(st, bar); return m ? Math.max(w, timeW(m) + 0.85, 2.6) : w; }, 0); });
  var names = list.map(function (st) { var n = W.staves[st].name; return W.staves[st].brace ? n.replace(/, right hand$/, "") : W.staves[st].second ? "" : n; }), indent = o.names === false ? 1.5 : Math.min(22, Math.max.apply(null, names.map(function (n) { return textWidth(n, 2.2); })) + 2.5), systems = [], i = 0;
  var keyAt = function (st, bar) { return M.INST[W.staves[st].inst].drum ? 0 : W.staves[st].keys ? W.staves[st].keys[bar] : I[bar].k[0]; }, widest = function (bar) { return Math.max.apply(null, list.map(function (st) { var k = keyAt(st, bar); return Math.abs(k) * 1.05 + (k ? 0.6 : 0); })); };
  while (i < W.bars.length) {
    var s = { from: i, to: i, left: systems.length ? 1.5 : indent }, w = 0, room = 0; s.head = 3.6 + widest(i) + (times[i] ? times[i] : 0); room = wide - s.left - s.head;
    do { var B = W.bars[i], sys0 = i === s.from; bars[i].pre = (B.rs ? 1.6 : 0) + (sys0 ? 0 : (B.k ? widest(i) + 1.2 : 0) + (times[i] ? times[i] + 0.2 : 0)); bars[i].post = B.re ? 1.4 : B.bl === "final" ? 0.8 : 0.2; var full = bars[i].w + bars[i].pre + bars[i].post; if (!sys0 && w + full > room) break; w += full; i++; } while (i < W.bars.length && !(o.max && i - s.from >= o.max));
    s.to = i; var fixed = 0, flex = 0; for (var b = s.from; b < s.to; b++) { fixed += bars[b].pre + bars[b].post; flex += bars[b].w; } var k = (room - fixed) / flex; s.k = i >= W.bars.length && k > 1.6 || o.loose ? Math.min(k, 1.25) : k; systems.push(s); if (o.one) break;
  }
  var state = {}; systems.forEach(function (s, n) { system(W, I, s, n, { list: list, bars: bars, keyAt: keyAt, names: n ? null : names, verses: verses, state: state, first: o.first, bpm: S.tempo, tu: S.tu, own: own, timeAt: timeAt, times: times, numbers: o.numbers, spots: o.spots }); }); return systems;
}
function system(W, I, s, num, c) {
  var staves = c.list.map(function (st) { return staff(W, I, s, st, c, st === c.list[0]); }), y = -staves[0].top, d = s.d = []; s.tops = [];
  staves.forEach(function (a, k) { if (k) y += Math.max(W.staves[c.list[k - 1]].brace ? 9 : 8, staves[k - 1].bottom - a.top + 0.8); s.tops.push(y); a.d.forEach(function (e) { d.push(move(e, y)); }); if (c.names && c.names[k]) d.push(["t", s.left - 1.6, y + (W.staves[c.list[k]].brace ? 6.5 : 2.7), c.names[k], 2.2, "r", "r"]); });
  s.right = staves[0].right; s.height = y + staves[staves.length - 1].bottom; var end = s.tops[s.tops.length - 1] + 4; if (s.tops.length > 1) d.push(["l", s.left, s.tops[0], s.left, end, 0.16]);
  c.list.forEach(function (st, k) { if (W.staves[st].brace && c.list[k + 1] === st + 1) { var a = s.tops[k], b = s.tops[k + 1] + 4; d.push(["g", "brace", s.left - 0.9, b, (b - a) / 4]); staves[k].lines.forEach(function (x) { d.push(["l", x[0], a + 4, x[0], b - 4, x[1]]); }); } });
}
function move(e, y) { e = e.slice(); if (e[0] === "g" || e[0] === "t") e[e[0] === "g" ? 3 : 2] += y; else if (e[0] === "l") { e[2] += y; e[4] += y; } else if (e[0] === "p") e[1] = e[1].map(function (q) { return [q[0], q[1] + y]; }); else for (var i = 2; i < 9; i += 2) e[i] += y; return e; }

// ---- One staff of one system. Its top line is at 0.
function staff(W, I, s, st, c, top) {
  var P = W.staves[st], mid = M.CLEFS[P.clef].mid, d = [], hi = -0.5, lo = 4.5, x = s.left, lines = [], put = [[], []], over = [], S0 = c.state[st] = c.state[st] || [{}, {}], thin = P.clef === "line", Jn = c.own[st];
  var see = function (a, b) { hi = Math.min(hi, a); lo = Math.max(lo, b === undefined ? a : b); }, Y = function (n) { return 2 - (M.pos(n) - mid) / 2; };
  d.push(["g", CLEF[P.clef][0], x + 0.6, 2 + CLEF[P.clef][1], 1]); see(P.clef[0] === "t" && P.clef !== "tenor" ? -1.4 : 0, P.clef === "treble8" ? 6.6 : P.clef === "treble" ? 5.7 : P.clef === "bass8" ? 5.2 : 4.5); var hx = x + 3.8; hx += keySign(d, c.keyAt(st, s.from), P.clef, hx); if (c.timeAt(st, s.from)) timeSign(d, c.timeAt(st, s.from), x + s.head - c.times[s.from] + 0.2); x += s.head;
  var bl = function (X, w, alone) { d.push(["l", X, thin ? 1 : 0, X, thin ? 3 : 4, w]); if (!alone) lines.push([X, w]); }, dots = function (X) { d.push(["g", "dot", X, 1.5, 1.1]); d.push(["g", "dot", X, 2.5, 1.1]); };
  for (var bar = s.from; bar < s.to; bar++) {
    var B = W.bars[bar], m = c.bars[bar], x0 = x, k = s.k; if (bar !== s.from) { var tw = c.times[bar] ? c.times[bar] + 0.2 : 0, tm = c.timeAt(st, bar); if (B.k) { keySign(d, c.keyAt(st, bar), P.clef, x + 0.9); x += m.pre - tw - (B.rs ? 1.6 : 0); if (!c.keyAt(st, bar) && c.keyAt(st, bar - 1)) { /* the change to no sharps or flats: naturals */ var old = c.keyAt(st, bar - 1), f = P.clef; KEYPOS[old > 0 ? "sharp" : "flat"].slice(0, Math.min(Math.abs(old), 1)).forEach(function (p) { d.push(["g", "natural", x - 1, 2 - (p + KEYSHIFT[f]) / 2, 1]); }); } } if (tm) timeSign(d, tm, x + 0.5); x += tw; }
    if (B.rs) { bl(x + 0.25, 0.5); bl(x + 0.8, 0.16); dots(x + 1.15); x += 1.6; }
    var bx = x, V = P.bars[bar], two = V[1].some(function (z) { return z.n.length; }) && V[0].length > 0, end = x + m.w * k;
    if (!V[0].length && !V[1].some(function (z) { return z.n.length; })) d.push(["g", "r1", (bx + end) / 2 - 0.55, 1, 1]);
    for (var v = 0; v < 2; v++) voice(V[v], v);
    // The bar lines that only this staff has.
    (Jn[bar].cuts || []).forEach(function (t) { var q = m.T[K(t)]; bl(bx + q.x * k - q.l + 0.35, 0.16, true); }); var mine = Jn[bar], after = Jn[bar + 1], open = mine.run && after && after.run && after.at > 0;
    if (c.spots) c.spots.push([bar, st, "bar", x0, end]);
    x = end + m.post; if (B.re) { dots(end - 0.1); bl(x - 0.75, 0.16); bl(x - 0.25, 0.5); } else if (B.bl === "final") { bl(x - 0.75, 0.16); bl(x - 0.25, 0.5); } else if (B.bl === "double") { bl(x - 0.5, 0.16); bl(x, 0.16); } else if (!open) bl(x, 0.16);
    if (top) over.push([bar, x0, x]);
  }
  function voice(l, v) {
    var t = 0, xs = l.map(function (z) { var r = bx + m.T[K(t * Jn[bar].r)].x * k; t += M.dur(z); return r; }), bs = M.beams(l, Jn[bar]), of = {}, info = l.map(function () { return {}; }); bs.forEach(function (g, i) { g.forEach(function (j) { of[j] = i; }); });
    var way = function (idx) { if (two) return v ? 1 : -1; var best = 0; idx.forEach(function (j) { l[j].n.forEach(function (n) { var a = M.pos(n) - mid; if (Math.abs(a) > Math.abs(best) || (Math.abs(a) === Math.abs(best) && a > 0)) best = a; }); }); return best >= 0 ? 1 : -1; };   // 1: the stem goes down
    l.forEach(function (z, j) {
      var X = xs[j], q = info[j], other = v && two && z.n.length ? put[0].filter(function (u) { return u.bar === bar && u.ys && Math.abs(u.x - X) < 0.01; })[0] : null; if (other && z.n.some(function (n) { return other.item.n.some(function (e) { return Math.abs(M.pos(e) - M.pos(n)) === 1; }); })) X += other.w + 0.05; q.x = X; q.item = z; q.bar = bar; q.i = j; put[v].push(q); if (c.spots) c.spots.push([bar, st, v + "." + j, X, 0]);
      if (!z.n.length) { if (!two && !z.tx && false) return; if (v && !two && !V[0].length) { /* the second voice alone */ } var ry = z.b === 384 ? 1 : 2, sh = two ? (v ? 2 : -2) : 0; d.push(["g", REST[z.b], X, ry + sh, 1]); if (sh) see(sh - 0.5, sh + 5); for (var r = 0; r < z.d; r++) d.push(["g", "dot", X + gw(REST[z.b]) + 0.4 + r * 0.55, 1.5 + sh, 1]); q.y0 = 0.5; q.y1 = 3.5; q.dir = 1; return; }
      var dir = q.dir = of[j] === undefined ? way([j]) : info[bs[of[j]][0]].dir || way(bs[of[j]]), ys = z.n.map(Y), low = ys[0], high = ys[ys.length - 1], w = Math.max.apply(null, z.n.map(function (n) { return gw(headOf(n, z.b)); })), side = z.n.map(function () { return 0; });
      if (dir < 0) { for (var a = 1; a < ys.length; a++) if (ys[a - 1] - ys[a] < 0.6 && !side[a - 1]) side[a] = 1; } else for (a = ys.length - 2; a >= 0; a--) if (ys[a] - ys[a + 1] < 0.6 && !side[a + 1]) side[a] = -1;
      ys.forEach(function (yy, a) { d.push(["g", headOf(z.n[a], z.b), X + side[a] * (w - 0.08), yy, 1]); if (!thin) for (var g = -1; g >= yy - 0.01; g--) d.push(["l", X - 0.4, g, X + w + 0.4, g, 0.16]); if (!thin) for (g = 5; g <= yy + 0.01; g++) d.push(["l", X - 0.4, g, X + w + 0.4, g, 0.16]); for (g = 0; g < z.d; g++) d.push(["g", "dot", X + w + (side.indexOf(1) >= 0 ? 1.1 : 0) + 0.4 + g * 0.55, Math.abs(yy % 1) < 0.1 ? yy - 0.5 : yy, 1]); });
      // Sharps and flats stand in up to three rows, so that they do not touch.
      var rows = []; for (a = z.n.length - 1; a >= 0; a--) if (m.acc[st][v + "." + j + "." + a]) { var row = 0; while (rows[row] !== undefined && ys[a] - rows[row] < 2.6 && row < 2) row++; rows[row] = ys[a]; d.push(["g", { "-2": "dflat", "-1": "flat", 0: "natural", 1: "sharp", 2: "dsharp" }[z.n[a].a], X - 1.2 - row * 1.1 - (side.indexOf(-1) >= 0 ? 1.1 : 0), ys[a], 1]); } q.left = rows.length ? 1.2 + (rows.length - 1) * 1.1 : 0; if (side.indexOf(-1) >= 0) q.left += 1.1; if (z.g) q.left = graceW(z, m.acc[st], v + "." + j) + (rows.length ? 1.2 : 0); q.right = side.indexOf(1) >= 0 ? 1.1 : 0;
      q.w = w; q.ys = ys; q.sx = dir < 0 ? X + w - 0.07 : X + 0.07; q.near = dir < 0 ? low : high; q.far = dir < 0 ? high : low; q.tip = dir < 0 ? Math.min(high - 3.5, 2) : Math.max(low + 3.5, 2); if (z.b < 24) q.tip += dir * (z.b === 12 ? 0.8 : z.b === 6 ? 1.6 : 2.4); if (z.g) grace(z, X - (rows.length ? rows.length * 1.1 + 0.15 : 0) - (side.indexOf(-1) >= 0 ? 1.1 : 0), v + "." + j);
      if (z.b < 384 && of[j] === undefined) { d.push(["l", q.sx, q.near, q.sx, q.tip, 0.13]); if (z.b < 96) d.push(["g", "f" + 384 / z.b + (dir < 0 ? "U" : "D"), q.sx - 0.06, q.tip, 1]); }
    });
    bs.forEach(function (g) {
      var a = info[g[0]], z = info[g[g.length - 1]], dir = a.dir, sl = M.clamp((z.far - a.far) / Math.max(1, z.sx - a.sx), -0.18, 0.18), base = dir < 0 ? Infinity : -Infinity; g.forEach(function (j) { var q = info[j], e = q.far + dir * (3.1 + 0.8 * Math.max(0, Math.log(24 / l[j].b) / Math.LN2)) - sl * (q.sx - a.sx); base = dir < 0 ? Math.min(base, e) : Math.max(base, e); }); if (dir < 0) base = Math.min(base, 2); else base = Math.max(base, 2);
      var at = function (X) { return base + sl * (X - a.sx); }, beam = function (x1, x2, n) { var y1 = at(x1) - dir * n * 0.75, y2 = at(x2) - dir * n * 0.75; d.push(["p", [[x1 - 0.06, y1], [x2 + 0.06, y2], [x2 + 0.06, y2 - dir * 0.5], [x1 - 0.06, y1 - dir * 0.5]]]); };
      g.forEach(function (j) { var q = info[j]; q.tip = at(q.sx); d.push(["l", q.sx, q.near, q.sx, q.tip, 0.13]); }); beam(a.sx, z.sx, 0);
      for (var n = 1; n < 5; n++) { var run = []; g.concat([-1]).forEach(function (j, u) { if (j >= 0 && l[j].b <= 48 / Math.pow(2, n)) { run.push(u); return; } if (run.length > 1) beam(info[g[run[0]]].sx, info[g[run[run.length - 1]]].sx, n); else if (run.length) { var X = info[g[run[0]]].sx, back = run[0] > 0; beam(back ? X - 1.1 : X, back ? X : X + 1.1, n); } run = []; }); }
    });
    info.forEach(function (q, j) {
      var z = l[j]; if (!z.n.length) return; if (z.b >= 384) q.tip = q.far + (z.tr ? q.dir * 2 : 0); if (z.tr) d.push(["g", "trem" + z.tr, z.b >= 384 ? q.x + q.w / 2 : q.sx, z.b >= 384 ? q.far + q.dir * 1.6 : (q.far + q.tip) / 2 + q.dir * (z.b < 96 ? -0.3 : 0.3), 1]); q.y0 = Math.min(q.tip, q.ys[q.ys.length - 1] - 0.5); q.y1 = Math.max(q.tip, q.ys[0] + 0.5); see(q.y0, q.y1); var cx = q.x + q.w / 2, up = Math.min(-0.6, q.y0 - 0.5), nx = q.dir < 0 ? q.ys[0] + 1 : q.ys[q.ys.length - 1] - 1;
      (z.ar || []).forEach(function (r) {
        if (/^(scoop|plop|fall|doit|bend|shake|ghost|gliss)$/.test(r)) { jazz(r, q, z); return; } var U = q.dir < 0 ? "D" : "U", side = q.dir < 0 ? 1 : -1; if (/staccato|tenuto|accent/.test(r)) { if (nx > 0 && nx < 4 && nx % 1 === 0) nx += side * 0.5; d.push(["g", r + U, cx - gw(r + U) / 2, nx, 1]); nx += side * (r === "accent" ? 1.3 : 0.9); see(nx); if (side < 0) up = Math.min(up, nx); return; }
        if (r === "breath") { d.push(["g", "breath", q.x + 2.2, -0.3, 1]); see(-1.5); return; } var g = r === "marcato" || r === "fermata" ? r + "U" : r; d.push(["g", g, cx - gw(g) / 2, up, 1]); up -= G[g][4] / 250 + 0.4; see(up); });
    });
    // Jazz: slides are curved lines before and after the head, a shake is a wave above, a ghost note stands in parentheses.
    function jazz(r, q, z) {
      var top = q.ys[q.ys.length - 1], L = q.x - 0.25 - q.left, X = q.x + q.w + q.right + 0.2 + (z.d ? 0.2 + 0.55 * z.d : 0), line = function (pts) { for (var i = 1; i < pts.length; i++) d.push(["l", pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], 0.16]); }, bow = function (x1, y1, x2, y2, h) { var p = []; for (var i = 0; i <= 6; i++) { var f = i / 6; p.push([x1 + (x2 - x1) * f, y1 + (y2 - y1) * f + h * 4 * f * (1 - f)]); } line(p); see(Math.min(y1, y2) - 0.4, Math.max(y1, y2) + 0.4); };
      if (r === "ghost") { q.ys.forEach(function (y) { d.push(["t", q.x - 0.42 - q.left, y + 0.6, "(", 2.2, "r", "c"]); d.push(["t", q.x + q.w + q.right + 0.42, y + 0.6, ")", 2.2, "r", "c"]); }); return; }
      if (r === "shake" || r === "bend") { var y = Math.min(-0.8, q.y0 - 0.8), p = []; if (r === "bend") { bow(q.x - 0.3, y, q.x + q.w + 0.3, y, 0.5); return; } for (var i = 0; i <= 8; i++) p.push([q.x - 0.4 + i * 0.32, y + (i % 2 ? -0.28 : 0.28)]); line(p); see(y - 0.6); return; }
      q.ys.forEach(function (y) { if (r === "scoop") bow(L - 1, y + 1.1, L, y + 0.15, 0.3); else if (r === "plop") bow(L - 1, y - 1.3, L, y - 0.15, -0.3); else if (r === "fall") bow(X, y + 0.1, X + 1.2, y + 1.8, -0.35); else if (r === "doit") bow(X, y - 0.1, X + 1.2, y - 1.7, 0.35); });
      if (r === "gliss") { var next = l[info.indexOf(q) + 1], n2 = info[info.indexOf(q) + 1]; if (next && next.n.length && n2) d.push(["l", X + 0.1, top, n2.x - 0.3, Y(next.n[next.n.length - 1]), 0.16]); else d.push(["l", X + 0.1, top, X + 1.3, top - 0.6, 0.16]); }
    }
    // Tuplets: the number, with a bracket when no beam shows it. One inside another stands nearer to the notes.
    for (var j = 0; j < l.length; j++) { var g = M.group(l, j); if (!g) continue; var deep = false; for (var e = g[0]; e <= g[1]; e++) { var h = M.inner(l, e); if (h) { deep = true; tuplet(h, l[e].q, 0); e = h[1]; } } tuplet(g, l[j].r, deep ? 1.9 : 0); j = g[1]; }
    function tuplet(g, ratio, out) {
      var A = info[g[0]], Z = info[g[1]], some = info.slice(g[0], g[1] + 1), dn = (info.slice.apply(info, out ? [0] : [g[0], g[1] + 1]).filter(function (q) { return q.item.n.length; })[0] || A).dir > 0; if (two) dn = v === 1; ratio = ratio || [3, 2]; var beam1 = !out && bs.some(function (b) { return b[0] === g[0] && b[b.length - 1] === g[1]; }), ty = dn ? Math.max.apply(null, some.map(function (q) { return q.y1; })) + 1 : Math.min.apply(null, some.map(function (q) { return q.y0; })) - 0.9, X1 = A.x - 0.1, X2 = Z.x + 1.3, cx = (X1 + X2) / 2; if (dn) ty = Math.max(ty, 5) + out; else ty = Math.min(ty, -1) - out;
      var text = String(ratio[0]) + (M.NORMAL[ratio[0]] === ratio[1] ? "" : ":" + ratio[1]), wide = text.split("").reduce(function (a, c) { return a + (c === ":" ? 0.5 : 1.15); }, 0), X = cx - wide / 2; text.split("").forEach(function (c) { d.push(["g", c === ":" ? "tcolon" : "t" + c, X, ty + 0.6, 0.9]); X += c === ":" ? 0.5 : 1.15; });
      if (!beam1) { var gap = wide / 2 + 0.35; if (cx - gap > X1) { d.push(["l", X1, ty, cx - gap, ty, 0.12]); d.push(["l", cx + gap, ty, X2, ty, 0.12]); } d.push(["l", X1, ty, X1, ty + (dn ? -0.7 : 0.7), 0.12]); d.push(["l", X2, ty, X2, ty + (dn ? -0.7 : 0.7), 0.12]); } see(ty - 0.8, ty + 0.8);
    }
    // Grace notes: small, with their stems up, in front of the note. A quick one alone has a stroke through it.
    function grace(z, X, key) {
      var a = m.acc[st], n = z.g.n, gx = X - graceW(z, a, key) + 0.1, at = [], top = Infinity; n.forEach(function (q, i) { var y = Y(q), acc = a[key + ".g" + i]; if (acc) { d.push(["g", { "-2": "dflat", "-1": "flat", 0: "natural", 1: "sharp", 2: "dsharp" }[q.a], gx, y, 0.6]); gx += 0.7; } d.push(["g", headOf(q, 48), gx, y, 0.62]); if (!thin) { for (var u = -1; u >= y - 0.01; u--) d.push(["l", gx - 0.25, u, gx + 0.95, u, 0.12]); for (u = 5; u <= y + 0.01; u++) d.push(["l", gx - 0.25, u, gx + 0.95, u, 0.12]); } at.push([gx + gw(headOf(q, 48)) * 0.62 - 0.05, y]); top = Math.min(top, y - 2.3); see(y - 2.6, y + 0.6); gx += 1.05; });
      at.forEach(function (q) { d.push(["l", q[0], q[1], q[0], top, 0.1]); }); var A = at[0], Z = at[at.length - 1]; if (n.length === 1) { d.push(["g", "f8U", A[0] - 0.04, top, 0.6]); if (z.g.k === "a") d.push(["l", A[0] - 0.7, top + 1.6, A[0] + 0.9, top + 0.4, 0.12]); } else [0, 0.5].slice(0, z.g.k === "a" ? 2 : 1).forEach(function (o) { d.push(["p", [[A[0] - 0.05, top + o], [Z[0] + 0.05, top + o], [Z[0] + 0.05, top + o + 0.32], [A[0] - 0.05, top + o + 0.32]]]); });
    }
  }
  var right = x, start = s.left + s.head - 0.8;
  // Ties and slurs
  put.forEach(function (l, v) {
    var o = S0[v], curve = function (x1, y1, x2, y2, dir, h) { d.push(["c", x1, y1, x1 + (x2 - x1) * 0.25, y1 + dir * h, x1 + (x2 - x1) * 0.75, y2 + dir * h, x2, y2, 0.22]); see(Math.min(y1, y2) - (dir < 0 ? h * 0.8 : 0), Math.max(y1, y2) + (dir > 0 ? h * 0.8 : 0)); };
    if (o.ties && l[0] && l[0].ys) l[0].item.n.forEach(function (n, a) { if (o.ties[M.midi(n)]) curve(start, l[0].ys[a] + 0.4, l[0].x - 0.15, l[0].ys[a] + 0.4, 1, 0.6); }); o.ties = null; var open = o.slur ? { x: start, from: 0 } : null;
    l.forEach(function (q, j) {
      if (q.ys) { var next = l[j + 1], ties = null; q.item.n.forEach(function (n, a) { if (!n.l) return; var many = q.ys.length, dir = many > 1 ? (a >= many / 2 ? -1 : 1) : -q.dir, y = q.ys[a] + dir * 0.55; if (next) curve(q.x + q.w + 0.1 + (q.item.d ? 0.8 : 0), y, next.x - 0.15, y, dir, Math.min(1.2, 0.5 + (next.x - q.x) * 0.04)); else { curve(q.x + q.w + 0.1, y, right - 0.3, y, dir, 0.6); (ties = ties || {})[M.midi(n)] = 1; } }); if (ties) o.ties = ties; }
      if (q.item.se && open) { slur(open, j, true); open = null; o.slur = false; } if (q.item.ss) { open = { from: j }; o.slur = true; }
    });
    if (open && l.length) slur(open, l.length - 1, false);
    function slur(a, j, ends) { var part = l.slice(a.from, j + 1).filter(function (q) { return q.ys; }); if (!part.length) return; var two = put[1].length && put[0].length && put[1].some(function (q) { return q.ys; }), down = part.filter(function (q) { return q.dir > 0; }).length, dir = two ? (v ? 1 : -1) : down * 2 >= part.length ? -1 : 1, E = function (q) { return dir < 0 ? Math.min(q.ys[q.ys.length - 1] - 1, q.dir < 0 ? q.y0 - 0.4 : 9) : Math.max(q.ys[0] + 1, q.dir > 0 ? q.y1 + 0.4 : -9); }, A = part[0], Z = part[part.length - 1], x1 = a.x !== undefined ? a.x : A.x + 0.6, x2 = ends ? Z.x + 0.6 : right - 0.3, y1 = E(A), y2 = E(Z), h = Math.min(3.2, 0.9 + (x2 - x1) * 0.07); part.forEach(function (q) { var f = (q.x + 0.6 - x1) / Math.max(1, x2 - x1); if (f < 0.08 || f > 0.92) return; var need = dir * (E(q) - (y1 + (y2 - y1) * f)) / (3 * f * (1 - f)) + 0.3; h = Math.max(h, Math.min(need, 8)); }); curve(x1, y1, x2, y2, dir, h); }
  });
  // Below: dynamics and hairpins, then the words that are sung
  var all = put[0].concat(put[1]), dy = Math.max(6.6, lo + 1.7), used = false, hair = function (x1, x2, way, a, b) { used = true; var o1 = way === "<" ? a : 1 - a, o2 = way === "<" ? b : 1 - b; [-1, 1].forEach(function (g) { d.push(["l", x1, dy - 0.5 + g * 0.6 * o1, x2, dy - 0.5 + g * 0.6 * o2, 0.14]); }); };
  put.forEach(function (l, v) { var o = S0[v], from = o.hair ? start : null; l.forEach(function (q) { if (q.item.dy) { used = true; var X = q.x - 0.2; q.item.dy.split("").forEach(function (ch) { d.push(["g", "dyn" + ch, X, dy, 1]); X += G["dyn" + ch][0] / 250; }); q.after = X + 0.4; } if (q.item.hs) { o.hair = q.item.hs; from = Math.max(q.x, q.after || 0); } if (q.item.he && o.hair) { hair(from, q.x + 1.2, o.hair, from === start ? 0.4 : 0, 1); o.hair = null; } }); if (o.hair && from !== null) hair(from, right - 0.5, o.hair, from === start ? 0.4 : 0, 0.6); });
  var ly = lo + 2.6; if (used) { see(0, dy + 0.8); ly = Math.max(ly, dy + 2.8); }
  var sk = all.filter(function (q) { return q.item.sk; }); if (sk.length) { sk.forEach(function (q) { d.push(["t", q.x + 0.6, ly - 0.4, q.item.sk, 1.7, "r", "c"]); }); see(0, ly + 0.2); ly += 2.1; }
  if (c.verses[st]) { for (var n = 0; n < c.verses[st]; n++) { var before = null, yy = ly + n * 2.5; all.slice().sort(function (a, b) { return a.x - b.x; }).forEach(function (q) { var w = q.item.ly && q.item.ly[n]; if (!w) return; var t = w.replace(/-$/, ""), X = q.x + 0.6, half = textWidth(t, LETTERS) / 2; d.push(["t", X, yy, t, LETTERS, "r", "c"]); if (before && before.dash) d.push(["t", (before.x + X - half) / 2, yy, "-", LETTERS, "r", "c"]); before = { x: X + half, dash: /-$/.test(w) }; }); } see(0, ly + (c.verses[st] - 1) * 2.5 + 0.8); ly += c.verses[st] * 2.5; }
  var fn = all.filter(function (q) { return q.item.fn; }); if (fn.length) { fn.forEach(function (q) { d.push(["t", q.x + 0.6, ly, q.item.fn, LETTERS, "r", "c"]); }); see(0, ly + 0.8); }
  // Above: words, chord symbols, then what is for everybody
  var row = function (f, size, style, gap) { var any = all.filter(function (q) { return q.item[f]; }); if (!any.length) return; var yy = hi - gap; any.forEach(function (q) { d.push(["t", q.x, yy, q.item[f], size, style, "l"]); }); see(yy - size * 0.75); }; row("tx", 2.1, "i", 0.5); row("ch", 2.3, "b", 0.6);
  if (top) {
    var yv = hi - 1, anyV = false; over.forEach(function (o, n) { var B = W.bars[o[0]]; if (!B.v) return; anyV = true; var a = o[1] + 0.3, b = o[2] - 0.3, first = n === 0 || over[n - 1] && W.bars[over[n - 1][0]].v !== B.v; d.push(["l", a, yv - 1.6, b, yv - 1.6, 0.14]); if (first) { d.push(["l", a, yv - 1.6, a, yv, 0.14]); d.push(["t", a + 0.4, yv - 0.2, B.v + ".", 1.6, "r", "l"]); } }); if (anyV) see(yv - 1.8);
    var yt = hi - 0.9, anyT = false; over.forEach(function (o) {
      var B = W.bars[o[0]], X = o[1] + 0.2, tempo = B.tp || (o[0] === 0 && c.first ? c.bpm : 0), nav = B.nav || []; if (B.rm) { var w = textWidth(B.rm, 2.4, "b") + 1; d.push(["t", X + w / 2, yt, B.rm, 2.4, "b", "c"]); [[0, 0.6, w, 0.6], [w, 0.6, w, -2.1], [w, -2.1, 0, -2.1], [0, -2.1, 0, 0.6]].forEach(function (z) { d.push(["l", X + z[0], yt + z[1], X + z[2], yt + z[3], 0.14]); }); X += w + 1; anyT = true; }
      if (B.tt) { d.push(["t", X, yt, B.tt, 2.3, "b", "l"]); X += textWidth(B.tt, 2.3, "b") + 1; anyT = true; } if (tempo) { X += noteSign(d, (B.tp ? B.tu : c.tu) || M.beatOf(I[o[0]].m), X, yt); d.push(["t", X, yt, "= " + tempo, 2, "r", "l"]); X += textWidth("= " + tempo, 2) + 1; anyT = true; } if (B.mm) { X += noteSign(d, B.mm[0], X, yt); d.push(["t", X, yt, "=", 2, "r", "l"]); X += 1.7; X += noteSign(d, B.mm[1], X, yt) + 1; anyT = true; } if (B.ra) { d.push(["t", X, yt, B.ra[2] === "a" ? "accel." : "rit.", 2.1, "i", "l"]); X += 4; anyT = true; }
      if (nav.indexOf("segno") >= 0) { d.push(["g", "segno", o[1], yt, 0.8]); anyT = true; } if (nav.indexOf("coda") >= 0) { d.push(["g", "coda", o[1], yt - 0.6, 0.7]); anyT = true; } var words = nav.map(function (j) { return { tocoda: "To Coda", fine: "Fine", dc: "D.C.", dcf: "D.C. al Fine", dcc: "D.C. al Coda", ds: "D.S.", dsf: "D.S. al Fine", dsc: "D.S. al Coda" }[j]; }).filter(Boolean).join(", "); if (words) { d.push(["t", o[2] - 0.3, yt, words, 2.1, "i", "r"]); anyT = true; }
    }); if (anyT) see(yt - 3); if (c.numbers !== false && s.from) { d.push(["t", s.left, Math.min(-1.9, yt), String(s.from + 1), 1.6, "r", "l"]); see(-3.2); }
  }
  for (var g = thin ? 2 : 0; g < (thin ? 3 : 5); g++) d.unshift(["l", s.left, g, right, g, 0.13]); d.push(["l", s.left, thin ? 1 : 0, s.left, thin ? 3 : 4, c.list.length > 1 ? 0.16 : 0.001]); return { d: d, top: hi - 0.6, bottom: lo + 0.6, right: right, lines: lines };
}

// ---- Pages for printing
var PAPER = { letter: [612, 792], a4: [595.28, 841.89] };
function pages(S, o) {
  o = o || {}; var P = PAPER[o.paper] || PAPER.letter, n = (o.staves || S.staves).length, sp = o.size || (n > 16 ? 2.7 : n > 10 ? 3.3 : n > 6 ? 4 : 4.9), W = P[0] / sp, H = P[1] / sp, edge = 40 / sp, sys = layout(S, { staves: o.staves, width: W - 2 * edge, first: true, written: o.written }), out = [], page = null, y = 0;
  var start = function () { page = { w: W, h: H, sp: sp, d: [] }; out.push(page); y = edge; if (out.length === 1) { var big = 24 / sp, mid = 12 / sp; if (S.title) { y += big * 0.8; page.d.push(["t", W / 2, y, S.title, Math.min(big, big * (W - 2 * edge) / Math.max(1, textWidth(S.title, big, "b"))), "b", "c"]); y += mid * 0.5; } if (o.part || S.composer) { y += mid; if (o.part) page.d.push(["t", edge, y, o.part, mid, "r", "l"]); if (S.composer) page.d.push(["t", W - edge, y, S.composer, mid, "r", "r"]); } y += 3; } else { page.d.push(["t", W / 2, edge * 0.7, (S.title ? S.title + ", " : "") + "page " + out.length, 9 / sp, "r", "c"]); y += 2; } };
  start(); var group = []; var finish = function (last) { var free = H - edge - y, gap = last ? 0 : group.length > 1 ? Math.min(6, free / (group.length - 1)) : 0; group.forEach(function (g, i) { g.s.d.forEach(function (e) { page.d.push(across(move(e, g.y + gap * i), edge)); }); }); group = []; };
  sys.forEach(function (s) { if (y + s.height > H - edge && group.length) { finish(false); start(); } group.push({ s: s, y: y }); y += s.height + 2.5; }); y -= 2.5; finish(true); return out;
}
function across(e, x) { e = e.slice(); if (e[0] === "t") e[1] += x; else if (e[0] === "g") e[2] += x; else if (e[0] === "l") { e[1] += x; e[3] += x; } else if (e[0] === "p") e[1] = e[1].map(function (q) { return [q[0] + x, q[1]]; }); else for (var i = 1; i < 9; i += 2) e[i] += x; return e; }
// A small picture for the screen: some bars around the place where you are, and the staves near it.
function picture(S, p, width) {
  var from = Math.max(0, p.bar - p.bar % 2), n = S.staves.length, s0 = Math.max(0, Math.min(p.st - (S.staves[p.st].second ? 1 : 0), n - 4)), s1 = Math.min(n, s0 + 4), C = { title: "", tempo: S.tempo, tu: S.tu, staves: S.staves.slice(s0, s1).map(function (s, i) { var c = Object.assign({}, s, { bars: s.bars.slice(from, from + 4) }); if (s.tm) { c.tm = s.tm.slice(from, from + 4); if (c.tm[0]) c.tm[0] = Object.assign({}, c.tm[0], { a: M.info(S, s0 + i)[from].at || 0 }); } return c; }), bars: S.bars.slice(from, from + 4).map(function (b) { return Object.assign({}, b); }) }, I = M.info(S)[from]; C.bars[0].k = I.k; if (!C.bars[0].m) { C.bars[0].m = I.m; }
  C.staves[C.staves.length - 1].brace = false; var spots = [], s = layout(C, { width: width, one: true, written: false, first: from === 0, spots: spots, numbers: false, loose: true })[0], me = spots.filter(function (q) { return q[0] === p.bar - from && q[1] === p.st - s0 && q[2] === p.v + "." + p.i; })[0], bar = spots.filter(function (q) { return q[0] === p.bar - from && q[1] === p.st - s0 && q[2] === "bar"; })[0], y = s.tops[p.st - s0], mark = null;
  if (me) mark = [me[3] - 0.5, y - 1.5, 2.2, 7]; else if (bar) mark = [bar[3] + 0.4, y - 1, bar[4] - bar[3] - 0.8, 6]; return { d: s.d, w: width, h: s.height + 1.5, mark: mark, bars: [from + 1, from + s.to] };
}

// ---- Drawing the list. pen: move, line, curve, close, fill, stroke(width), text(x, y, text, size, style, align)
var parsed = {}; function outline(n) { return parsed[n] || (parsed[n] = G[n][5].match(/[MLCZ][^MLCZ]*/g).map(function (c) { return [c[0], c.length > 1 ? c.slice(1).trim().split(" ").map(Number) : []]; })); }
function draw(list, pen) {
  list.forEach(function (e) {
    if (e[0] === "g") { var k = e[4] / 250, X = e[2], Y = e[3]; outline(e[1]).forEach(function (c) { var a = c[1]; if (c[0] === "M") pen.move(X + a[0] * k, Y - a[1] * k); else if (c[0] === "L") pen.line(X + a[0] * k, Y - a[1] * k); else if (c[0] === "C") pen.curve(X + a[0] * k, Y - a[1] * k, X + a[2] * k, Y - a[3] * k, X + a[4] * k, Y - a[5] * k); else pen.close(); }); pen.fill(); }
    else if (e[0] === "l") { pen.move(e[1], e[2]); pen.line(e[3], e[4]); pen.stroke(e[5]); } else if (e[0] === "p") { e[1].forEach(function (q, i) { if (i) pen.line(q[0], q[1]); else pen.move(q[0], q[1]); }); pen.close(); pen.fill(); }
    else if (e[0] === "c") { var h = e[9] * (e[4] < e[2] ? -1 : 1); pen.move(e[1], e[2]); pen.curve(e[3], e[4], e[5], e[6], e[7], e[8]); pen.curve(e[5], e[6] + h, e[3], e[4] + h, e[1], e[2]); pen.close(); pen.fill(); } else pen.text(e[1], e[2], e[3], e[4], e[5], e[6]);
  });
}
// ---- A PDF file, written by hand: every sign is a shape, so it looks the same everywhere.
var WIN = { "\u2018": 145, "\u2019": 146, "\u201c": 147, "\u201d": 148, "\u2013": 150, "\u2014": 151, "\u2026": 133, "\u2022": 149, "\u0152": 140, "\u0153": 156, "\u0160": 138, "\u0161": 154, "\u017d": 142, "\u017e": 158, "\u0178": 159, "\u20ac": 128 };
var letters = function (t) { return t.split("").map(function (c) { var n = c.charCodeAt(0); return WIN[c] || (n < 256 && (n < 127 || n > 159) ? n : 63); }); };
function pdf(S, o) {
  var ps = pages(S, o), obj = [], str = function (t) { return "(" + letters(t).map(function (n) { return n === 40 || n === 41 || n === 92 ? "\\" + String.fromCharCode(n) : String.fromCharCode(n); }).join("") + ")"; }, f = function (n) { return String(Math.round(n * 1000) / 1000); };
  obj[1] = "<< /Type /Catalog /Pages 2 0 R /Lang (en-US) /ViewerPreferences << /DisplayDocTitle true >> >>"; ["Times-Roman", "Times-Bold", "Times-Italic"].forEach(function (n, i) { obj[5 + i] = "<< /Type /Font /Subtype /Type1 /BaseFont /" + n + " /Encoding /WinAnsiEncoding >>"; }); obj[3] = "<< /Font << /F0 5 0 R /F1 6 0 R /F2 7 0 R >> >>"; obj[4] = "<< /Title " + str(S.title || "Score") + " /Author " + str(S.composer || "") + " /Creator (Score by Ear) >>";
  var kids = []; ps.forEach(function (p) {
    var out = [f(p.sp) + " 0 0 " + f(-p.sp) + " 0 " + f(p.h * p.sp) + " cm"], cur = ""; draw(p.d, { move: function (x, y) { cur += f(x) + " " + f(y) + " m "; }, line: function (x, y) { cur += f(x) + " " + f(y) + " l "; }, curve: function (a, b, c, d, e, g) { cur += [a, b, c, d, e, g].map(f).join(" ") + " c "; }, close: function () { cur += "h "; }, fill: function () { out.push(cur + "f"); cur = ""; }, stroke: function (w) { out.push(f(w) + " w " + cur + "S"); cur = ""; }, text: function (x, y, t, size, style, al) { var w = textWidth(t, size, style); out.push("BT /F" + (style === "b" ? 1 : style === "i" ? 2 : 0) + " " + f(size) + " Tf 1 0 0 -1 " + f(x - (al === "c" ? w / 2 : al === "r" ? w : 0)) + " " + f(y) + " Tm " + str(t) + " Tj ET"); } });
    var body = out.join("\n"), n = obj.length; obj[n] = "<< /Length " + body.length + " >>\nstream\n" + body + "\nendstream"; obj[n + 1] = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + f(p.w * p.sp) + " " + f(p.h * p.sp) + "] /Resources 3 0 R /Contents " + n + " 0 R >>"; kids.push(n + 1); });
  obj[2] = "<< /Type /Pages /Count " + kids.length + " /Kids [" + kids.map(function (k) { return k + " 0 R"; }).join(" ") + "] >>";
  var file = "%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n", at = []; for (var i = 1; i < obj.length; i++) { at[i] = file.length; file += i + " 0 obj\n" + obj[i] + "\nendobj\n"; } var x = file.length; file += "xref\n0 " + obj.length + "\n0000000000 65535 f \n"; for (i = 1; i < obj.length; i++) file += ("0000000000" + at[i]).slice(-10) + " 00000 n \n"; file += "trailer\n<< /Size " + obj.length + " /Root 1 0 R /Info 4 0 R >>\nstartxref\n" + x + "\n%%EOF\n";
  var bytes = new Uint8Array(file.length); for (i = 0; i < file.length; i++) bytes[i] = file.charCodeAt(i); bytes.pages = ps.length; return bytes;
}
return { layout: layout, pages: pages, picture: picture, draw: draw, pdf: pdf, textWidth: textWidth };
})();
if (typeof module !== "undefined") module.exports = SBE;
