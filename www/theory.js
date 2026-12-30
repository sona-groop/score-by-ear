// SPDX-License-Identifier: AGPL-3.0-or-later
// Score by Ear: music theory. Names intervals and chords, finds the harmony of a score and its key, checks how voices
// move together, and knows scales, chords and tone rows. Copyright (C) 2026 Carol and Josh (jhdrummer3).
var SBT = (function () {
"use strict";
var M = typeof SBM !== "undefined" ? SBM : require("./music.js"), mod = M.mod, midi = M.midi;
var pitched = function (S, st) { return !M.INST[S.staves[st].inst].drum; }, low = function (a, b) { return M.pos(a) - M.pos(b) || midi(a) - midi(b); };

// ---- Intervals
var SIZE = ["unison", "second", "third", "fourth", "fifth", "sixth", "seventh", "octave", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "double octave"];
function interval(a, b) {
  if (low(a, b) > 0) { var c = a; a = b; b = c; } var n = M.pos(b) - M.pos(a), h = midi(b) - midi(a), w = n % 7, d = h - M.SEMI[w] - 12 * Math.floor(n / 7), whole = w === 0 || w === 3 || w === 4, q = whole ? { "-2": "doubly diminished", "-1": "diminished", 0: "perfect", 1: "augmented", 2: "doubly augmented" }[d] : { "-3": "doubly diminished", "-2": "diminished", "-1": "minor", 0: "major", 1: "augmented", 2: "doubly augmented" }[d];
  if (!q) return h + (h === 1 ? " half step" : " half steps"); var far = n > 14 ? Math.floor((n - 1) / 7) : 0, name = SIZE[n - 7 * far]; if (q === "perfect" && w === 0) q = ""; return (q ? q + " " : "") + name + (far ? " and " + far + (far > 1 ? " octaves" : " octave") : "");
}

// ---- Chords: [symbol, name, family, notes above the root as [half steps, steps]]. M major, m minor, d diminished, h half diminished, a augmented, s suspended
var K = [["", "major", "M", "0 4 7"], ["m", "minor", "m", "0 3 7"], ["dim", "diminished", "d", "0 3 6"], ["aug", "augmented", "a", "0 4 8"], ["sus4", "suspended fourth", "s", "0 5 7"], ["sus2", "suspended second", "s", "0 2 7"],
  ["7", "seventh", "M", "0 4 7 10"], ["maj7", "major seventh", "M", "0 4 7 11"], ["m7", "minor seventh", "m", "0 3 7 10"], ["m7b5", "half diminished seventh", "h", "0 3 6 10"], ["dim7", "diminished seventh", "d", "0 3 6 9"], ["mMaj7", "minor, major seventh", "m", "0 3 7 11"], ["7#5", "augmented seventh", "a", "0 4 8 10"], ["maj7#5", "augmented, major seventh", "a", "0 4 8 11"], ["7b5", "seventh, flat fifth", "M", "0 4 6 10"], ["7sus4", "seventh, suspended fourth", "s", "0 5 7 10"],
  ["6", "sixth", "M", "0 4 7 9"], ["m6", "minor sixth", "m", "0 3 7 9"], ["6/9", "six nine", "M", "0 4 7 9 2"], ["m6/9", "minor six nine", "m", "0 3 7 9 2"], ["add9", "added ninth", "M", "0 4 7 2"], ["madd9", "minor, added ninth", "m", "0 3 7 2"], ["9", "ninth", "M", "0 4 7 10 2"], ["maj9", "major ninth", "M", "0 4 7 11 2"], ["m9", "minor ninth", "m", "0 3 7 10 2"], ["7b9", "seventh, flat ninth", "M", "0 4 7 10 1"], ["7#9", "seventh, sharp ninth", "M", "0 4 7 10 3"], ["9sus4", "ninth, suspended fourth", "s", "0 5 7 10 2"], ["7#11", "seventh, sharp eleventh", "M", "0 4 7 10 6"], ["maj7#11", "major seventh, sharp eleventh", "M", "0 4 7 11 6"],
  ["11", "eleventh", "M", "0 4 7 10 2 5"], ["m11", "minor eleventh", "m", "0 3 7 10 2 5"], ["9#11", "ninth, sharp eleventh", "M", "0 4 7 10 2 6"], ["maj9#11", "major ninth, sharp eleventh", "M", "0 4 7 11 2 6"], ["13", "thirteenth", "M", "0 4 7 10 2 9"], ["maj13", "major thirteenth", "M", "0 4 7 11 2 9"], ["m13", "minor thirteenth", "m", "0 3 7 10 2 9"], ["7b13", "seventh, flat thirteenth", "M", "0 4 7 10 8"], ["5", "power chord, only a fifth", "s", "0 7"],
  ["7#5#9", "altered seventh, sharp fifth and sharp ninth", "a", "0 4 8 10 3"], ["7#5b9", "altered seventh, sharp fifth and flat ninth", "a", "0 4 8 10 1"], ["7b5#9", "altered seventh, flat fifth and sharp ninth", "M", "0 4 6 10 3"], ["7b5b9", "altered seventh, flat fifth and flat ninth", "M", "0 4 6 10 1"], ["7b9b13", "seventh, flat ninth and flat thirteenth", "M", "0 4 7 10 1 8"], ["7b9#11", "seventh, flat ninth and sharp eleventh", "M", "0 4 7 10 1 6"], ["13b9", "thirteenth, flat ninth", "M", "0 4 7 10 1 9"], ["13#11", "thirteenth, sharp eleventh", "M", "0 4 7 10 2 6 9"], ["m9b5", "half diminished ninth", "h", "0 3 6 10 2"], ["mMaj9", "minor, major ninth", "m", "0 3 7 11 2"], ["13sus4", "thirteenth, suspended fourth", "s", "0 5 7 10 2 9"], ["7b9sus4", "seventh, flat ninth, suspended fourth", "s", "0 5 7 10 1"]
].map(function (x) { var n = x[3].split(" ").map(Number), step = { 0: 0, 1: 1, 2: 1, 3: 2, 4: 2, 5: 3, 6: 4, 7: 4, 8: 4, 9: 5, 10: 6, 11: 6 }; return { sym: x[0], name: x[1], fam: x[2], pcs: n, steps: n.map(function (h) { return h === 3 && n.indexOf(4) >= 0 ? 1 : h === 6 && n.indexOf(7) >= 0 ? 3 : h === 8 && n.indexOf(7) >= 0 ? 5 : h === 9 && x[0] === "dim7" ? 6 : step[h]; }) }; });
var ALIAS = { maj: "", M: "", min: "m", "-": "m", "+": "aug", o: "dim", "\u00b0": "dim", o7: "dim7", "\u00b07": "dim7", "\u00f8": "m7b5", "\u00f87": "m7b5", sus: "sus4", "7sus": "7sus4", M7: "maj7", "maj7": "maj7", min7: "m7", "-7": "m7", "7+": "7#5", aug7: "7#5", "+7": "7#5", "69": "6/9", "9sus": "9sus4", m7b5: "m7b5", mmaj7: "mMaj7", "m(maj7)": "mMaj7", dom7: "7", add2: "add9", "2": "add9", "7alt": "7#5#9", alt: "7#5#9", "7#9#5": "7#5#9", "7b9#5": "7#5b9", "13sus": "13sus4", "7b9sus": "7b9sus4", ma7: "maj7", ma9: "maj9", mi7: "m7", "\u0394": "maj7", "\u03947": "maj7", "-7b5": "m7b5", "-9": "m9", "-6": "m6", min9: "m9", "9b5": "9#11" };
var BY = {}; K.forEach(function (k) { var key = k.pcs.slice().sort(function (a, b) { return a - b; }).join(","); if (!BY[key]) BY[key] = k; });
// Players often leave the fifth out of a chord with a seventh.
K.forEach(function (k) { if (k.pcs.length < 4 || k.pcs.indexOf(7) < 0 || (k.pcs.indexOf(10) < 0 && k.pcs.indexOf(11) < 0)) return; var key = k.pcs.filter(function (p) { return p !== 7; }).sort(function (a, b) { return a - b; }).join(","); if (!BY[key]) BY[key] = Object.assign({ thin: true }, k); });
// The chord that these notes make: { root, kind, inv (0 is with the root below), bass, name, sym, aug6 }, or null
function chord(ns) {
  if (!ns.length) return null; var bass = ns.reduce(function (a, b) { return midi(b) < midi(a) ? b : a; }), set = {}; ns.forEach(function (n) { set[mod(midi(n), 12)] = n; }); set[mod(midi(bass), 12)] = bass; var pcs = Object.keys(set).map(Number); if (pcs.length < 3) return null;
  var best = null; pcs.forEach(function (r) {
    var root = set[r], rel = pcs.map(function (p) { return mod(p - r, 12); }), k = BY[rel.slice().sort(function (a, b) { return a - b; }).join(",")]; if (!k || (k.thin && r !== mod(midi(bass), 12))) return;
    var wrong = pcs.filter(function (p) { return mod(set[p].s - root.s, 7) !== k.steps[k.pcs.indexOf(mod(p - r, 12))]; }).length, cost = wrong * 3 + (r === mod(midi(bass), 12) ? 0 : 2) + (k.fam === "s" ? 1.5 : 0) + k.pcs.length * 0.1; if (!best || cost < best.cost) best = { cost: cost, root: root, kind: k, wrong: wrong };
  });
  var six = null; pcs.forEach(function (p) { pcs.forEach(function (q) { if (mod(set[q].s - set[p].s, 7) === 5 && mod(q - p, 12) === 10) { var rest = pcs.filter(function (z) { return z !== p && z !== q; }).map(function (z) { return mod(z - p, 12); }).sort().join(","), n = { "4": "It", "4,7": "Ger", "4,6": "Fr" }[rest]; if (n) six = { kind: n, low: set[p] }; } }); });
  if (six) return { aug6: six.kind, low: six.low, root: six.low, bass: bass, inv: 0, name: { It: "Italian", Ger: "German", Fr: "French" }[six.kind] + " augmented sixth chord on " + M.noteName(six.low, false), sym: "", kind: { fam: "x", pcs: [] } };
  if (!best) return null; var gap = mod(midi(bass) - midi(best.root), 12), at = best.kind.steps[best.kind.pcs.indexOf(gap)], inv = !gap ? 0 : { 2: 1, 4: 2, 6: 3 }[at] || (at === 5 && best.kind.sym === "6" ? 3 : 4), nm = function (n) { return M.STEPS[n.s] + ["bb", "b", "", "#", "##"][n.a + 2]; };
  return { root: best.root, kind: best.kind, bass: bass, inv: inv, name: M.noteName(best.root, false) + " " + best.kind.name + (inv ? ", " + ["", "first inversion", "second inversion", "third inversion"][inv > 3 ? 0 : inv] + (inv > 3 ? "" : ", ") + "over " + M.noteName(bass, false) : ""), sym: nm(best.root) + best.kind.sym + (inv ? "/" + nm(bass) : "") };
}
// A chord symbol such as F#m7b5/A into { root, kind, bass }, or null
function parse(t) {
  var m = /^([A-G])(bb|b|##|#)?(.*?)(?:\/([A-G])(bb|b|##|#)?)?$/.exec(String(t).trim()); if (!m) return null; var al = function (x) { return !x ? 0 : x[0] === "#" ? x.length : -x.length; }, w = m[3].replace(/[()\s]/g, ""), sym = ALIAS[w] !== undefined ? ALIAS[w] : w, k = K.filter(function (x) { return x.sym === sym; })[0]; if (!k) return null;
  return { root: { s: M.STEPS.indexOf(m[1]), o: 4, a: al(m[2]) }, kind: k, bass: m[4] ? { s: M.STEPS.indexOf(m[4]), o: 4, a: al(m[5]) } : null };
}
// The notes of a chord, with its root at or under the place p on the staff
function spread(c, p) {
  var r = M.at(c.root.s + 7 * Math.floor((p - c.root.s) / 7), c.root.a), out = c.kind.pcs.map(function (h, i) { var up = i > 3 || (h < 3 && h > 0 && i > 2) || (i === 4) ? 1 : 0; if ((h === 1 || h === 2 || h === 6 && c.kind.steps[i] === 3 || h === 5 && i > 3 || h === 3 && c.kind.steps[i] === 1 || h === 9 && i > 3 || h === 8 && i > 3) && c.kind.fam !== "s" || i > 3) up = 1; else if (i < 4 && !(h === 2 && c.kind.fam !== "s")) up = 0; return M.shift(r, c.kind.steps[i] + 7 * up, h + 12 * up, 0); });
  if (c.bass) { var b = M.at(c.bass.s + 7 * Math.floor((M.pos(r) - 1 - c.bass.s) / 7), c.bass.a), same = out.filter(function (n) { return mod(midi(n), 12) === mod(midi(b), 12); })[0]; if (!same || same !== out[0]) out.unshift(b); } return out.sort(low);
}

// ---- Keys: degrees, solfege and Roman numerals
var DEG = ["tonic", "supertonic", "mediant", "subdominant", "dominant", "submediant", "leading tone"], NTH = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh"], SOL = [["do", "de", "di"], ["re", "ra", "ri"], ["mi", "me", "mai"], ["fa", "fe", "fi"], ["sol", "se", "si"], ["la", "le", "li"], ["ti", "te", "tai"]], NUM = ["I", "II", "III", "IV", "V", "VI", "VII"];
function degree(n, k) {
  if (k[1] === "none") return null; var t = M.tonic(k), d = mod(n.s - t.s, 7), h = mod(midi(n) - midi({ s: t.s, a: t.a, o: 0 }), 12), off = mod(h - M.SEMI[d] + 6, 12) - 6, own = n.a - M.keyAlter(k[0], n.s), sol = Math.abs(off) > 1 ? "" : SOL[d][off < 0 ? 1 : off > 0 ? 2 : 0], raised = k[1] === "minor" && d === 6 && own === 1;
  return { d: d, own: own, raised: raised, name: NTH[d] + " degree" + (own && !raised ? own > 0 ? ", raised" : ", lowered" : "") + ", " + (d === 6 && h !== 11 ? "subtonic" : DEG[d]), sol: sol };
}
// The triad that belongs to a degree of the key: M, m, d or a
function own(k, d) { var t = M.tonic(k), n = [0, 2, 4].map(function (x) { var p = t.s + d + x; return M.at(28 + p, M.keyAlter(k[0], mod(p, 7))); }), a = midi(n[1]) - midi(n[0]), b = midi(n[2]) - midi(n[0]); if (k[1] === "minor" && d === 4) return "M"; return b === 6 ? "d" : b === 8 ? "a" : a === 4 ? "M" : "m"; }
function roman(c, k) {
  if (!c || k[1] === "none") return ""; if (c.aug6) return c.aug6 + "6"; if (c.kind.fam === "s") return ""; var g = degree(c.root, k), sev = c.kind.pcs.indexOf(10) >= 0 || c.kind.pcs.indexOf(11) >= 0 || c.kind.sym === "dim7", six = /^m?6$/.test(c.kind.sym), fig = six ? "" : sev ? ["7", "65", "43", "42", "7"][c.inv] : ["", "6", "64", "", ""][c.inv], fam = c.kind.fam, maj = c.kind.pcs.indexOf(11) >= 0 && !c.inv ? "maj" : "";
  var write = function (d, f) { return (f === "M" || f === "a" ? NUM[d] : NUM[d].toLowerCase()) + (f === "d" ? "\u00b0" : f === "h" ? "\u00f8" : f === "a" ? "+" : ""); };
  var inKey = c.kind.pcs.every(function (h, i) { var n = M.shift(c.root, c.kind.steps[i], h, 0), e = degree(n, k); return !e.own || e.raised; });
  if (!inKey) {
    if (fam === "M" && !g.own && g.d === 1 && false) return ""; if (fam === "M" && c.kind.sym === "" && g.d === 1 && g.own === -1) return c.inv === 1 ? "N6" : "bII" + fig;
    // A dominant of another degree than the first
    if (fam === "M" && !maj) { var to = degree(M.shift(c.root, 3, 5, 0), k); if (!to.own && to.d && !(own(k, to.d) === "d") && (sev || !g.own)) return "V" + fig + "/" + write(to.d, own(k, to.d)); }
    if (fam === "d" || fam === "h") { var up = degree(M.shift(c.root, 1, 1, 0), k); if (!up.own && up.d && own(k, up.d) !== "d") return "vii" + (fam === "h" ? "\u00f8" : "\u00b0") + fig + "/" + write(up.d, own(k, up.d)); }
  }
  return (g.own && !g.raised ? g.own > 0 ? "#" : "b" : "") + write(g.d, fam) + maj + fig;
}

// ---- The harmony of a whole score, or of a part of it
function events(S) { var out = []; S.staves.forEach(function (s, st) { if (!pitched(S, st)) return; var I = M.info(S, st); s.bars.forEach(function (b, bar) { b.forEach(function (l, v) { var t = I[bar].t; l.forEach(function (x) { var e = t + M.dur(x) * I[bar].r; x.n.forEach(function (n, j) { out.push({ a: t, b: e, n: n, st: st, v: v, bar: bar, j: j, of: x.n.length }); }); t = e; }); }); }); }); return out.sort(function (a, b) { return a.a - b.a; }); }
function harmony(S, t0, t1) {
  var I = M.info(S), ev = events(S), out = [], from = 0; var some = function (a, b) { return ev.filter(function (e) { return e.a < b - 0.01 && e.b > a + 0.01; }); };
  I.forEach(function (J) {
    if (J.t >= t1 - 0.01 || J.t + J.len <= t0 + 0.01) return; var bar = from++; bar = I.indexOf(J); var all = some(J.t, J.t + J.len); if (!all.length) return; var beats = [], e = 0; M.groups(J.m).forEach(function (g) { beats.push([J.t + e, J.t + e + g]); e += g; }); beats = beats.filter(function (b) { return b[0] < J.t + J.len - 0.01; }); if (!beats.length) return; beats[beats.length - 1][1] = J.t + J.len;
    var over = function (l, a, b) { return l.filter(function (x) { return x.a < b - 0.01 && x.b > a + 0.01; }); }, notes = function (l) { return l.map(function (x) { return x.n; }); }, plainOne = function (c) { return c && (c.aug6 || c.kind.pcs.length < 5) ? c : null; };
    // Two notes, a third apart, with the root below: the fifth is left out.
    var two = function (ns) { var c = null, b = ns.reduce(function (p, q) { return midi(q) < midi(p) ? q : p; }), o = ns.filter(function (n) { return mod(midi(n) - midi(b), 12); }), h = o.length && mod(midi(o[0]) - midi(b), 12); if ((h === 3 || h === 4) && o.every(function (n) { return mod(midi(n) - midi(b), 12) === h; })) c = chord([b, o[0], M.shift(b, 4, 7, 0)]); return c; };
    var go = function (i, j) {   // beats i up to j
      var a = beats[i][0], b = beats[j - 1][1], l = over(all, a, b); if (!l.length) return; var c = plainOne(chord(notes(l))) || two(notes(l));
      if (!c && j - i === 1) { c = chord(notes(l.filter(function (x) { return x.a <= a + 0.01; }))) || chord(notes(l.filter(function (x) { return Math.min(b, x.b) - Math.max(a, x.a) >= (b - a) * 0.6; }))) || chord(notes(l)); }
      if (c) { out.push({ t: a, bar: bar, beat: i, ch: c, k: J.k }); return; } if (j - i > 1) { var half = Math.ceil((j - i) / 2); go(i, i + half); go(i + half, j); }
    }; go(0, beats.length);
  });
  out = out.filter(function (x, i) { var p = out[i - 1]; return !(p && x.ch.name === p.ch.name); }); out.forEach(function (x) { x.rn = roman(x.ch, x.k); }); return out;
}
function cadence(h) {
  var a = h[h.length - 2], b = h[h.length - 1], base = function (x) { return x && x.rn ? x.rn.replace(/(maj)?\d+$/, "") : ""; }; if (!b) return ""; var p = base(a), q = base(b); if (p === "V" || p === "vii\u00b0" || p === "vii\u00f8") { if (q === "I" || q === "i") return p === "V" && !a.ch.inv && !b.ch.inv ? "authentic cadence, from the dominant to the tonic" : "imperfect authentic cadence, from the dominant to the tonic"; if (q === "vi" || q === "VI") return "deceptive cadence, from the dominant to the sixth degree"; } if ((p === "IV" || p === "iv") && (q === "I" || q === "i")) return "plagal cadence, from the subdominant to the tonic"; if (q === "V") return "half cadence, on the dominant"; return "";
}
// Which key the notes fit best (after Krumhansl): the first three as [key, how well from 0 to 1]
var MA = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], MI = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
function keys(S, t0, t1) {
  var w = Array(12).fill(0); events(S).forEach(function (e) { if (e.a >= t0 - 0.01 && e.a < t1 - 0.01) w[mod(midi(e.n), 12)] += e.b - e.a; }); if (!w.some(Boolean)) return []; var fit = function (p, r) { var x = w.map(function (_a, i) { return w[(i + r) % 12]; }), mx = x.reduce(function (a, b) { return a + b; }) / 12, mp = p.reduce(function (a, b) { return a + b; }) / 12, a = 0, b = 0, c = 0; x.forEach(function (y, i) { a += (y - mx) * (p[i] - mp); b += (y - mx) * (y - mx); c += (p[i] - mp) * (p[i] - mp); }); return b ? a / Math.sqrt(b * c) : 0; }, out = [];
  for (var f = -5; f <= 6; f++) { out.push([[f, "major"], fit(MA, mod(f * 7, 12))]); out.push([[f, "minor"], fit(MI, mod(f * 7 + 9, 12))]); } return out.sort(function (a, b) { return b[1] - a[1]; }).slice(0, 3);
}
// How the voices move together: parallel fifths and octaves, voices that cross, hard leaps and notes out of reach.
function check(S) {
  var ev = events(S), times = [], out = [], open = {}, last = null, lastMel = {}; ev.forEach(function (e) { if (times[times.length - 1] !== e.a) times.push(e.a); }); var name = function (e) { return S.staves[e.st].name + (e.v ? ", second voice" : "") + (e.of > 1 ? ", note " + (e.j + 1) + " from below" : ""); }, active = [], next = 0;
  times.forEach(function (t) {
    active = active.filter(function (e) { return e.b > t + 0.01; }); while (next < ev.length && ev[next].a <= t + 0.01) active.push(ev[next++]); var now = {}; active.forEach(function (e) { now[e.st + "." + e.v + "." + e.of + "." + e.j] = e; }); var ks = Object.keys(now).slice(0, 14);
    if (last) for (var i = 0; i < ks.length; i++) for (var j = i + 1; j < ks.length; j++) {
      var a = now[ks[i]], b = now[ks[j]], c = last[ks[i]], d = last[ks[j]]; if (!c || !d) continue; var ma = midi(a.n) - midi(c.n), mb = midi(b.n) - midi(d.n), g0 = midi(c.n) - midi(d.n), g1 = midi(a.n) - midi(b.n), id = ks[i] + "/" + ks[j]; if (!ma && !mb) continue;
      var kind = ma * mb > 0 && g0 * g1 >= 0 ? (mod(g0, 12) === 7 && mod(g1, 12) === 7 && g0 > 0 || mod(-g0, 12) === 7 && mod(-g1, 12) === 7 && g0 < 0 ? "fifths" : mod(g0, 12) === 0 && mod(g1, 12) === 0 ? (g0 === 0 && g1 === 0 ? "unisons" : "octaves") : "") : ""; if (!kind) { delete open[id]; continue; }
      if (open[id] && open[id].kind === kind) { open[id].to = a.bar > b.bar ? a.bar : b.bar; continue; } out.push(open[id] = { kind: kind, what: "Parallel " + kind + ": " + name(c) + ", and " + name(d), bar: Math.min(c.bar, d.bar), to: Math.max(a.bar, b.bar), st: c.st, v: c.v, t: c.a });
    }
    for (i = 0; i < ks.length; i++) { a = now[ks[i]]; if (a.a < t - 0.01) continue; for (j = 0; j < ks.length; j++) { b = now[ks[j]]; if (a.of === 1 && b.of === 1 && a.st + 1 === b.st && !a.v && !b.v && !S.staves[a.st].brace && M.INST[S.staves[a.st].inst].group === M.INST[S.staves[b.st].inst].group && midi(a.n) < midi(b.n)) out.push({ kind: "cross", what: "Voices cross: " + S.staves[a.st].name + " is below " + S.staves[b.st].name, bar: a.bar, to: a.bar, st: a.st, v: 0, t: t }); }
      var old = lastMel[a.st + "." + a.v]; if (a.of === 1) { if (old && old.b > a.a - 0.01 && old !== a) { var w = interval(old.n, a.n); if (/augmented|diminished/.test(w) && !/unison/.test(w)) out.push({ kind: "leap", what: "A hard leap, " + w + ", in " + name(a), bar: a.bar, to: a.bar, st: a.st, v: a.v, t: a.a }); } lastMel[a.st + "." + a.v] = a; }
      var I = M.INST[S.staves[a.st].inst]; if (midi(a.n) < I.low || midi(a.n) > I.high) out.push({ kind: "reach", what: "Too " + (midi(a.n) < I.low ? "low" : "high") + " for " + S.staves[a.st].name + ": " + M.noteName(a.n), bar: a.bar, to: a.bar, st: a.st, v: a.v, t: a.a }); }
    last = now;
  }); return out.sort(function (a, b) { return a.t - b.t; });
}

// ---- Scales: [id, name, half steps and steps on the way up, and on the way down when it is another way]
var P = function (t) { return t.split(" ").map(function (x) { return x.split(".").map(Number); }); }, SCALES = [["major", "Major", "0.0 2.1 4.2 5.3 7.4 9.5 11.6"], ["minor", "Natural minor", "0.0 2.1 3.2 5.3 7.4 8.5 10.6"], ["harmonic", "Harmonic minor", "0.0 2.1 3.2 5.3 7.4 8.5 11.6"], ["melodic", "Melodic minor", "0.0 2.1 3.2 5.3 7.4 9.5 11.6", "0.0 2.1 3.2 5.3 7.4 8.5 10.6"], ["dorian", "Dorian", "0.0 2.1 3.2 5.3 7.4 9.5 10.6"], ["phrygian", "Phrygian", "0.0 1.1 3.2 5.3 7.4 8.5 10.6"], ["lydian", "Lydian", "0.0 2.1 4.2 6.3 7.4 9.5 11.6"], ["mixolydian", "Mixolydian", "0.0 2.1 4.2 5.3 7.4 9.5 10.6"], ["locrian", "Locrian", "0.0 1.1 3.2 5.3 6.4 8.5 10.6"], ["pentamajor", "Major pentatonic, five notes", "0.0 2.1 4.2 7.4 9.5"], ["pentaminor", "Minor pentatonic, five notes", "0.0 3.2 5.3 7.4 10.6"], ["blues", "Blues", "0.0 3.2 5.3 6.4 7.4 10.6"], ["whole", "Whole tone", "0.0 2.1 4.2 6.3 8.4 10.6"], ["octatonic", "Octatonic, whole step and half step", "0.0 2.1 3.2 5.3 6.4 8.5 9.5 11.6"], ["majorblues", "Major blues", "0.0 2.1 3.2 4.2 7.4 9.5"], ["bebopdom", "Bebop dominant, for seventh chords", "0.0 2.1 4.2 5.3 7.4 9.5 10.6 11.6"], ["bebopmajor", "Bebop major", "0.0 2.1 4.2 5.3 7.4 8.4 9.5 11.6"], ["bebopminor", "Bebop minor", "0.0 2.1 3.2 4.2 5.3 7.4 9.5 10.6"], ["lydiandom", "Lydian dominant, with a sharp fourth and flat seventh", "0.0 2.1 4.2 6.3 7.4 9.5 10.6"], ["altered", "Altered, seventh mode of melodic minor", "0.0 1.1 3.2 4.3 6.4 8.5 10.6"], ["halfwhole", "Half step and whole step, for flat ninth chords", "0.0 1.1 3.2 4.2 6.3 7.4 9.5 10.6"], ["locrian2", "Locrian with a natural second", "0.0 2.1 3.2 5.3 6.4 8.5 10.6"], ["phrygdom", "Phrygian dominant", "0.0 1.1 4.2 5.3 7.4 8.5 10.6"], ["chromatic", "Chromatic, all twelve", "0.0 1.0 2.1 3.1 4.2 5.3 6.3 7.4 8.4 9.5 10.5 11.6"]].map(function (x) { return { id: x[0], name: x[1], up: P(x[2]), down: P(x[3] || x[2]) }; });
function scale(id, from, octaves, way) { var s = SCALES.filter(function (x) { return x.id === id; })[0], run = function (l) { var o = []; for (var i = 0; i < octaves; i++) l.forEach(function (x) { o.push(M.shift(from, x[1] + 7 * i, x[0] + 12 * i, 0)); }); o.push(M.shift(from, 7 * octaves, 12 * octaves, 0)); return o; }, up = run(s.up), down = run(s.down).reverse(); return way === "down" ? down : way === "both" ? up.concat(down.slice(1)) : up; }

// ---- Sets of notes without a key
function normal(pcs) { var s = pcs.slice().sort(function (a, b) { return a - b; }), best = null; s.forEach(function (_x, i) { var r = s.map(function (_y, j) { return mod(s[(i + j) % s.length] - s[i], 12); }); if (!best || worse(best, r)) best = r; }); return best; }
function worse(a, b) { for (var i = a.length - 1; i > 0; i--) if (a[i] !== b[i]) return a[i] > b[i]; return false; }
function prime(ns) { var pcs = ns.map(function (n) { return mod(midi(n), 12); }).filter(function (p, i, a) { return a.indexOf(p) === i; }), a = normal(pcs), b = normal(pcs.map(function (p) { return mod(-p, 12); })); var v = [0, 0, 0, 0, 0, 0]; pcs.forEach(function (p, i) { pcs.slice(i + 1).forEach(function (q) { var d = mod(p - q, 12); v[Math.min(d, 12 - d) - 1]++; }); }); return { form: worse(a, b) ? b : a, vector: v }; }
return { interval: interval, chord: chord, parse: parse, spread: spread, degree: degree, roman: roman, events: events, harmony: harmony, cadence: cadence, keys: keys, check: check, SCALES: SCALES, scale: scale, prime: prime, KINDS: K };
})();
if (typeof module !== "undefined") module.exports = SBT;
