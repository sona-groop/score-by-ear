// SPDX-License-Identifier: AGPL-3.0-or-later
// Score by Ear: what a score is, and everything that can be done to it. Writing, changing, copying,
// moving through it, and saying it in words. Copyright (C) 2026 Carol and Josh (jhdrummer3).
//
// Time is counted in ticks: 96 for a quarter note. A score has bars (time, key, repeats) and staves; each staff has,
// for every bar, two voices: lists of notes and rests that fill the bar. An empty list is an empty bar.
// A note or rest: b = its length without dots, d = dots, t = the number of its tuplet or 0, n = its notes from low to high
// (s = step, C is 0; o = octave; a = sharps or flats; l = tied to the next one; h = another head; p = a drum). A rest has no
// notes. sk = the hand that plays it, R, L or B. A tuplet is three in the time of two, or r = [how many, in the time of]; u and q are the same for a tuplet inside it.
// Also: ar = marks, dy = dynamic, tx = words, ch = chord symbol, fn = harmony below, ly = syllables, ss/se = a slur starts/ends,
// hs/he = a hairpin starts/ends, g = grace notes before it, tr = tremolo, bm = beam: "s" starts here, "j" goes on from before.
// Time: m = [beats, kind of note], and maybe a third: how the beats are grouped, [3, 2, 2], or "c" for the C sign.
// A staff can have a time of its own: tm has, for every bar, null or { m: time, h: how }. "fit": its bar is as long as everybody's,
// so its notes are a little longer or shorter. "run": its beat is everybody's, and it has bar lines of its own.
var SBM = (function () {
"use strict";
var Q = 96, STEPS = ["C", "D", "E", "F", "G", "A", "B"], SEMI = [0, 2, 4, 5, 7, 9, 11], SHARPS = [3, 0, 4, 1, 5, 2, 6];
// The numbers are the ones of the Sibelius keypad: 1 is a thirty-second note, 6 is a whole note.
var LEN = { 1: 12, 2: 24, 3: 48, 4: 96, 5: 192, 6: 384 }, LNAME = { 3: "hundred twenty-eighth", 6: "sixty-fourth", 12: "thirty-second", 24: "sixteenth", 48: "eighth", 96: "quarter", 192: "half", 384: "whole", 768: "double whole" }, LENS = [3, 6, 12, 24, 48, 96, 192, 384, 768], EPS = 0.01;
var TNAME = { 2: "duplet", 3: "triplet", 4: "quadruplet", 5: "quintuplet", 6: "sextuplet", 7: "septuplet", 8: "octuplet", 9: "nonuplet" }, NORMAL = { 2: 3, 3: 2, 4: 3, 5: 4, 6: 4, 7: 4, 8: 6, 9: 8, 10: 8, 11: 8, 12: 8, 13: 8, 14: 8, 15: 8 };
var clone = function (x) { return JSON.parse(JSON.stringify(x)); }, mod = function (a, n) { return ((a % n) + n) % n; }, clamp = function (n, a, b) { return Math.max(a, Math.min(b, n)); };

// ---- Instruments: [id, name, group, clefs, sound, MIDI number, lowest, highest, how the written note differs: [steps, half steps, fifths]]
var INSTRUMENTS = [
  ["piano", "Piano", "Keyboards", ["treble", "bass"], "piano", 0, 21, 108], ["epiano", "Electric piano", "Keyboards", ["treble", "bass"], "epiano", 4, 28, 103], ["organ", "Organ", "Keyboards", ["treble", "bass"], "organ", 19, 36, 96], ["harpsi", "Harpsichord", "Keyboards", ["treble", "bass"], "harpsi", 6, 29, 89], ["bells", "Bells", "Mallet percussion", ["treble"], "bells", 14, 60, 96], ["marimba", "Marimba", "Mallet percussion", ["treble"], "marimba", 12, 45, 96],
  ["voice", "Voice", "Singers", ["treble"], "voice", 52, 48, 84], ["soprano", "Soprano", "Singers", ["treble"], "voice", 52, 59, 84], ["alto", "Alto", "Singers", ["treble"], "voice", 52, 53, 77], ["tenor", "Tenor", "Singers", ["treble8"], "voice", 52, 47, 69], ["bassv", "Bass voice", "Singers", ["bass"], "voice", 52, 40, 64],
  ["guitar", "Guitar", "Plucked strings", ["treble"], "guitar", 24, 40, 84, [7, 12, 0]], ["eguitar", "Electric guitar", "Plucked strings", ["treble"], "eguitar", 27, 40, 88, [7, 12, 0]], ["bassg", "Bass guitar", "Plucked strings", ["bass"], "bass", 33, 28, 67, [7, 12, 0]], ["ukulele", "Ukulele", "Plucked strings", ["treble"], "guitar", 24, 60, 81], ["harp", "Harp", "Plucked strings", ["treble", "bass"], "harp", 46, 24, 103],
  ["violin", "Violin", "Bowed strings", ["treble"], "violin", 40, 55, 100], ["viola", "Viola", "Bowed strings", ["alto"], "violin", 41, 48, 91], ["cello", "Cello", "Bowed strings", ["bass"], "violin", 42, 36, 76], ["dbass", "Double bass", "Bowed strings", ["bass"], "violin", 43, 28, 60, [7, 12, 0]], ["strings", "String section", "Bowed strings", ["treble"], "strings", 48, 36, 96],
  ["piccolo", "Piccolo", "Woodwinds", ["treble"], "flute", 72, 74, 108, [-7, -12, 0]], ["flute", "Flute", "Woodwinds", ["treble"], "flute", 73, 60, 96], ["recorder", "Recorder", "Woodwinds", ["treble"], "flute", 74, 72, 98, [-7, -12, 0]], ["oboe", "Oboe", "Woodwinds", ["treble"], "oboe", 68, 58, 91], ["clarinet", "Clarinet in B flat", "Woodwinds", ["treble"], "clarinet", 71, 50, 91, [1, 2, 2]], ["bassoon", "Bassoon", "Woodwinds", ["bass"], "oboe", 70, 34, 75],
  ["asax", "Alto saxophone", "Woodwinds", ["treble"], "sax", 65, 49, 81, [5, 9, 3]], ["tsax", "Tenor saxophone", "Woodwinds", ["treble"], "sax", 66, 44, 76, [8, 14, 2]], ["bsax", "Baritone saxophone", "Woodwinds", ["treble"], "sax", 67, 36, 69, [12, 21, 3]],
  ["trumpet", "Trumpet in B flat", "Brass", ["treble"], "trumpet", 56, 52, 84, [1, 2, 2]], ["horn", "Horn in F", "Brass", ["treble"], "horn", 60, 34, 77, [4, 7, 1]], ["trombone", "Trombone", "Brass", ["bass"], "trombone", 57, 40, 74], ["tuba", "Tuba", "Brass", ["bass"], "horn", 58, 26, 65],
  ["aflute", "Alto flute in G", "Woodwinds", ["treble"], "flute", 73, 55, 91, [3, 5, -1]], ["bflute", "Bass flute", "Woodwinds", ["treble"], "flute", 73, 48, 84, [7, 12, 0]], ["ehorn", "English horn", "Woodwinds", ["treble"], "oboe", 69, 52, 81, [4, 7, 1]], ["ebclar", "Clarinet in E flat", "Woodwinds", ["treble"], "clarinet", 71, 55, 96, [-2, -3, 3]], ["bclar", "Bass clarinet", "Woodwinds", ["treble"], "clarinet", 71, 34, 77, [8, 14, 2]], ["ssax", "Soprano saxophone", "Woodwinds", ["treble"], "sax", 64, 56, 88, [1, 2, 2]],
  ["trumpetc", "Trumpet in C", "Brass", ["treble"], "trumpet", 56, 54, 86], ["cornet", "Cornet in B flat", "Brass", ["treble"], "flugel", 56, 52, 82, [1, 2, 2]], ["flugel", "Flugelhorn in B flat", "Brass", ["treble"], "flugel", 56, 52, 79, [1, 2, 2]], ["bugle", "Bugle in G", "Brass", ["treble"], "trumpet", 56, 50, 79, [3, 5, -1]], ["mello", "Mellophone in F", "Marching brass", ["treble"], "mello", 60, 52, 79, [4, 7, 1]], ["mhorn", "Marching horn in B flat", "Marching brass", ["treble"], "mello", 60, 46, 77, [1, 2, 2]], ["ahorn", "Alto horn in E flat", "Brass", ["treble"], "mello", 60, 45, 75, [5, 9, 3]],
  ["btromb", "Bass trombone", "Brass", ["bass"], "trombone", 57, 34, 70], ["baritone", "Baritone horn", "Marching brass", ["bass"], "euph", 58, 40, 72], ["baritonet", "Baritone horn, treble clef", "Marching brass", ["treble"], "euph", 58, 40, 72, [8, 14, 2]], ["euph", "Euphonium", "Marching brass", ["bass"], "euph", 58, 34, 74], ["sousa", "Sousaphone", "Marching brass", ["bass"], "horn", 58, 26, 62], ["contra", "Contra, marching tuba", "Marching brass", ["bass"], "horn", 58, 26, 65],
  ["glock", "Glockenspiel, marching bells", "Mallet percussion", ["treble"], "glock", 9, 79, 108, [-14, -24, 0]], ["xylo", "Xylophone", "Mallet percussion", ["treble"], "xylo", 13, 65, 108, [-7, -12, 0]], ["vibes", "Vibraphone", "Mallet percussion", ["treble"], "vibes", 11, 53, 89], ["chimes", "Chimes, tubular bells", "Mallet percussion", ["treble"], "chimes", 14, 60, 77], ["timpani", "Timpani", "Percussion", ["bass"], "timpani", 47, 38, 60],
  ["upright", "Upright bass, plucked", "Plucked strings", ["bass"], "pizz", 32, 28, 60, [7, 12, 0]], ["jguitar", "Jazz guitar", "Plucked strings", ["treble"], "jguitar", 26, 40, 88, [7, 12, 0]], ["banjo", "Banjo", "Plucked strings", ["treble"], "banjo", 105, 48, 81, [7, 12, 0]], ["accordion", "Accordion", "Keyboards", ["treble", "bass"], "reed", 21, 29, 93], ["harmonica", "Harmonica", "Woodwinds", ["treble"], "reed", 22, 60, 96],
  ["latin", "Latin percussion: congas, bongos and more", "Percussion", ["perc"], "drums", 0, 0, 127, null, "l"],
  ["drums", "Drum set", "Percussion", ["perc"], "drums", 0, 0, 127, null, "d"], ["claps", "Rhythm line, hand claps", "Percussion", ["line"], "drums", 0, 0, 127, null, "c"], ["percussion", "Concert percussion", "Percussion", ["perc"], "drums", 0, 0, 127, null, "p"],
  ["snares", "Snare line, marching snares", "Drumline", ["perc"], "drums", 0, 0, 127, null, "m"], ["tenors", "Tenor drums, quads", "Drumline", ["perc"], "drums", 0, 0, 127, null, "t"], ["basses", "Bass drum line, five drums", "Drumline", ["perc"], "drums", 0, 0, 127, null, "b"], ["cymline", "Cymbal line", "Drumline", ["perc"], "drums", 0, 0, 127, null, "y"]
].map(function (x) { return { id: x[0], name: x[1], group: x[2], clefs: x[3], sound: x[4], program: x[5], low: x[6], high: x[7], tr: x[8] || [0, 0, 0], drum: x[9] || "" }; });
var INST = {}; INSTRUMENTS.forEach(function (i) { INST[i.id] = i; });
// Clefs: the step (octave times 7 plus step) on the middle line.
var CLEFS = { treble: { name: "Treble clef", mid: 34 }, treble8: { name: "Treble clef, sounding an octave lower", mid: 27 }, bass: { name: "Bass clef", mid: 22 }, bass8: { name: "Bass clef, sounding an octave lower", mid: 15 }, alto: { name: "Alto clef", mid: 28 }, tenor: { name: "Tenor clef", mid: 26 }, perc: { name: "Drum clef", mid: 34 }, line: { name: "Drum clef on one line", mid: 34 } };
// Drums: for each kind of drum staff, at every place [name, number of the sound, head, the sound with a cross head: name, number],
// and the letters C to B of the keyboard that write them; "x" is the cross head. Sounds from 84 on are our own: GMOF says what they are in MIDI, a number of its own for each drum of a staff, or other programs mix them up.
var KITS = {
  d: { at: { 29: ["pedal hi-hat", 44, "x"], 31: ["bass drum", 36], 33: ["floor tom", 43], 35: ["snare drum", 38, "", "rim click", 37], 36: ["middle tom", 47], 37: ["high tom", 50], 38: ["ride cymbal", 51, "x"], 39: ["closed hi-hat", 42, "x"], 40: ["crash cymbal", 49, "x"], 41: ["open hi-hat", 46, "x"], 42: ["ride bell", 53, "d"], 43: ["brush sweep", 126, "s"] }, keys: [35, 36, 37, 31, 39, 33, 40] },
  c: { at: { 34: ["clap", 39] }, keys: [34, 34, 34, 34, 34, 34, 34] },
  m: { at: { 31: ["snare with snares off", 124], 33: ["cross stick", 87, "x"], 35: ["snare", 84, "", "rim shot", 85], 36: ["stick shot", 89, "s"], 37: ["rim", 86, "x"], 39: ["stick click", 88, "x"] }, keys: [35, "x35", 37, 33, 39, 36, 31] },
  t: { at: { 29: ["tenor rim", 95, "x"], 31: ["drum 4, lowest", 94, "", "drum 4 rim shot", 121], 33: ["drum 3", 93, "", "drum 3 rim shot", 120], 35: ["drum 2", 92, "", "drum 2 rim shot", 119], 37: ["drum 1", 91, "", "drum 1 rim shot", 118], 39: ["spock drum", 90, "", "spock drum rim shot", 117], 41: ["stick click", 88, "x"] }, keys: [37, 35, 33, 31, 39, 29, 41] },
  b: { at: { 29: ["bass 5, lowest", 100], 31: ["bass 4", 99], 33: ["bass 3", 98], 34: ["all basses", 101, "s"], 35: ["bass 2", 97], 37: ["bass 1, highest", 96], 39: ["bass drum rim", 102, "x"] }, keys: [37, 35, 33, 31, 29, 34, 39] },
  y: { at: { 31: ["sizzle crash", 106, "x"], 33: ["cymbal tap", 105, "x"], 35: ["crash", 103, "x"], 37: ["crash choke", 104, "x"], 39: ["hi-hat crash", 107, "x"] }, keys: [35, 37, 33, 31, 39, 35, 37] },
  l: { at: { 29: ["low conga", 64], 31: ["conga", 63], 33: ["muted conga", 62, "x"], 35: ["low bongo", 61], 37: ["high bongo", 60], 38: ["low timbale", 66], 39: ["high timbale", 65], 40: ["latin cowbell", 115, "t"], 41: ["claves", 75, "x"], 42: ["guiro", 73, "s"], 43: ["cabasa", 69, "x"], 44: ["maracas", 70, "x"] }, keys: [31, 33, 29, 35, 37, 41, 40] },
  p: { at: { 29: ["gong", 110], 31: ["concert bass drum", 109], 33: ["cowbell", 115], 34: ["shaker", 116], 35: ["concert snare drum", 108, "", "concert rim shot", 125], 36: ["wood block", 112], 37: ["tambourine", 113], 38: ["triangle", 114, "t"], 39: ["sleigh bells", 122], 40: ["crash cymbals", 103, "x"], 41: ["suspended cymbal", 111, "x"], 42: ["slapstick", 123, "x"] }, keys: [35, 37, 38, 31, 40, 41, 36] }
}, GMOF = { 84: 38, 85: 40, 86: 75, 87: 37, 88: 31, 89: 65, 90: 50, 91: 48, 92: 47, 93: 45, 94: 43, 95: 37, 96: 47, 97: 45, 98: 43, 99: 41, 100: 36, 101: 35, 102: 37, 103: 49, 104: 55, 105: 51, 106: 57, 107: 46, 108: 38, 109: 35, 110: 52, 111: 57, 112: 76, 113: 54, 114: 81, 115: 56, 116: 70, 117: 65, 118: 66, 119: 60, 120: 61, 121: 64, 122: 83, 123: 39, 124: 48, 125: 40, 126: 82 };
var gm = function (n) { return GMOF[n] || n; }, places = function (kind) { return Object.keys((KITS[kind] || KITS.d).at).map(Number); };
function drum(n, kind) { var k = KITS[n.p || kind] || KITS.d, l = places(n.p || kind), p = pos(n), e = k.at[p] || k.at[l.reduce(function (a, b) { return Math.abs(b - p) < Math.abs(a - p) ? b : a; })]; return n.h === "x" && e[3] ? [e[3], e[4], "x"] : e; }
function drumAt(p, kind) { var n = at(places(kind).reduce(function (a, b) { return Math.abs(b - p) < Math.abs(a - p) ? b : a; }), 0); n.p = kind; return n; }
function drumKey(i, kind) { var y = (KITS[kind] || KITS.d).keys[i], n = drumAt(+String(y).replace("x", ""), kind); if (/x/.test(y)) n.h = "x"; return n; }
var HEADS = { x: "x head", d: "diamond head", t: "triangle head", s: "slash head" };
// Marks: [id, name, in words after the note]
var MARKS = [["staccato", "Staccato, short"], ["tenuto", "Tenuto, held"], ["accent", "Accent, louder"], ["marcato", "Marcato, strong accent"], ["fermata", "Fermata, hold it"], ["trill", "Trill"], ["mordent", "Mordent"], ["turn", "Turn"], ["down", "Down bow"], ["up", "Up bow"], ["breath", "Breath after it"],
  ["scoop", "Scoop, up into the note", "jazz"], ["plop", "Plop, down into the note", "jazz"], ["bend", "Bend, down and back", "jazz"], ["shake", "Shake", "jazz"], ["fall", "Fall, down after the note", "jazz"], ["doit", "Doit, up after the note", "jazz"], ["gliss", "Glissando, a slide to the next note", "jazz"], ["ghost", "Ghost note, very soft", "jazz"]];
var DYN = [["ppp", "ppp, as soft as possible", 26], ["pp", "pp, very soft", 38], ["p", "p, soft", 50], ["mp", "mp, medium soft", 63], ["mf", "mf, medium loud", 77], ["f", "f, loud", 92], ["ff", "ff, very loud", 108], ["fff", "fff, as loud as possible", 122], ["sfz", "sfz, a sudden accent", 110], ["fp", "fp, loud, then soft at once", 92]];
var DSAY = { ppp: "triple piano", pp: "pianissimo", p: "piano", mp: "mezzo piano", mf: "mezzo forte", f: "forte", ff: "fortissimo", fff: "triple forte", sfz: "sforzando", fp: "forte piano" };
var JUMPS = [["segno", "Segno sign: D.S. comes back here"], ["coda", "The coda starts here"], ["tocoda", "To coda, at the end of this bar"], ["fine", "Fine: the piece ends after this bar, the last time"], ["dc", "D.C.: from the beginning"], ["dcf", "D.C. al Fine: from the beginning to Fine"], ["dcc", "D.C. al Coda: from the beginning, then the coda"], ["ds", "D.S.: from the segno sign"], ["dsf", "D.S. al Fine: from the segno to Fine"], ["dsc", "D.S. al Coda: from the segno, then the coda"]];
var METERS = [[4, 4], [3, 4], [2, 4], [6, 8], [2, 2], [5, 4], [6, 4], [3, 8], [9, 8], [12, 8], [7, 8], [5, 8], [7, 4], [3, 2], [4, 2], [4, 8], [15, 8], [3, 16], [5, 16], [7, 16], [4, 4, "c"], [2, 2, "c"], [5, 4, [3, 2]], [5, 4, [2, 3]], [5, 8, [3, 2]], [5, 8, [2, 3]], [7, 8, [2, 2, 3]], [7, 8, [3, 2, 2]], [7, 8, [2, 3, 2]], [8, 8, [3, 3, 2]], [9, 8, [2, 2, 2, 3]], [10, 8, [3, 3, 2, 2]], [11, 8, [3, 3, 3, 2]]];

// ---- Notes
var midi = function (n) { return (n.o + 1) * 12 + SEMI[n.s] + n.a; }, pos = function (n) { return n.o * 7 + n.s; };
function at(p, a) { return { s: mod(p, 7), o: Math.floor(p / 7), a: a || 0 }; }
function keyAlter(k, s) { var i = SHARPS.indexOf(s); return k > 0 ? (i < k ? 1 : 0) : (6 - i < -k ? -1 : 0); }
function spell(m, k) { var best = null; for (var p = Math.floor(m / 12) * 7 - 9; p < Math.floor(m / 12) * 7 + 3; p++) { var n = at(p, 0), a = m - midi(n); if (Math.abs(a) > 1) continue; n.a = a; var cost = a === keyAlter(k, n.s) ? 0 : a === 0 ? 1 : (a > 0) === (k >= 0) ? 2 : 3; if (!best || cost < best.c) best = { c: cost, n: n }; } return best.n; }
// Moves a note by so many steps and half steps, and keeps its right name: a third stays a third.
function shift(n, steps, semis, k) { var r = at(pos(n) + steps, 0); r.a = midi(n) + semis - midi(r); if (Math.abs(r.a) > 2 || (r.o < 0 && midi(n) + semis >= 12)) r = spell(midi(n) + semis, k || 0); return r; }
var ACC = { "-2": " double flat", "-1": " flat", 0: "", 1: " sharp", 2: " double sharp" };
var noteName = function (n, oct) { return n.p ? drum(n)[0] : STEPS[n.s] + ACC[n.a] + (oct === false ? "" : " " + n.o); };
// Keys: how many fifths the first note of the scale is away from the one of the major scale with the same signature.
var MODES = { major: 0, minor: 3, dorian: 2, phrygian: 4, lydian: -1, mixolydian: 1, locrian: 5, none: 0 }, MODENAMES = [["major", "Major"], ["minor", "Minor"], ["dorian", "Dorian"], ["phrygian", "Phrygian"], ["lydian", "Lydian"], ["mixolydian", "Mixolydian"], ["locrian", "Locrian"], ["none", "No key, atonal"]];
function fifth(q) { return { s: mod(q * 4, 7), a: Math.floor((q + 1) / 7) }; }
var tonic = function (k) { return fifth(k[0] + (MODES[k[1]] || 0)); };
var keyName = function (k) { if (k[1] === "none") return k[0] ? "no key, with signature" : "no key"; var t = tonic(k); return STEPS[t.s] + ACC[t.a] + " " + k[1]; };
var keyLong = function (k) { var n = Math.abs(k[0]); return keyName(k) + ", " + (n ? n + " " + (k[0] > 0 ? "sharp" : "flat") + (n > 1 ? "s" : "") : "no sharps or flats"); };

// ---- Lengths
function full(x) { return x.b * (2 - Math.pow(0.5, x.d || 0)); }
function fac(x) { return (x.t ? (x.r ? x.r[1] / x.r[0] : 2 / 3) : 1) * (x.u ? (x.q ? x.q[1] / x.q[0] : 2 / 3) : 1); }
function dur(x) { return full(x) * fac(x); }
function tag(y, like) { ["t", "r", "u", "q"].forEach(function (k) { if (like && like[k]) y[k] = clone(like[k]); else delete y[k]; }); y.t = y.t || 0; return y; }
function tupName(r) { r = r || [3, 2]; return NORMAL[r[0]] === r[1] && TNAME[r[0]] ? TNAME[r[0]] : r[0] + " in the time of " + r[1]; }
function lenName(b, d) { var x = typeof b === "object" ? b : { b: b, d: d }; return (x.u ? tupName(x.q) + " inside " + tupName(x.r) + ", " : x.t ? tupName(x.r) + (/ /.test(tupName(x.r)) ? ", " : " ") : "") + (x.d === 3 ? "triple dotted " : x.d === 2 ? "double dotted " : x.d ? "dotted " : "") + LNAME[x.b]; }
var barLen = function (m) { return m[0] * 384 / m[1]; }, same = function (a, b) { return JSON.stringify(a) === JSON.stringify(b); };
var compound = function (m) { return m[1] >= 8 && m[0] > 3 && m[0] % 3 === 0 && !Array.isArray(m[2]); };
var beatOf = function (m) { return compound(m) ? 3 * 384 / m[1] : 384 / m[1]; };
var timeName = function (m) { return m[2] === "c" ? (m[1] === 2 ? "cut time" : "common time") : m[0] + " " + m[1] + (Array.isArray(m[2]) ? ", grouped " + m[2].join(" plus ") : ""); };
// "7/8", "3+2+2/8", "4/4c" into a time, or null.
function readTime(t) {
  if (/^\s*(c|common( time)?)\s*$/i.test(t)) return [4, 4, "c"]; if (/^\s*cut( time)?\s*$/i.test(t)) return [2, 2, "c"];
  var m = /^\s*(\d+(?:\s*\+\s*\d+)*)\s*(?:\/|over|\s)\s*(\d+)\s*(c?)\s*$/.exec(String(t)); if (!m) return null; var g = m[1].split("+").map(Number), n = g.reduce(function (a, b) { return a + b; }, 0), d = +m[2];
  if (!(n >= 1 && n <= 32) || [1, 2, 4, 8, 16, 32].indexOf(d) < 0 || g.some(function (x) { return x < 1; }) || n * 384 / d > 3072) return null; if (m[3]) return n === d && (d === 4 || d === 2) ? [n, d, "c"] : [n, d]; return g.length > 1 ? [n, d, g] : [n, d];
}
var timeText = function (m) { return (Array.isArray(m[2]) ? m[2].join("+") : m[0]) + "/" + m[1] + (m[2] === "c" ? "c" : ""); };
// The groups of a bar, for beams: as written, or the usual ones for 5, 7, 8, 10, 11 and 13.
function groups(m) {
  var u = 384 / m[1], n = m[0], g; if (Array.isArray(m[2])) g = m[2]; else if (m[1] >= 8 && n <= 3) g = [n]; else if (compound(m)) g = Array(n / 3).fill(3); else if (m[1] >= 8 && n > 4 && n % 2) { g = n === 7 ? [2, 2, 3] : []; if (n !== 7) { while (n > 4 || n === 3) { g.push(3); n -= 3; } while (n > 0) { g.push(2); n -= 2; } } } else if (m[1] >= 8) g = Array(Math.floor(n / 2)).fill(2); else g = Array(n).fill(1);
  return g.map(function (x) { return x * u; });
}
function rest(b, d) { return { b: b, d: d || 0, t: 0, n: [] }; }
// Rests that fill a hole, so that the beats stay easy to see. J: the bar, or only its time. like: a note of the tuplet to stay in.
function rests(from, to, J, like) {
  var m = J.m || J, out = [], b; if (like && like.t) { var f = fac(like), left = to - from; while (left > EPS) { for (b = 768; b >= 3 && b * f > left + EPS; b /= 2); if (b < 3) break; out.push(tag(rest(b), like)); left -= b * f; } return out; }
  if (!J.run) return plainRests(from, to, m, 0); var a = from, base = -J.at; J.cuts.concat([J.len]).forEach(function (c) { if (c > a + EPS && a < to - EPS) { out = out.concat(plainRests(a, Math.min(c, to), m, base)); a = Math.min(c, to); } base = c; }); return out;
}
function plainRests(from, to, m, base) {
  var out = [], p = from - base, end = to - base, beat = beatOf(m), unit = 384 / m[1], G = Array.isArray(m[2]) ? m[2] : null, L = barLen(m);
  while (end - p > EPS) {
    var left = end - p, done = false, zero = 0, stop = Infinity, b; if (G) { zero = Math.floor((p + EPS) / L) * L; for (var i = 0; i < G.length; i++) { stop = zero + G[i] * unit; if (p < stop - EPS) break; zero = stop; } left = Math.min(left, stop - p); if (p === zero && G[i] === 3 && left >= 3 * unit) { out.push(rest(2 * unit, 1)); p += 3 * unit; continue; } }
    if (compound(m) && p % beat === 0 && left >= beat) { out.push(rest(beat * 2 / 3, 1)); p += beat; continue; }
    for (b = 768; b >= 3 && !done; b /= 2) if (b <= left + EPS && (p - zero) % b === 0 && !(compound(m) && b >= beat)) { out.push(rest(b)); p += b; done = true; }
    if (!done) { for (b = 768; b >= 3 && !done; b /= 2) if (b <= left + EPS) { out.push(rest(b)); p += b; done = true; } if (!done) break; }
  }
  return out;
}
// The written lengths that make up so many ticks: [[base, dots], ...]
function pieces(n) { var out = []; while (n >= 3 - EPS) { var best = null; for (var b = 768; b >= 3; b /= 2) for (var d = b >= 6 ? 1 : 0; d >= 0; d--) { var x = b * (d ? 1.5 : 1); if (x <= n + EPS && (!best || x > best[2])) best = [b, d, x]; } out.push([best[0], best[1]]); n -= best[2]; } return out; }

// ---- A new score
function staffOf(id, clef, name, bars) { return { inst: id, name: name, clef: clef, vol: 80, mute: false, solo: false, brace: false, bars: Array.from({ length: bars }, function () { return [[], []]; }) }; }
function addInstrument(S, id, where) {
  var I = INST[id], n = S.bars.length, same = S.staves.filter(function (s) { return s.inst === id && !s.second; }).length, name = I.name + (same ? " " + (same + 1) : ""), list = I.clefs.map(function (c, i) { return staffOf(id, c, I.clefs.length > 1 ? name + (i ? ", left hand" : ", right hand") : name, n); });
  if (list.length > 1) { list[0].brace = true; list[1].second = true; } S.staves.splice.apply(S.staves, [where === undefined ? S.staves.length : where, 0].concat(list)); return list.length;
}
function create(o) {
  var S = { title: o.title || "", composer: o.composer || "", tempo: o.tempo || 100, swing: false, bars: Array.from({ length: o.bars || 8 }, function () { return {}; }), staves: [] };
  S.bars[0].m = o.meter || [4, 4]; S.bars[0].k = o.key || [0, "major"]; if (o.pickup) S.bars[0].len = o.pickup; (o.inst || ["piano"]).forEach(function (i) { addInstrument(S, i); }); return S;
}
// Time, key, start and length of every bar. For one staff (st): the time it has itself. len is counted in the notes of that
// staff, and r says how long they last: 1, or more or less when its bar is stretched. run: own bar lines, at the cuts.
function info(S, st) {
  var m = [4, 4], k = [0, "major"], t = 0, tm = st === undefined ? null : S.staves[st].tm, was = null, at = 0; return S.bars.map(function (b, i) {
    m = b.m || m; k = b.k || k; var len = b.len || barLen(m), o = tm && tm[i], r = { m: m, k: k, t: t, len: len, r: 1, all: m, whole: len };
    if (o) { r.own = true; r.m = o.m; var L = barLen(o.m); if (o.h === "run") { at = was && was.h === "run" && same(was.m, o.m) && o.a === undefined ? (at + was.len) % L : o.a || 0; r.run = true; r.at = at; r.cuts = []; for (var c = L - at; c < len - EPS; c += L) r.cuts.push(c); } else { var q = barLen(m) / L, n = len / q; if (n > 2 && Math.abs(n / 3 - Math.round(n / 3)) < 1e-6) { r.r = q; r.len = Math.round(n); } } was = { h: o.h, m: o.m, len: len }; } else was = null;
    t += len; return r; });
}
// The time that is printed in this bar of this staff, or null. I: info of the staff.
function shown(S, I, bar) { return !bar || !same(I[bar].m, I[bar - 1].m) || !!I[bar].run !== !!I[bar - 1].run || (!I[bar].own && S.bars[bar].m) ? I[bar].m : null; }
function addBar(S, where) { where = where === undefined ? S.bars.length : where; S.bars.splice(where, 0, {}); S.staves.forEach(function (s) { s.bars.splice(where, 0, [[], []]); if (s.tm) { var a = s.tm[where - 1], c = s.tm[where]; s.tm.splice(where, 0, a && (where >= s.tm.length || same(a, c)) ? clone(a) : null); } }); }
// Takes bars away. The time and key that they brought stay with the music that follows.
function cutBars(S, from, n) {
  n = Math.min(n, S.bars.length - 1); if (n < 1) return 0; var I = info(S), next = S.bars[from + n];
  if (next) { if (!next.m) next.m = I[from + n].m; if (!next.k) next.k = I[from + n].k; }
  S.bars.splice(from, n); S.staves.forEach(function (s) { s.bars.splice(from, n); if (s.tm) s.tm.splice(from, n); }); tidyMarks(S); return n;
}
// A time or key that is the same as the one before is not written again.
function tidyMarks(S) { var m = null, k = null; S.bars.forEach(function (b, i) { if (!i) { b.m = b.m || [4, 4]; b.k = b.k || [0, "major"]; } if (b.m) { if (m && same(b.m, m)) delete b.m; else m = b.m; } if (b.k) { if (k && b.k[0] === k[0] && b.k[1] === k[1]) delete b.k; else k = b.k; } if (!b.tp || b.tu === beatOf(m)) delete b.tu; if (!i && S.tu === beatOf(m)) delete S.tu; });
  S.staves.forEach(function (s) { if (s.tm && !s.tm.some(Boolean)) delete s.tm; }); }

// ---- Going through a score. A place: { st: staff, v: voice, bar, i: which one in the bar }
var EMPTY = { b: 0, d: 0, t: 0, n: [], whole: true };
function items(S, p, bar) { var l = S.staves[p.st].bars[bar === undefined ? p.bar : bar][p.v]; return l.length ? l : [EMPTY]; }
var item = function (S, p) { var l = items(S, p); return l[Math.min(p.i, l.length - 1)]; };
var snap = function (t) { var r = Math.round(t); return Math.abs(t - r) < 1e-6 ? r : t; };
function tickOf(S, p) { var l = items(S, p), t = 0; for (var i = 0; i < p.i && i < l.length; i++) t += dur(l[i]); return snap(t); }
// The same moment and length, counted from the start of the score, in everybody's time.
function absOf(S, p) { var J = info(S, p.st)[p.bar]; return snap(J.t + tickOf(S, p) * J.r); }
function length(S, p, x) { var J = info(S, p.st)[p.bar]; return x.whole ? J.whole : dur(x) * J.r; }
// The place where a moment of a bar falls: what sounds then. tick: in the time of the staff.
function find(S, st, v, bar, tick) { var l = items(S, { st: st, v: v }, bar), t = 0, i = 0; while (i < l.length - 1 && t + dur(l[i]) <= tick + EPS) t += dur(l[i++]); return { st: st, v: v, bar: bar, i: i }; }
function findIn(S, st, v, bar, tick) { return find(S, st, v, bar, tick / info(S, st)[bar].r); }
function findAbs(S, st, v, t) { var I = info(S, st), b = 0; while (b < I.length - 1 && I[b + 1].t <= t + EPS) b++; return find(S, st, v, b, (t - I[b].t) / I[b].r); }
function step(S, p, by) { var l = items(S, p), q = { st: p.st, v: p.v, bar: p.bar, i: p.i + by }; if (q.i < 0) { if (!p.bar) return null; q.bar--; q.i = items(S, q).length - 1; } else if (q.i >= l.length) { if (p.bar >= S.bars.length - 1) return null; q.bar++; q.i = 0; } return q; }
function lastNote(S, p, own) { var q = own ? p : step(S, p, -1), n = 0; while (q && n++ < 400) { var x = item(S, q); if (x.n.length) return x; q = step(S, q, -1); } return null; }

// ---- Writing
function group(l, i) { var g = l[i].t, a = i, b = i; if (!g) return null; while (a > 0 && l[a - 1].t === g) a--; while (b < l.length - 1 && l[b + 1].t === g) b++; return [a, b]; }
function inner(l, i) { var x = l[i], a = i, b = i, me = function (y) { return y && y.t === x.t && y.u === x.u; }; if (!x.u) return null; while (me(l[a - 1])) a--; while (me(l[b + 1])) b++; return [a, b]; }
var newGroup = function (l) { return l.reduce(function (m, x) { return Math.max(m, x.t || 0); }, 0) + 1; };
// Puts new things between two moments of one bar. What was there goes; holes are filled with rests.
function splice(S, st, v, bar, from, to, add) {
  var I = info(S, st)[bar], l = S.staves[st].bars[bar][v], out = [], t = 0, done = false, end = 0;
  var hole = function (a, b) { if (b - a > EPS) out = out.concat(rests(a, b, I)); }, put = function () { if (done) return; done = true; hole(end, from); out = out.concat(add); end = to; };
  for (var i = 0; i < l.length; i++) {
    var g = group(l, i), last = g ? g[1] : i, d = 0; for (var j = i; j <= last; j++) d += dur(l[j]); d = Math.round(d);
    if (t + d <= from) { hole(end, t); out = out.concat(l.slice(i, last + 1)); end = t + d; } else if (t >= to) { put(); hole(end, t); out = out.concat(l.slice(i, last + 1)); end = t + d; } else if (t + d > to) put();
    t += d; i = last;
  }
  put(); hole(end, I.len); S.staves[st].bars[bar][v] = out;
}
// Writes one note, chord or rest at a moment. Too long for the bar: it goes on in the next bar, with a tie. Gives the place of its last part, or null.
function write(S, st, v, bar, tick, x) {
  var J0 = info(S, st); while (bar < S.bars.length - 1 && tick >= J0[bar].len - EPS) tick -= J0[bar++].len;
  var l = S.staves[st].bars[bar][v], w = find(S, st, v, bar, tick), here = l[w.i]; if (here && here.t && Math.abs(tickOf(S, w) - tick) < 0.02) return within(S, w, x) ? w : null;
  var need = full(x), first = true, place = null, src = tag(clone(x));
  while (need > EPS) {
    if (bar >= S.bars.length) { if (S.bars.length >= 999) return place; addBar(S); }
    var J = info(S, st)[bar], end = J.len; (J.cuts || []).some(function (c) { if (c > tick + EPS) { end = c; return true; } return false; });
    var now = Math.min(need, end - tick), whole = first && now === need, parts = whole ? [[x.b, x.d || 0]] : pieces(now), list = parts.map(function (p, k) {
      var y = first && !k ? clone(src) : { n: clone(src.n), t: 0 }, final = need - now < EPS && k === parts.length - 1; if (src.tr) y.tr = src.tr; y.b = p[0]; y.d = p[1]; if (!final) y.n.forEach(function (n) { n.l = 1; }); return y; });
    splice(S, st, v, bar, tick, tick + now, list); var z = list[list.length - 1]; place = find(S, st, v, bar, tick + now - full(z)); need -= now; first = false; if (end < J.len - EPS) tick = end; else { bar++; tick = 0; }
  }
  return place;
}
// Writes a note over the notes of a tuplet, from the place w on. It does not fit: false.
function within(S, w, x) {
  var l = S.staves[w.st].bars[w.bar][w.v], here = l[w.i], need = full(x) * fac(here), g = here.u ? inner(l, w.i) : group(l, w.i), room = 0, gone = 0, j; for (j = w.i; j <= g[1]; j++) room += dur(l[j]); if (need > room + EPS) return false;
  j = w.i; while (gone < need - EPS) { if (!here.u && l[j].u) { var h = inner(l, j)[1]; while (j <= h) gone += dur(l[j++]); } else gone += dur(l[j++]); }
  var y = tag(clone(x), here); y.d = x.d || 0; l.splice.apply(l, [w.i, j - w.i, y].concat(rests(0, gone - need, [4, 4], here))); return true;
}
function writeAt(S, p, x) { return write(S, p.st, p.v, p.bar, tickOf(S, p), x); }
// Turns the note here into the first of so many (n) in the time of so many (m) of the same kind. deep: inside the tuplet it is in.
// On a tuplet with the same number it is taken away. Gives { p } or { off, p }, or null: no room, a dot, or an empty bar.
function tuplet(S, p, n, m, deep) {
  var x = item(S, p), l = S.staves[p.st].bars[p.bar][p.v], ratio = n === 3 && m === 2 ? null : [n, m], is = function (r) { return same(r || null, ratio); }, i, keep, sum = 0, g;
  if (x.whole) return null; if (x.u && !deep && is(x.q)) { g = inner(l, p.i); for (i = g[0]; i <= g[1]; i++) sum += dur(l[i]); keep = clone(l[g[0]]); delete keep.u; delete keep.q; keep.d = 0; while (dur(keep) > sum + EPS) keep.b /= 2; l.splice.apply(l, [g[0], g[1] - g[0] + 1, keep].concat(rests(0, sum - dur(keep), [4, 4], keep))); return { off: true, p: { st: p.st, v: p.v, bar: p.bar, i: g[0] } }; }
  if (x.t && !deep && is(x.r)) { g = group(l, p.i); var t0 = Math.round(tickOf(S, { st: p.st, v: p.v, bar: p.bar, i: g[0] })); for (i = g[0]; i <= g[1]; i++) sum += dur(l[i]); sum = Math.round(sum); keep = tag(clone(l[g[0]])); keep.d = 0; while (keep.b > sum) keep.b /= 2; splice(S, p.st, p.v, p.bar, t0, t0 + sum, [keep].concat(rests(t0 + keep.b, t0 + sum, info(S, p.st)[p.bar]))); return { off: true, p: find(S, p.st, p.v, p.bar, t0) }; }
  if (x.d || x.u) return null; var a = clone(x), id, list = [], like;
  if (x.t) { g = group(l, p.i); var room = 0, need = m * x.b * fac(x), gone = 0; for (i = p.i; i <= g[1]; i++) room += dur(l[i]); if (need > room + EPS) return null; i = p.i; while (gone < need - EPS) { if (l[i].u) { var h = inner(l, i)[1]; while (i <= h) gone += dur(l[i++]); } else gone += dur(l[i++]); }
    id = l.reduce(function (z, y) { return Math.max(z, y.u || 0); }, 0) + 1; var outer = rests(0, gone - need, [4, 4], x); a.u = id; if (ratio) a.q = ratio; like = a; list = [a]; while (list.length < n) list.push(tag(rest(x.b), like)); l.splice.apply(l, [p.i, i - p.i].concat(list, outer)); return { p: p }; }
  var t = tickOf(S, p); if (t + m * x.b > info(S, p.st)[p.bar].len + EPS) return null; a.t = newGroup(l); if (ratio) a.r = ratio; list = [a]; while (list.length < n) list.push(tag(rest(x.b), a)); splice(S, p.st, p.v, p.bar, t, t + m * x.b, list); return { p: find(S, p.st, p.v, p.bar, t) };
}
var bare = function (x) { return !x.n.length && !x.tx && !x.ch && !x.dy && !x.hs && !x.he && !x.fn; };
function erase(S, p, ni) {
  var x = item(S, p); if (x.whole) return false; if (ni >= 0 && x.n.length > 1) { x.n.splice(ni, 1); return true; } if (!x.n.length) { x = null; } else { x.n = []; ["ar", "ly", "ss", "se", "g", "tr"].forEach(function (k) { delete x[k]; }); }
  var l = S.staves[p.st].bars[p.bar][p.v]; if (l.every(bare)) { S.staves[p.st].bars[p.bar][p.v] = []; return true; } return !!x;
}
// Ties only stay where the same note follows. Slurs and hairpins need a start and an end.
// A slide needs a note to go to.
function stop(x) { if (!x || !x.ar) return; x.ar = x.ar.filter(function (a) { return a !== "gliss"; }); if (!x.ar.length) delete x.ar; }
function mend(S) {
  if (S.bars[0].tp) { S.tempo = S.bars[0].tp; delete S.bars[0].tp; if (S.bars[0].tu) S.tu = S.bars[0].tu; else delete S.tu; } delete S.bars[0].tu; delete S.bars[0].mm;   // the first bar has the tempo of the score
  S.bars.forEach(function (b) { if (b.re) delete b.bl; });   // the repeat sign is the bar line
  S.staves.forEach(function (s, st) { for (var v = 0; v < 2; v++) {
    var before = null, slur = null, hair = null, kind = INST[s.inst].drum; s.bars.forEach(function (b) { b[v].forEach(function (x) {
      x.n.concat(x.g ? x.g.n : []).forEach(function (n) { if (kind && n.p !== kind) { var q = drumAt(pos(n), kind); n.s = q.s; n.o = q.o; n.p = kind; } if (kind) n.a = 0; else delete n.p; }); if (!x.n.length) { delete x.g; delete x.tr; delete x.sk; } if (x.tr === 4 && !kind) x.tr = 3; if (x.ar && (kind || !x.n.length)) { x.ar = x.ar.filter(function (a) { return !/^(scoop|plop|bend|shake|fall|doit|gliss)$/.test(a) && (a !== "ghost" || x.n.length); }); if (!x.ar.length) delete x.ar; } if (before && !x.n.length) stop(before);
      if (before) before.n.forEach(function (n) { if (n.l && !x.n.some(function (m) { return midi(m) === midi(n); })) delete n.l; });
      if (x.se) { if (slur) slur = null; else delete x.se; } if (x.ss) { if (slur) delete x.ss; else slur = x; } if (x.he) { if (hair) hair = null; else delete x.he; } if (x.hs) { if (hair) { delete hair.hs; } hair = x; }
      x.n.sort(function (a, c) { return midi(a) - midi(c) || pos(a) - pos(c); }); x.n = x.n.filter(function (n, k) { return !k || pos(n) !== pos(x.n[k - 1]) || n.a !== x.n[k - 1].a; }); before = x; });
      if (!b[v].length) { if (before) before.n.forEach(function (n) { delete n.l; }); stop(before); before = null; } });
    if (before) before.n.forEach(function (n) { delete n.l; }); if (slur) delete slur.ss; if (hair) delete hair.hs;
  } });
}
// Goes through one voice of one bar, a tuplet as one thing: f(when, how long, first, last)
function walk(l, f) { var t = 0; for (var i = 0; i < l.length; i++) { var g = group(l, i), last = g ? g[1] : i, d = 0; for (var j = i; j <= last; j++) d += dur(l[j]); d = Math.round(d); if (f(t, d, i, last) === false) return; t += d; i = last; } }
var piece = function (l, t, d, i, last) { return l[i].t ? { t: t, d: d, g: clone(l.slice(i, last + 1)) } : bare(l[i]) ? null : { t: t, d: d, x: clone(l[i]) }; };
// The music of some bars, one after another as it is written, however long the bars last; and back into other bars.
function pourOut(S, st, v, from, to) { var J = info(S, st), out = [], at = 0; for (var b = from; b < to; b++) { var l = S.staves[st].bars[b][v]; walk(l, function (t, d, i, last) { var y = piece(l, at + t, d, i, last); if (y) out.push(y); }); at += J[b].len; } return out; }
function pourIn(S, st, v, from, list) {
  var lost = 0; list.forEach(function (y) { var J = info(S, st), bar = from, a = y.t; while (a >= J[bar].len - EPS) { a -= J[bar].len; bar++; if (bar >= S.bars.length) { if (S.bars.length >= 999) { lost++; return; } addBar(S); J = info(S, st); } }
    if (y.x) write(S, st, v, bar, a, y.x); else if (a + y.d > J[bar].len + EPS) lost++; else into(S, st, v, bar, a, y); }); return lost;
}
function into(S, st, v, bar, a, y) { var id = newGroup(S.staves[st].bars[bar][v]); splice(S, st, v, bar, a, a + y.d, y.g.map(function (x) { return Object.assign(clone(x), { t: id }); })); }
var endOf = function (list) { return list.reduce(function (m, y) { return Math.max(m, y.t + y.d); }, 0); };
// After the time changed: pours the music of these bars again into bars of the new length. It is everybody's time then.
function reflow(S, from, to, m) {
  var I = info(S), old = S.staves.map(function (s, st) { return [0, 1].map(function (v) { return pourOut(S, st, v, from, to); }); }), used = 0; old.forEach(function (vs) { vs.forEach(function (l) { used = Math.max(used, endOf(l)); }); });
  var next = S.bars[to]; if (next) { next.m = next.m || I[to].m; } S.bars[from].m = m; delete S.bars[from].len; for (var b = from; b < to; b++) S.staves.forEach(function (s) { s.bars[b] = [[], []]; if (s.tm) s.tm[b] = null; });
  var need = Math.max(to - from, Math.ceil(used / barLen(m) - 1e-6)); while (to - from < need) { addBar(S, to); S.staves.forEach(function (s) { if (s.tm) s.tm[to] = null; }); to++; }
  var lost = 0; old.forEach(function (vs, st) { vs.forEach(function (l, v) { lost += pourIn(S, st, v, from, l); }); }); tidyMarks(S); return lost;
}
// Gives one staff a time of its own in some bars, or (m is null) everybody's time again. Its notes stay as they are written, and
// are poured into the new bars. Gives how many tuplets did not fit, or -1: the music needs more bars than there are.
function ownTime(S, st, from, to, m, h) {
  var s = S.staves[st], old = [0, 1].map(function (v) { return pourOut(S, st, v, from, to); }), used = Math.max(endOf(old[0]), endOf(old[1])); s.tm = s.tm || S.bars.map(function () { return null; }); for (var b = from; b < to; b++) { s.tm[b] = m ? { m: clone(m), h: h === "run" ? "run" : "fit" } : null; s.bars[b] = [[], []]; }
  var room = function () { var J = info(S, st), n = 0; for (var i = from; i < to; i++) n += J[i].len; return n; }; while (used > room() + EPS) { if (to < S.bars.length || S.bars.length >= 999) return -1; addBar(S); to++; }
  var lost = pourIn(S, st, 0, from, old[0]) + pourIn(S, st, 1, from, old[1]); tidyMarks(S); return lost;
}
// How far a time of its own goes from this bar: to the next change of time for everybody or for this staff.
function ownEnd(S, st, bar) { var tm = S.staves[st].tm || [], e = bar + 1; while (e < S.bars.length && !S.bars[e].m && same(tm[e] || null, tm[bar] || null)) e++; return e; }
// ---- Copying: a piece of music is a list of { t: when, d: how long, x: the notes } and triplets together: { t, d, g: [three or so] }
function take(S, st, v, t0, t1) {
  var I = info(S, st), out = []; S.staves[st].bars.forEach(function (b, bar) { var J = I[bar], l = b[v]; if (J.t >= t1 - EPS || J.t + J.whole <= t0 + EPS) return; walk(l, function (t, d, i, last) { var a = J.t + t * J.r; if (a < t0 - EPS || a >= t1 - EPS) return; var y = piece(l, snap(a - t0), d, i, last); if (y) { if (J.r !== 1) y.r = J.r; out.push(y); } }); }); return out;
}
function clear(S, st, v, t0, t1) { info(S, st).forEach(function (I, bar) { var a = Math.floor(Math.max(0, (t0 - I.t) / I.r) / 3 + 1e-6) * 3, b = Math.min(I.len, Math.ceil((t1 - I.t) / I.r / 3 - 1e-6) * 3); if (b > a && S.staves[st].bars[bar][v].length) { splice(S, st, v, bar, a, b, rests(a, b, I)); if (S.staves[st].bars[bar][v].every(bare)) S.staves[st].bars[bar][v] = []; } }); }
// Puts pieces at a moment. In a staff whose notes last longer or shorter, they stay the same notes.
function drop(S, st, v, t0, list) {
  var J0 = info(S, st), k = 0, lost = 0; while (k < J0.length - 1 && J0[k + 1].t <= t0 + EPS) k++; var r = J0[k].r; list.forEach(function (y) {
    var t = t0 + y.t * r / (y.r || 1), I = info(S, st), e = I[I.length - 1]; while (e.t + e.whole <= t + EPS && S.bars.length < 999) { addBar(S); I = info(S, st); e = I[I.length - 1]; } if (e.t + e.whole <= t + EPS) { lost++; return; }
    var bar = 0; while (bar < I.length - 1 && I[bar + 1].t <= t + EPS) bar++; var a = Math.round((t - I[bar].t) / I[bar].r / 3) * 3;
    if (y.x) write(S, st, v, bar, a, y.x); else if (a + y.d > I[bar].len + EPS) lost++; else into(S, st, v, bar, a, y);
  }); return lost;
}
// A tuplet is copied, cleared and written over as one thing, so a moment inside of one moves to its start or end.
function edgeOf(S, st, v, t, after) { var I = info(S, st), b = 0; while (b < I.length - 1 && I[b + 1].t <= t + EPS) b++; var J = I[b], l = S.staves[st].bars[b][v], out = t; walk(l, function (a, d, i) { var x = J.t + a * J.r, y = x + d * J.r; if (l[i].t && t > x + EPS && t < y - EPS) { out = snap(after ? y : x); return false; } return true; }); return out; }
function wide(S, r) { var o = Object.assign({}, r), was, n = 0; do { was = o.t0 + "," + o.t1; for (var st = r.s0; st <= r.s1; st++) for (var v = 0; v < 2; v++) { if (r.s0 === r.s1 && v !== r.v) continue; o.t0 = Math.min(o.t0, edgeOf(S, st, v, o.t0)); o.t1 = Math.max(o.t1, edgeOf(S, st, v, o.t1, true)); } } while (was !== o.t0 + "," + o.t1 && n++ < 50); return o; }
function copy(S, sel) { sel = wide(S, sel); var out = { len: sel.t1 - sel.t0, staves: [] }; for (var st = sel.s0; st <= sel.s1; st++) out.staves.push(sel.s0 === sel.s1 ? [take(S, st, sel.v, sel.t0, sel.t1)] : [take(S, st, 0, sel.t0, sel.t1), take(S, st, 1, sel.t0, sel.t1)]); return out; }
function paste(S, clip, st, v, t) {
  t = edgeOf(S, st, v, t);
  var lost = 0; clip.staves.forEach(function (vs, k) { if (st + k >= S.staves.length) { lost++; return; } var I = info(S), e = I[I.length - 1]; while (e.t + e.len < t + clip.len && S.bars.length < 999) { addBar(S); I = info(S); e = I[I.length - 1]; } vs.forEach(function (l, j) { var vv = vs.length === 1 ? v : j, J = info(S, st + k), at = 0; while (at < J.length - 1 && J[at + 1].t <= t + EPS) at++; clear(S, st + k, vv, t, t + clip.len * J[at].r / (l.length && l[0].r || 1)); lost += drop(S, st + k, vv, t, l); }); }); return lost;
}
// Does something with every note or rest that starts inside a selection.
function each(S, sel, f) { for (var st = sel.s0; st <= sel.s1; st++) for (var v = 0; v < 2; v++) { if (sel.s0 === sel.s1 && v !== sel.v) continue; info(S, st).forEach(function (J, bar) { if (J.t >= sel.t1 - EPS || J.t + J.whole <= sel.t0 + EPS) return; var t = J.t; S.staves[st].bars[bar][v].forEach(function (x, i) { if (t >= sel.t0 - 0.01 && t < sel.t1 - 0.01) f(x, { st: st, v: v, bar: bar, i: i }, J); t += dur(x) * J.r; }); }); } }

// ---- What a letter means here: the key, and the sharps and flats that came before it in the bar
function letter(S, p, s, near, tick) {
  var kind = INST[S.staves[p.st].inst].drum; if (kind) return drumKey(s, kind);
  var I = info(S)[p.bar], from = near ? pos(near.n[near.n.length - 1]) : CLEFS[S.staves[p.st].clef].mid - 4, best = null; for (var q = from - 3; q <= from + 3; q++) if (mod(q, 7) === s) best = q; while (best > 61) best -= 7; while (best < 0) best += 7; var n = at(best, 0); n.a = accidentalAt(S, p, n, tick, I.k[0]); return n;
}
function accidentalAt(S, p, n, tick, k) {
  var a = keyAlter(k, n.s), when = -1, J = info(S, p.st)[p.bar]; (J.cuts || []).forEach(function (c) { if (c <= tick + EPS) when = c - EPS; }); for (var v = 0; v < 2; v++) { var t = 0; S.staves[p.st].bars[p.bar][v].forEach(function (x) { if (t < tick - 0.01 && t >= when) x.n.forEach(function (m) { if (m.s === n.s && m.o === n.o) { a = m.a; when = t; } }); t += dur(x); }); } return a;
}
// Which notes of a bar get a sharp, flat or natural in front, in print. The answer: { "voice.item.note": true }
function accidentals(S, st, bar, k) {
  var out = {}, now = {}, list = [], tied = [{}, {}]; for (var v = 0; v < 2; v++) { var t = 0; S.staves[st].bars[bar][v].forEach(function (x, i) { list.push([t, v, i, x]); t += dur(x); }); if (bar) { var q = S.staves[st].bars[bar - 1][v], e = q[q.length - 1]; if (e) e.n.forEach(function (n) { if (n.l) tied[v][midi(n)] = 1; }); } }
  var tm = S.staves[st].tm, cuts = tm && tm[bar] && tm[bar].h === "run" ? info(S, st)[bar].cuts.slice() : []; if (INST[S.staves[st].inst].drum) return out;
  list.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).forEach(function (y) { while (cuts.length && y[0] >= cuts[0] - EPS) { cuts.shift(); now = {}; } var see = function (n, key) { var id = n.s + "." + n.o, have = now[id] === undefined ? keyAlter(k, n.s) : now[id]; if (n.a !== have) { out[key] = true; now[id] = n.a; } };
    if (y[3].g) y[3].g.n.forEach(function (n, j) { see(n, y[1] + "." + y[2] + ".g" + j); }); y[3].n.forEach(function (n, j) { if (y[2] === 0 && tied[y[1]][midi(n)]) return; see(n, y[1] + "." + y[2] + "." + j); }); }); return out;
}
// Notes with flags that belong to one beat, or to one tuplet, are joined by beams. J: the bar.
function beams(l, J) {
  var out = [], cur = [], t = 0, m = J.m, L = barLen(m), ends = [], e = 0, slot = null; groups(m).forEach(function (g) { e += g; ends.push(e); });
  l.forEach(function (x, i) { var p = t + (J.run ? J.at : 0), n = Math.floor((p + EPS) / L), r = p - n * L, k = 0; while (k < ends.length - 1 && r >= ends[k] - EPS) k++; var s = x.t ? "t" + x.t : n + "." + k, ok = x.n.length && x.b < Q; if (!ok || x.bm === "s" || (s !== slot && x.bm !== "j")) { if (cur.length > 1) out.push(cur); cur = []; } slot = s; if (ok) cur.push(i); t += dur(x); }); if (cur.length > 1) out.push(cur); return out;
}
// The score as the players read it: a clarinet in B flat sees its notes one step higher than they sound.
// A chord symbol, moved the same way as the notes: Am7 and C/E go along when the music goes to another key.
function shiftChord(c, steps, semis) { if (semis % 12 === 0 && steps % 7 === 0) return c; return c.replace(/^([A-G])(bb|b|##|#)?|\/([A-G])(bb|b|##|#)?$/g, function (all, x, xa, y, ya) { var a = xa || ya || "", n = shift({ s: STEPS.indexOf(x || y), o: 5, a: a[0] === "#" ? a.length : -a.length }, steps, semis, 0); if (Math.abs(n.a) > 1 || /^(B#|E#|Cb|Fb)$/.test(STEPS[n.s] + ["", "b", "", "#"][n.a + 2])) n = spell(midi(n), n.a > 0 ? 1 : -1); return (y ? "/" : "") + STEPS[n.s] + (n.a > 0 ? "#" : n.a < 0 ? "b" : ""); }); }
// In keys with too many sharps or flats a player gets the other name: a step more or less.
var backOf = function (f) { return f > 7 ? 1 : f < -7 ? -1 : 0; };
function written(S) {
  var W = clone(S); W.staves.forEach(function (s) { var tr = INST[s.inst].tr; s.keys = info(S).map(function (I) { var f = I.k[0] + tr[2]; return f - 12 * backOf(f); }); if (!tr[1]) return; s.bars.forEach(function (b, bar) { var back = backOf(info(S)[bar].k[0] + tr[2]); b.forEach(function (l) { l.forEach(function (x) { if (x.ch) x.ch = shiftChord(x.ch, tr[0] + back, tr[1]); if (x.g) x.g.n = x.g.n.map(function (n) { return shift(n, tr[0] + back, tr[1], s.keys[bar]); }); x.n = x.n.map(function (n) { var r = shift(n, tr[0] + back, tr[1], s.keys[bar]); if (n.l) r.l = 1; if (n.h) r.h = n.h; return r; }); }); }); }); }); return W;
}

// ---- In words
var and = function (l) { return l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1]; };
var MSAY = { staccato: "staccato", tenuto: "tenuto", accent: "accent", marcato: "marcato", fermata: "fermata", trill: "trill", mordent: "mordent", turn: "turn", down: "down bow", up: "up bow", breath: "breath after it", scoop: "scoop", plop: "plop", bend: "bend", shake: "shake", fall: "fall", doit: "doit", gliss: "glissando to the next", ghost: "ghost note" };
function pitches(x) { return x.n.length > 1 ? x.n.map(function (n) { return noteName(n); }).join(", ") + ", chord" : noteName(x.n[0]); }
function extras(x) {
  var w = [], kin = x.g && x.n.length && x.n[0].p && x.g.k === "a" && x.g.n.length < 4 && x.g.n.every(function (n) { return midi(n) === midi(x.n[0]) && n.h === x.n[0].h; }); if (x.sk) w.push({ R: "right hand", L: "left hand", B: "both hands" }[x.sk]); if (kin) w.push(["flam", "drag", "ruff"][x.g.n.length - 1]); else if (x.g) w.push((x.g.k === "p" ? "long grace note" : "grace note") + (x.g.n.length > 1 ? "s " : " ") + x.g.n.map(function (n) { return noteName(n); }).join(", ") + " before it"); x.n.forEach(function (n) { if (n.h && !(n.p && drum(n)[2] === n.h) && w.indexOf(HEADS[n.h]) < 0) w.push(HEADS[n.h]); }); if (x.tr === 4) w.push("buzz roll"); else if (x.tr === 1 && x.n[0].p) w.push("diddle"); else if (x.tr) w.push("tremolo, " + x.tr + (x.tr > 1 ? " strokes" : " stroke"));
  if (x.n.some(function (n) { return n.l; })) w.push("tied to the next"); if (x.ss) w.push("slur starts"); if (x.se) w.push("slur ends"); (x.ar || []).forEach(function (a) { w.push(MSAY[a]); }); if (x.dy) w.push(DSAY[x.dy]); if (x.hs) w.push(x.hs === "<" ? "getting louder" : "getting softer"); if (x.he) w.push("hairpin ends"); if (x.ch) w.push("chord symbol " + sayChord(x.ch)); if (x.fn) w.push("harmony " + sayRoman(x.fn)); if (x.bm) w.push(x.bm === "s" ? "a new beam starts" : "beam goes on"); if (x.tx) w.push("words: " + x.tx); (x.ly || []).forEach(function (t, i) { if (t) w.push((i ? "verse " + (i + 1) + ": " : "sung: ") + t.replace(/-$/, "")); }); return w;
}
function sayChord(c) { return c.replace(/([A-G])##/g, "$1 double sharp ").replace(/([A-G])bb/g, "$1 double flat ").replace(/([A-G])#/g, "$1 sharp ").replace(/([A-G])b/g, "$1 flat ").replace(/mMaj9/g, " minor, major ninth ").replace(/alt/g, " altered ").replace(/mMaj7/g, " minor, major seventh ").replace(/maj/g, " major ").replace(/dim/g, " diminished ").replace(/aug|\+/g, " augmented ").replace(/sus/g, " suspended ").replace(/add/g, " added ").replace(/([A-G]|sharp |flat )m(?![a-z])/g, "$1 minor ").replace(/6\/9/g, " 6 9 ").replace(/\//g, " over ").replace(/b(\d)/g, " flat $1").replace(/#(\d)/g, " sharp $1").replace(/\s+/g, " ").trim(); }
// Roman numerals: capitals are major, small letters minor.
var RN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7 }, FIG = { 6: "first inversion", 64: "second inversion", 7: "seventh", 65: "seventh, first inversion", 43: "seventh, second inversion", 42: "seventh, third inversion", 2: "seventh, third inversion", 9: "ninth" };
function sayRoman(t) { return t.split("/").map(function (p) { var s = /^(It|Ger|Fr)(\d*)$/.exec(p); if (s) return { It: "Italian", Ger: "German", Fr: "French" }[s[1]] + " augmented sixth"; var m = /^(b|#)?([iv]+)(\u00b0|\u00f8|\+)?(maj)?(\d*)$/i.exec(p); if (p === "N6" || p === "N") return "Neapolitan sixth"; if (!m || !RN[m[2].toLowerCase()]) return p; var big = m[2] === m[2].toUpperCase(); return (m[1] ? (m[1] === "b" ? "flat " : "sharp ") : "") + RN[m[2].toLowerCase()] + (m[3] === "\u00b0" ? " diminished" : m[3] === "\u00f8" ? " half diminished" : m[3] === "+" ? " augmented" : !big ? " minor" : m[5] && m[5] !== "6" && m[5] !== "64" ? "" : " major") + (m[4] ? " major" : "") + (m[5] ? (m[4] ? " " : m[5] === "7" || m[5] === "9" ? " " : ", ") + (FIG[m[5]] || m[5]) : ""); }).join(", of "); }
function describe(x, detail) { if (x.whole) return "Empty bar"; var s = x.n.length ? pitches(x) + ", " + lenName(x) : lenName(x) + " rest"; s = s[0].toUpperCase() + s.slice(1); if (detail === "brief") return s; var e = extras(x); return s + (e.length ? ", " + e.join(", ") : ""); }
// Where in the bar: J is the bar (or only its time). In groups and in compound time the small notes are counted.
var ORDS = ["", "", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth"];
function beatText(t, J) {
  var m = J.m || J, L = barLen(m), p = J.run ? t + J.at : t, unit = 384 / m[1], n = 0, r; if (J.run) p = p % L; r = p;
  if (Array.isArray(m[2])) { while (n < m[2].length - 1 && r >= m[2][n] * unit - EPS) r -= m[2][n++] * unit; } else { var b = beatOf(m); n = Math.floor((p + EPS) / b); r = p - n * b; if (!compound(m)) return "beat " + (n + 1) + (r < 0.02 ? "" : Math.abs(r - b / 2) < 0.02 ? " and a half" : Math.abs(r - b / 4) < 0.02 ? " and a quarter" : Math.abs(r - b * 3 / 4) < 0.02 ? " and three quarters" : ", a little after"); }
  var k = Math.floor((r + EPS) / unit); return "beat " + (n + 1) + (k ? ", " + (ORDS[k + 1] || (k + 1) + "th") + " " + LNAME[unit] : "") + (r - k * unit > 0.02 ? ", a little after" : "");
}
function barText(B, I) {
  var w = []; if (B.rm) w.push("rehearsal mark " + B.rm); if (B.m) w.push(timeName(B.m) + (B.m[2] === "c" ? "" : " time")); if (B.k) w.push(keyName(B.k)); if (B.tp) w.push("tempo " + (B.tu ? unitName(B.tu) + " " : "") + B.tp); if (B.mm) w.push("new speed: the old " + unitName(B.mm[0]) + " is the new " + unitName(B.mm[1])); if (B.ra) w.push((B.ra[2] === "a" ? "getting faster" : "getting slower") + " to " + B.ra[0] + " over " + B.ra[1] + (B.ra[1] > 1 ? " bars" : " bar")); if (B.tt) w.push(B.tt); if (B.rs) w.push("repeat starts"); if (B.v) w.push(B.v === 1 ? "first ending" : "second ending"); if (B.re) w.push("repeat ends"); if (B.bl) w.push(B.bl === "final" ? "final bar line" : "double bar line"); (B.nav || []).forEach(function (n) { w.push(JUMPS.filter(function (j) { return j[0] === n; })[0][1].split(":")[0]); }); if (B.len && B.len !== barLen(I.all || I.m)) w.push(B.len < barLen(I.all || I.m) ? "short bar" : "long bar"); return w;
}
// ---- Tempo. A tempo counts the beat of the time, or another note (tu, in ticks). mm: the old note is as long as the new one.
// ra: [tempo at the end, over how many bars, "r" slower or "a" faster]. Gives quarters a minute at the start and end of every bar.
var UNITS = [[24, "sixteenth"], [48, "eighth"], [72, "dotted eighth"], [96, "quarter"], [144, "dotted quarter"], [192, "half"], [288, "dotted half"], [384, "whole"]], unitName = function (u) { return (UNITS.filter(function (x) { return x[0] === u; })[0] || [0, "beat"])[1]; };
function tempoMap(S) {
  var I = info(S), unit = S.tu || beatOf(I[0].m), q = S.tempo * unit / 96, ramp = null; return S.bars.map(function (b, i) {
    if (i && b.tp) { unit = b.tu || beatOf(I[i].m); q = b.tp * unit / 96; ramp = null; } else if (i && b.mm) { q = clamp(q * b.mm[1] / b.mm[0], 8, 1200); unit = b.mm[1]; ramp = null; }
    if (b.ra) { var len = 0; for (var j = i; j < Math.min(S.bars.length, i + b.ra[1]); j++) len += I[j].len; ramp = { a: q, b: b.ra[0] * unit / 96, t: I[i].t, len: len }; } var o = [q, q]; if (ramp) { var at = function (t) { return ramp.a + (ramp.b - ramp.a) * Math.min(1, (t - ramp.t) / ramp.len); }; o = [at(I[i].t), at(I[i].t + I[i].len)]; q = o[1]; if (I[i].t + I[i].len >= ramp.t + ramp.len - EPS) ramp = null; } return o; });
}

// ---- The order in which the bars are played: repeats, first and second endings, D.C. and D.S.
function order(S) {
  var B = S.bars, out = [], i = 0, start = 0, pass = 1, jumped = null, guard = 0, has = function (b, n) { return b.nav && b.nav.indexOf(n) >= 0; }, where = function (n) { for (var j = 0; j < B.length; j++) if (has(B[j], n)) return j; return -1; };
  while (i < B.length && guard++ < 4000) {
    var b = B[i]; if (b.rs && start !== i) { start = i; pass = 1; }
    if (b.v && !jumped && b.v !== Math.min(2, pass)) { i++; continue; } if (b.v === 1 && jumped) { i++; continue; }
    out.push(i); if (jumped && has(b, "fine") && /f$/.test(jumped)) break; if (jumped && has(b, "tocoda") && /.c$/.test(jumped) && jumped !== "dc" && where("coda") >= 0) { i = where("coda"); jumped = "over"; continue; }
    if (b.re && !jumped && pass < (b.re === true ? 2 : b.re)) { pass++; i = start; continue; } if (b.re) { start = i + 1; pass = 1; }
    if (!jumped) { var j = (b.nav || []).filter(function (n) { return /^d[cs]/.test(n); })[0]; if (j) { jumped = j; i = j[1] === "s" ? Math.max(0, where("segno")) : 0; continue; } } i++;
  }
  return out.length ? out : B.map(function (_b, k) { return k; });   // only second endings are left: straight through
}

// ---- Whatever is in a file, a score that comes out of here can be shown and played.
function tidy(S) {
  if (!S || typeof S !== "object" || !Array.isArray(S.bars) || !Array.isArray(S.staves)) return null; var str = function (x, n) { return typeof x === "string" ? x.replace(/[\u0000-\u001f]/g, " ").slice(0, n) : ""; }, num = function (x, a, b, d) { return typeof x === "number" && isFinite(x) ? clamp(Math.round(x), a, b) : d; };
  var time = function (m) { return Array.isArray(m) ? readTime(timeText([num(m[0], 1, 32, 4), m[1], Array.isArray(m[2]) && m[2].length > 1 && m[2].length < 33 && m[2].every(function (x) { return x > 0 && Math.round(x) === x; }) && m[2].reduce(function (a, b) { return a + b; }, 0) === m[0] || m[2] === "c" ? m[2] : null])) : null; }, unit = function (u) { return UNITS.some(function (x) { return x[0] === u; }) ? u : 0; };
  var o = { title: str(S.title, 100), composer: str(S.composer, 100), tempo: num(S.tempo, 20, 300, 100), swing: S.swing === 16 ? 16 : !!S.swing, bars: [], staves: [] }; if (unit(S.tu)) o.tu = S.tu;
  S.bars.slice(0, 999).forEach(function (b) {
    b = b || {}; var c = {}; if (time(b.m)) c.m = time(b.m); if (Array.isArray(b.k)) c.k = [num(b.k[0], -7, 7, 0), MODES[b.k[1]] === undefined ? "major" : b.k[1]]; if (typeof b.len === "number" && b.len >= 3) c.len = Math.min(3072, Math.round(b.len / 3) * 3);
    if (b.rs) c.rs = true; if (b.re) c.re = typeof b.re === "number" ? num(b.re, 2, 9, 2) : 2; if (b.v === 1 || b.v === 2) c.v = b.v; if (b.bl === "double" || b.bl === "final") c.bl = b.bl; if (b.rm) c.rm = str(b.rm, 12); if (b.tp) { c.tp = num(b.tp, 20, 300, 100); if (unit(b.tu)) c.tu = b.tu; } else if (Array.isArray(b.mm) && unit(b.mm[0]) && unit(b.mm[1]) && b.mm[0] !== b.mm[1]) c.mm = [b.mm[0], b.mm[1]]; if (Array.isArray(b.ra) && b.ra[0] > 0) c.ra = [num(b.ra[0], 20, 300, 100), num(b.ra[1], 1, 64, 1), b.ra[2] === "a" ? "a" : "r"]; if (b.tt) c.tt = str(b.tt, 60); if (Array.isArray(b.nav)) { c.nav = JUMPS.map(function (j) { return j[0]; }).filter(function (j) { return b.nav.indexOf(j) >= 0; }); if (!c.nav.length) delete c.nav; } o.bars.push(c);
  });
  if (!o.bars.length) o.bars.push({}); tidyMarks(o); var I = info(o);
  S.staves.slice(0, 40).forEach(function (s) {
    if (!s || !Array.isArray(s.bars)) return; var id = INST[s.inst] ? s.inst : "piano", dc = INST[id].drum ? INST[id].clefs[0] : "", r = { inst: id, name: str(s.name, 60) || INST[id].name, clef: dc || (CLEFS[s.clef] && !/^(perc|line)$/.test(s.clef) ? s.clef : "treble"), vol: num(s.vol, 0, 120, 80), mute: !!s.mute, solo: !!s.solo, brace: !!s.brace, bars: [] }; if (s.second) r.second = true; if (INST[id].drum && s.kit) { var kt = (typeof SBK !== "undefined" ? SBK : require("./kits.js")).clean(s.kit, INST[id].drum); if (kt) r.kit = kt; } o.staves.push(r); if (Array.isArray(s.tm)) { r.tm = o.bars.map(function (_b, i) { var y = s.tm[i], m = y && typeof y === "object" ? time(y.m) : null; return m ? { m: m, h: y.h === "run" ? "run" : "fit" } : null; }); if (!r.tm.some(Boolean)) delete r.tm; }
    info(o, o.staves.length - 1).forEach(function (J, bar) { r.bars.push([0, 1].map(function (v) {
      var l = s.bars[bar] && Array.isArray(s.bars[bar][v]) ? s.bars[bar][v] : [], total = 0; l = l.map(tidyItem).filter(Boolean); for (var i = 0; i < l.length; i++) { var g = group(l, i); if (g) { var d = 0, r0 = l[g[0]].r, ok = true; for (var j = g[0]; j <= g[1]; j++) { d += dur(l[j]); if (!same(l[j].r, r0)) ok = false; if (l[j].u) { var h = inner(l, j), e = 0; for (var y = h[0]; y <= h[1]; y++) { e += dur(l[y]) / fac({ t: 1, r: r0 }); if (!same(l[y].q, l[j].q)) ok = false; } if (Math.abs(e / 3 - Math.round(e / 3)) > 0.001) ok = false; } } if (!ok || Math.abs(d / 3 - Math.round(d / 3)) > 0.001) for (j = g[0]; j <= g[1]; j++) tag(l[j]); i = g[1]; } }
      l.forEach(function (x) { total += dur(x); }); if (l.length && Math.abs(total - J.len) > 0.02) { var keep = []; total = 0; l.every(function (x) { if (x.t || total + dur(x) > J.len) return false; keep.push(x); total += dur(x); return true; }); l = keep.concat(rests(total, J.len, J)); } return l; })); });
  });
  if (!o.staves.length) addInstrument(o, "piano"); o.staves[o.staves.length - 1].brace = false; mend(o); return o;
}
// Dots make small notes that must still be there: a hundred twenty-eighth is the smallest.
var maxDots = function (b) { return b >= 24 ? 3 : b >= 12 ? 2 : b >= 6 ? 1 : 0; };
function tidyItem(x) {
  if (!x || !LNAME[x.b]) return null; var ratio = function (r) { return Array.isArray(r) && r[0] > 1 && r[0] < 33 && r[1] > 0 && r[1] < 33 && r[0] % 1 === 0 && r[1] % 1 === 0 && !(r[0] === 3 && r[1] === 2) ? [r[0], r[1]] : null; }, one = function (n) { if (!n || !(n.s >= 0 && n.s < 7 && n.o >= 0 && n.o <= 9)) return null; var m = { s: Math.round(n.s) % 7, o: Math.round(n.o), a: clamp(Math.round(n.a) || 0, -2, 2) }; if (n.l) m.l = 1; if (HEADS[n.h]) m.h = n.h; if (KITS[n.p] && typeof n.p === "string") m.p = n.p; return m; }; var s = function (t, n) { return typeof t === "string" ? t.replace(/[\u0000-\u001f]/g, " ").slice(0, n) : ""; }, y = { b: x.b, d: clamp(Math.round(x.d) || 0, 0, maxDots(x.b)), t: x.t > 0 ? Math.round(x.t) : 0, n: [] }, have = {}; if (y.t && ratio(x.r)) y.r = ratio(x.r); if (y.t && x.u > 0) { y.u = Math.round(x.u); if (ratio(x.q)) y.q = ratio(x.q); }
  (Array.isArray(x.n) ? x.n : []).slice(0, 12).forEach(function (n) { var m = one(n); if (m && !have[pos(m) + "." + m.a]) { have[pos(m) + "." + m.a] = 1; y.n.push(m); } });
  if (Array.isArray(x.ar)) { y.ar = MARKS.map(function (a) { return a[0]; }).filter(function (a) { return x.ar.indexOf(a) >= 0; }); if (!y.ar.length) delete y.ar; } if (DSAY[x.dy]) y.dy = x.dy; if (x.tx) y.tx = s(x.tx, 80); if (x.ch) y.ch = s(x.ch, 20); if (x.fn) y.fn = s(x.fn, 16); if (x.tr > 0 && y.n.length) y.tr = clamp(Math.round(x.tr), 1, 4); if (/^[RLB]$/.test(x.sk) && y.n.length) y.sk = x.sk; if (x.bm === "s" || x.bm === "j") y.bm = x.bm; if (x.g && Array.isArray(x.g.n) && y.n.length) { var gn = x.g.n.slice(0, 8).map(one).filter(Boolean); gn.forEach(function (n) { delete n.l; }); if (gn.length) y.g = { k: x.g.k === "p" ? "p" : "a", n: gn }; } if (Array.isArray(x.ly)) { y.ly = x.ly.slice(0, 4).map(function (t) { return s(t, 40); }); if (!y.ly.some(Boolean)) delete y.ly; } if (x.ss) y.ss = 1; if (x.se) y.se = 1; if (x.hs === "<" || x.hs === ">") y.hs = x.hs; if (x.he) y.he = 1; return y;
}
return { Q: Q, STEPS: STEPS, SEMI: SEMI, LEN: LEN, LENS: LENS, LNAME: LNAME, TNAME: TNAME, NORMAL: NORMAL, KITS: KITS, places: places, gm: gm, drumKey: drumKey, backOf: backOf, HEADS: HEADS, MODES: MODES, MODENAMES: MODENAMES, UNITS: UNITS, unitName: unitName, drum: drum, drumAt: drumAt, fifth: fifth, tonic: tonic, fac: fac, tag: tag, tupName: tupName, inner: inner, same: same, timeName: timeName, readTime: readTime, timeText: timeText, groups: groups, shown: shown, absOf: absOf, findIn: findIn, tuplet: tuplet, bare: bare, walk: walk, pourOut: pourOut, pourIn: pourIn, ownTime: ownTime, ownEnd: ownEnd, tempoMap: tempoMap, maxDots: maxDots, take: take, sayRoman: sayRoman, INSTRUMENTS: INSTRUMENTS, INST: INST, CLEFS: CLEFS, MARKS: MARKS, DYN: DYN, DSAY: DSAY, JUMPS: JUMPS, METERS: METERS, clone: clone, mod: mod, clamp: clamp, midi: midi, pos: pos, at: at, keyAlter: keyAlter, spell: spell, shift: shift, shiftChord: shiftChord, wide: wide, noteName: noteName, keyName: keyName, keyLong: keyLong,
  full: full, dur: dur, lenName: lenName, barLen: barLen, compound: compound, beatOf: beatOf, rests: rests, pieces: pieces, create: create, addInstrument: addInstrument, info: info, addBar: addBar, cutBars: cutBars, tidyMarks: tidyMarks, items: items, item: item, tickOf: tickOf, length: length, find: find, findAbs: findAbs, step: step, lastNote: lastNote, group: group, splice: splice, write: write, writeAt: writeAt, erase: erase, mend: mend, reflow: reflow,
  copy: copy, paste: paste, clear: clear, each: each, letter: letter, accidentals: accidentals, beams: beams, written: written, and: and, extras: extras, sayChord: sayChord, describe: describe, beatText: beatText, barText: barText, order: order, tidy: tidy };
})();
if (typeof module !== "undefined") module.exports = SBM;
