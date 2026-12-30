// SPDX-License-Identifier: AGPL-3.0-or-later
// Score by Ear: kinds of new scores, and three old songs to look at and try things on (all are free for everybody:
// they are more than a hundred years old). Copyright (C) 2026 Carol and Josh (jhdrummer3).
var SBL = (function () {
"use strict";
var M = typeof SBM !== "undefined" ? SBM : require("./music.js");
var C = typeof SBC !== "undefined" ? SBC : require("./march.js"), J = typeof SBJ !== "undefined" ? SBJ : require("./jazz.js");
var TEMPLATES = [["piano", "Piano", ["piano"]], ["lead", "Lead sheet: a melody with words and chord symbols", ["voice"]], ["song", "Voice and piano", ["voice", "piano"]], ["flutepiano", "Flute and piano", ["flute", "piano"]], ["violinpiano", "Violin and piano", ["violin", "piano"]], ["guitar", "Guitar", ["guitar"]], ["satb", "Choir: soprano, alto, tenor, bass", ["soprano", "alto", "tenor", "bassv"]], ["quartet", "String quartet", ["violin", "violin", "viola", "cello"]], ["winds", "Wind quintet", ["flute", "oboe", "clarinet", "horn", "bassoon"]], ["brass", "Brass quintet", ["trumpet", "trumpet", "horn", "trombone", "tuba"]], ["sax", "Saxophone quartet", ["asax", "asax", "tsax", "bsax"]], ["band", "Pop band: voice, guitar, piano, bass", ["voice", "eguitar", "piano", "bassg"]], ["jazz", "Jazz group: trumpet, tenor saxophone, piano, bass", ["trumpet", "tsax", "piano", "dbass"]], ["orchestra", "Small orchestra", ["flute", "oboe", "clarinet", "bassoon", "horn", "trumpet", "trombone", "violin", "violin", "viola", "cello", "dbass"]], ["rockband", "Rock band with drums", ["voice", "eguitar", "bassg", "drums"]], ["rhythm", "Rhythm line, to write and clap rhythms", ["claps"]], ["marching", "Marching band: woodwinds, brass and drumline", ["piccolo", "flute", "clarinet", "asax", "tsax", "bsax", "trumpet", "mello", "trombone", "baritone", "sousa", "snares", "tenors", "basses", "cymline"]]].concat(C.SECTIONS.map(function (x) { return x[0] === "corps" ? ["corps", "Drum corps: brass, drumline and front ensemble", x[2].concat(["snares", "tenors", "basses", "cymline", "xylo", "vibes", "marimba", "timpani"])] : x; }).map(function (x) { return ["s" + x[0], x[1], x[2]]; }), J.BANDS, [["own", "Start with one instrument that you choose", null]]);
var LEN = { 1: 384, 2: 192, 4: 96, 8: 48, 16: 24 };
// Notes as words: "C4:4" is a quarter note C, "C3+E3:2." a dotted half chord, "r:4" a rest, "[Am]" a chord symbol for the next note.
function pour(S, st, text) {
  var bar = 0, t = 0, ch = null; text.trim().split(/\s+/).forEach(function (w) {
    if (w === "|") return; if (w[0] === "[") { ch = w.slice(1, -1); return; } var p = w.split(":"), x = { b: LEN[parseInt(p[1], 10)], d: /\.$/.test(p[1]) ? 1 : 0, t: 0, n: [] };
    if (p[0] !== "r") x.n = p[0].split("+").map(function (n) { var m = /^([A-G])([#b]?)(\d)$/.exec(n); return { s: M.STEPS.indexOf(m[1]), a: m[2] === "#" ? 1 : m[2] ? -1 : 0, o: +m[3] }; }); if (ch) { x.ch = ch; ch = null; }
    M.write(S, st, 0, bar, t, x); t += M.full(x); var len = M.info(S)[bar].len; if (t >= len) { bar++; t = 0; } });
}
// Puts syllables under the notes from a place on. "twin-kle" is two syllables; "_" leaves a note out. Gives how many words were left over.
function sing(S, p, verse, text) {
  var list = []; text.trim().split(/\s+/).forEach(function (w) { if (!w) return; if (/^[-_]+$/.test(w)) { list.push(""); return; } var parts = w.split(/-+/).filter(Boolean); parts.forEach(function (y, i) { list.push(y.slice(0, 40) + (i < parts.length - 1 || /-$/.test(w) ? "-" : "")); }); });
  var q = p, k = 0, tied = null; while (q) { var x = M.item(S, q), held = tied && x.n.some(function (n) { return tied.indexOf(M.midi(n)) >= 0; }); if (x.n.length && !held) { x.ly = x.ly || []; while (x.ly.length < verse) x.ly.push(""); x.ly[verse] = k < list.length ? list[k++] : ""; if (!x.ly.some(Boolean)) delete x.ly; } tied = x.n.filter(function (n) { return n.l; }).map(M.midi); q = M.step(S, q, 1); } return list.length - k;
}
function sung(S, p, verse) { var q = p, w = [], tied = null; while (q) { var x = M.item(S, q), held = tied && x.n.some(function (n) { return tied.indexOf(M.midi(n)) >= 0; }); if (x.n.length && !held) w.push(x.ly && x.ly[verse] || "_"); tied = x.n.filter(function (n) { return n.l; }).map(M.midi); q = M.step(S, q, 1); } while (w.length && w[w.length - 1] === "_") w.pop(); return w.join(" ").replace(/- (?=[^_])/g, "-"); }
var FIRST = { st: 0, v: 0, bar: 0, i: 0 };
var EXAMPLES = [
  ["Twinkle, twinkle, little star", function () {
    var S = M.create({ title: "Twinkle, twinkle, little star", composer: "French folk song", inst: ["voice", "piano"], bars: 12, tempo: 100 });
    pour(S, 0, "[C] C4:4 C4:4 G4:4 G4:4 [F] A4:4 A4:4 [C] G4:2 [F] F4:4 F4:4 [C] E4:4 E4:4 [G7] D4:4 D4:4 [C] C4:2 [C] G4:4 G4:4 [F] F4:4 F4:4 [C] E4:4 E4:4 [G] D4:2 [C] G4:4 G4:4 [F] F4:4 F4:4 [C] E4:4 E4:4 [G] D4:2 [C] C4:4 C4:4 G4:4 G4:4 [F] A4:4 A4:4 [C] G4:2 [F] F4:4 F4:4 [C] E4:4 E4:4 [G7] D4:4 D4:4 [C] C4:2");
    var a = "E4+G4:2 E4+G4:2 F4+A4:2 E4+G4:2 F4+A4:2 E4+G4:2 F4+B4:2 E4+G4:2 ", b = "E4+G4:2 F4+A4:2 E4+G4:2 D4+G4:2 ", l = "C3:4 G3:4 E3:4 G3:4 F3:4 A3:4 C3:4 G3:4 F3:4 A3:4 C3:4 G3:4 G2:4 G3:4 C3:2 ", m = "C3:4 G3:4 F3:4 A3:4 C3:4 G3:4 G2:2 "; pour(S, 1, a + b + b + a); pour(S, 2, l + m + m + l);
    sing(S, FIRST, 0, "Twin-kle, twin-kle, lit-tle star, how I won-der what you are. Up a-bove the world so high, like a dia-mond in the sky. Twin-kle, twin-kle, lit-tle star, how I won-der what you are."); S.bars[11].bl = "final"; M.item(S, FIRST).dy = "mf"; M.item(S, { st: 1, v: 0, bar: 0, i: 0 }).dy = "p"; return S; }],
  ["Ode to Joy", function () {
    var S = M.create({ title: "Ode to Joy", composer: "Ludwig van Beethoven", inst: ["violin", "cello"], key: [2, "major"], bars: 16, tempo: 116 }), a = "F#4:4 F#4:4 G4:4 A4:4 A4:4 G4:4 F#4:4 E4:4 D4:4 D4:4 E4:4 F#4:4 ", b = "D3:2 A2:2 D3:2 A2:2 B2:2 F#2:2 ";
    pour(S, 0, a + "F#4:4. E4:8 E4:2 " + a + "E4:4. D4:8 D4:2 E4:4 E4:4 F#4:4 D4:4 E4:4 F#4:8 G4:8 F#4:4 D4:4 E4:4 F#4:8 G4:8 F#4:4 E4:4 D4:4 E4:4 A3:2 " + a + "E4:4. D4:8 D4:2"); pour(S, 1, b + "A2:1 " + b + "A2:2 D3:2 A2:2 D3:2 A2:2 D3:2 A2:2 F#2:2 B2:2 A2:2 " + b + "A2:2 D3:2");
    S.bars[8].rs = true; S.bars[15].re = 2; S.bars[8].rm = "A"; M.item(S, FIRST).dy = "p"; M.item(S, { st: 1, v: 0, bar: 0, i: 0 }).dy = "p"; M.item(S, { st: 0, v: 0, bar: 8, i: 0 }).hs = "<"; M.item(S, { st: 0, v: 0, bar: 11, i: 2 }).he = 1; M.item(S, { st: 0, v: 0, bar: 12, i: 0 }).dy = "f"; M.item(S, { st: 1, v: 0, bar: 12, i: 0 }).dy = "f"; return S; }],
  ["Amazing Grace", function () {
    var S = M.create({ title: "Amazing Grace", composer: "American melody, words by John Newton", inst: ["voice"], key: [1, "major"], meter: [3, 4], pickup: 96, bars: 17, tempo: 84 });
    pour(S, 0, "D4:4 [G] G4:2 B4:8 G4:8 B4:2 [Em] A4:4 [C] G4:2 E4:4 [G] D4:2 D4:4 G4:2 B4:8 G4:8 [Em] B4:2 A4:4 [D] D5:2. D5:4 r:4 B4:4 [G] D5:2 B4:8 G4:8 [G7] B4:2 A4:4 [C] G4:2 E4:4 [G] D4:2 D4:4 [Em] G4:2 B4:8 G4:8 [D7] B4:2 A4:4 [G] G4:2. G4:2");
    M.item(S, { st: 0, v: 0, bar: 7, i: 0 }).n[0].l = 1; M.item(S, { st: 0, v: 0, bar: 15, i: 0 }).n[0].l = 1; S.bars[16].len = 192; [1, 5, 9, 13].forEach(function (b) { M.item(S, { st: 0, v: 0, bar: b, i: 1 }).ss = 1; M.item(S, { st: 0, v: 0, bar: b, i: 2 }).se = 1; }); S.staves[0].bars[16][0] = [{ b: 192, d: 0, t: 0, n: [{ s: 4, o: 4, a: 0 }] }]; M.mend(S);
    sing(S, FIRST, 0, "A-ma-zing _ grace! How sweet the sound that saved a _ wretch like me! I once was _ lost, but now am found, was blind, but _ now I see."); S.bars[16].bl = "final"; return S; }],
  // The flute has bars of three quarter notes, and the others of four: after three bars they meet again.
  ["A study in two times at once", function () {
    var S = M.create({ title: "A study in two times at once", composer: "Made for Score by Ear", inst: ["flute", "piano", "claps"], bars: 6, tempo: 96 }), on = function (st, bar, i) { return M.item(S, { st: st, v: 0, bar: bar, i: i }); }; M.ownTime(S, 0, 0, 6, [3, 4], "run");
    pour(S, 0, "E5:4 D5:4 C5:4 G5:4 G5:4 E5:4 F5:4 E5:4 D5:4 C5:2. A4:4 B4:4 C5:4 D5:4 D5:4 B4:4 C5:4 D5:4 B4:4 C5:2."); on(0, 0, 3).n[0].l = 1; on(0, 3, 3).n[0].l = 1; pour(S, 1, "E4+G4:2 E4+G4:2 E4+G4:2 F4+A4:2 F4+A4:2 E4+G4:2 F4+A4:2 F4+B4:2 F4+B4:2 E4+G4:2 F4+B4:2 E4+G4:2"); pour(S, 2, "C3:2 C3:2 C3:2 F3:2 D3:2 C3:2 F3:2 G2:2 G2:2 C3:2 G2:2 C3:2");
    for (var b = 0; b < 6; b++) { M.write(S, 3, 0, b, 0, { b: 48, d: 0, t: 0, n: [M.drumAt(34, "c")] }); M.tuplet(S, { st: 3, v: 0, bar: b, i: 0 }, 5, 4); for (var i = 1; i < 5; i++) on(3, b, i).n = [M.drumAt(34, "c")]; [192, 288].forEach(function (t) { M.write(S, 3, 0, b, t, { b: 96, d: 0, t: 0, n: [M.drumAt(34, "c")] }); }); }
    ["I", "", "", "IV", "ii", "I", "IV", "V7", "", "I", "V7", "I"].forEach(function (t, i) { if (t) on(2, i >> 1, i % 2).fn = t; }); on(0, 0, 0).dy = "mf"; on(1, 0, 0).dy = "p"; on(3, 0, 0).dy = "p"; S.bars[5].bl = "final"; return M.tidy(S); }],
  ["Parade street beat, for a drumline", function () {
    var S = M.create({ title: "Parade street beat", composer: "Made for Score by Ear", inst: ["snares", "tenors", "basses", "cymline"], bars: 4, tempo: 116 }), put = function (st, text) { M.paste(S, C.phrase(text, M.INST[S.staves[st].inst].drum), st, 0, 0); };
    put(0, "/16 R> L R L R> L R L /8 R2> L2> /16 R> L R L  R> L R R L> R L L /t8 fR> L R fL> R L  /16 R~ L~ /8 R> /16 L~ R~ /8 L> /16 R~ L~ R~ L~ /4 R2>  fR> /16 R> L R L /8 Rz Lz /4 B2>");
    put(1, "/16 R1> L1 R2 L2 R3> L3 R4 L4 /8 R1> L4> /16 R1> L2 R3 L4  R1> L2 R1 R1 L4> R3 L4 L4 /t8 R1> L2 R3 L4> R3 L2  /8 R1 L2 R3 L4 /16 R1 L1 R2 L2 /4 R4>  B1> /16 R1> L2 R3 L4 /8 R5 L5 /4 R4>");
    put(2, "/8 N1 N2 N3 N4 /4 N6> /8 N5 N5  /16 N1 N2 N3 N4 /4 N5> /t8 N1 N2 N3 N4 N5 N5  /8 N5 N4 N3 N2 N1 N3 /4 N6>  N6> /16 N1 N2 N3 N4 /4 N5> N6>");
    put(3, "/4 N1> - N1 -  N1 N1 N3 N2  /8 N3 N3 N3 N3 /4 N3 N1>  N1 - N4 N2>"); S.staves.forEach(function (_s, st) { M.item(S, { st: st, v: 0, bar: 0, i: 0 }).dy = "f"; }); S.bars[3].re = 2; return M.tidy(S); }],
  // The melody is ours; bass, chords and drums are made by the program, from the chord symbols.
  ["Kitchen blues, for a jazz quartet", function () {
    var S = M.create({ title: "Kitchen blues", composer: "Made for Score by Ear", inst: ["trumpet", "piano", "upright", "drums"], key: [-2, "major"], bars: 12, tempo: 126 }), it = function (bar, i) { return M.item(S, { st: 0, v: 0, bar: bar, i: i }); }, mark = function (bar, i, a) { it(bar, i).ar = [a]; };
    pour(S, 0, "r:8 F4:8 G4:8 Bb4:8 Db5:8 D5:8 Bb4:4 r:2 G4:8 Bb4:4. r:8 F4:8 G4:8 Bb4:8 Db5:8 D5:8 F5:4 Ab5:4 F5:8 D5:8 Bb4:2 r:8 G4:8 Bb4:8 C5:8 Db5:8 C5:8 Bb4:4 r:2 Db5:8 Bb4:4. r:8 F4:8 G4:8 Bb4:8 Db5:8 D5:8 Bb4:4 D5:4 Db5:4 B4:4 G4:4 r:8 C5:8 Eb5:8 G5:8 Bb5:8 A5:8 G5:8 Eb5:8 D5:8 Eb5:8 F5:4 Db5:8 C5:8 A4:4 Bb4:4 D5:8 F5:4. r:4 r:8 F4:8 G4:8 A4:8 Bb4:2");
    J.progression("jazzblues", [-2, "major"]).forEach(function (b, i) { b.forEach(function (c, k) { M.item(S, M.find(S, 0, 0, i, k * 192)).ch = c; }); }); mark(0, 5, "scoop"); mark(2, 6, "doit"); mark(3, 0, "shake"); mark(3, 3, "fall"); mark(7, 0, "bend"); mark(8, 4, "plop"); it(0, 1).dy = "mf"; S.swing = true; S.bars[0].tt = "Medium swing"; S.bars[11].bl = "final"; M.mend(S);
    ["chords", "bass", "drums"].forEach(function (p) { J.add(S, p, "swing", 0, 12); }); M.mend(S); return M.tidy(S); }]
];
return { TEMPLATES: TEMPLATES, EXAMPLES: EXAMPLES, pour: pour, sing: sing, sung: sung };
})();
if (typeof module !== "undefined") module.exports = SBL;
