# Score by Ear

Write sheet music with the keyboard, and hear every note, chord and mark spoken. Made for blind and sighted
musicians alike. It works in the manner of Sibelius, and many keys are the same, but it is a program of its own.
For Windows, Linux and Android, and it also runs in a web browser.

## What it does

- **Write** notes, chords, rests, dots, ties and slurs, with two voices on every staff.
- **Rhythm**: notes from a double whole note down to a hundred twenty-eighth, up to three dots, any tuplet, tuplets
  inside tuplets, grace notes, tremolo, beams of your own, and cross, diamond, triangle and slash note heads.
- **Time**: any time signature, such as 11/16 or 3+2+2/8, common time and cut time. One staff can have a time of its
  own, with its own bar lines or stretched to the bar, so 3/4 can go against 4/4.
- **Theory**: names every note, interval and chord in its key, with Roman numerals. Reads the harmony of a whole
  score, finds the key, checks for parallel fifths and octaves, writes scales and chords, knows the old modes, and
  turns melodies backwards or upside down.
- **Marching band**: snare line, tenors, bass drum line, cymbal line, front ensemble, flutes, horns and marching
  brass, each with its own staff and sound. Sticking, flams, drags, diddles, buzz rolls and rim shots, all forty
  rudiments written as notes, and an explanation of about a hundred marching words.
- **Jazz**: scoops, falls, bends, shakes and ghost notes that you hear; progressions such as the blues in any key;
  scales for every chord; and a walking bass, piano or guitar chords and drums made from your chord symbols.
- **Learn a song by ear**: open a sound file, play it slower with the same pitch, repeat a part, get hints, check what
  you wrote, or let the app write a first draft of the notes. YouTube videos play in YouTube's own player.
- **Drum kits**: jazz, bebop, brushes, rock, funk, old drum machines and more; snare lines, bass lines in five other sets of sizes,
  tenors, cymbals and congas; and your own kits, where you change every drum.
- **Tempo**: a beat of any note, slowly faster and slower, and a new speed made from the old one.
- **71 instruments**, from piano, guitar and singers to strings, woodwinds, brass, mallets, timpani, drums, a jazz rhythm section and a whole marching band. Clarinets, trumpets and
  others are printed with the notes their players read.
- **Signs**: staccato, accents, fermatas, trills, bowings, dynamics, getting louder and softer, tempo, repeats,
  first and second endings, D.C., D.S., coda, and rehearsal marks.
- **Words** to sing in up to four verses, chord symbols, and other words above the notes.
- **Listen** from any place, one bar, one staff, or everything that sounds at one moment, with its chord name.
  There is a mixer, a metronome and swing.
- **Copy, paste, repeat, transpose and undo**, for a few notes or the whole score.
- **Print** a PDF with real sheet music, for everybody or for one player.
- **Trade scores with Sibelius** and others, such as MuseScore, Finale and Dorico: open and save MusicXML.
- **Save** as MIDI, or as a 24-bit WAV sound file.

Three old songs, a study in two times, a street beat for a drumline and a blues for a jazz quartet are there to look at and try things on.

## The most important keys

- C, D, E, F, G, A, B: write a note. 0: a rest. 1 to 6: from a thirty-second to a whole note. Period: a dot.
- Up, Down: one step. With Control: an octave. With Control Shift: half a step. 7, 8, 9: natural, sharp, flat.
- Shift with 2 to 8, or with a letter: add a note to the chord. Control 3: triplet, and Control 2 to 9 the other tuplets. J: tie. S: slur.
- Left, Right: note by note. With Control: bar by bar. Page Up, Page Down: other staffs. N: go to a bar.
- Shift with the arrows: choose. Control C, X, V, Z, Y: copy, cut, paste, undo, and do again. R: repeat.
- Space: play from here, or stop. P: from the start. V: read this bar. W: where am I. U: what sounds here.
- M: marks. Y: dynamics. L: bars and repeats. K: key. T: time. Shift R: rhythm. Shift T: tempo. Z: theory. Shift M: marching band. Shift J: jazz. Shift K: drum kits.
- Shift L: learn a song by ear. Shift P: play or stop the chosen part of the song while you write.
  I: instruments. Control L: words to sing.
- Control S: print and save. Control O: my scores, and open a file.

F1 is help, with all keys. On a phone, use the buttons below the notes.

## Songs from a sound file

Shift L opens MP3, WAV, OGG, FLAC and M4A files of up to 15 minutes. The written notes are a first draft. In our tests
with music made by the app itself, one instrument alone came out about 90 percent right, and the melody of a small band
about 70 percent. Real recordings are harder. Listen to the draft and correct it. YouTube does not let other programs
take out the sound of a video, so hints and written notes need a sound file. Use music that you may use.

## Scores from Sibelius

In Sibelius, choose File, Export, MusicXML. Then open that file in My scores. The other way, save as MusicXML
here, and open that file in Sibelius. Files that end in `.sib` can only be opened by Sibelius itself. When a
file has something that Score by Ear does not know, it says what it left out.

This version does not have more than two voices on one staff, clefs that change in the middle of a piece, quarter
tones, tremolo between two notes, or third endings.

## What speaks

Your screen reader, or the computer's or phone's own voice, or nothing. It is made for Linda and Orca on Linux,
NVDA, JAWS and Narrator on Windows, and TalkBack on Android. Large text, high contrast and a picture of the music
are there too.

Everything is saved by itself, and stays on your device. Only the YouTube player, which opens on a web page, uses the internet. It makes all its
own sounds; there are no recordings in it.

## Install

Every release has:

- Windows: `ScoreByEar-Setup.exe`, or `ScoreByEar-Windows.zip`.
- Linux: `ScoreByEar-Linux-Installer.sh`. Run `bash ScoreByEar-Linux-Installer.sh`. It works on Arch, Debian,
  Ubuntu, Fedora and NixOS (Sona).
- Android: `ScoreByEar.apk`.
- Web: `ScoreByEar-Web.zip`. Unpack it, and open `index.html`.

## Tests

`node tests/test_core.js` checks writing, copy and paste, undo, the order of repeats, every instrument, and the
MusicXML, MIDI, WAV and PDF files, on the examples and on many random scores. The other files in `tests` run the
windows on a hidden screen, listen to what a screen reader gets, and try the Linux download on each Linux family.

Copyright (C) 2026 Carol and Josh (jhdrummer3). GNU AGPL version 3 or later.

The music symbols come from the Bravura font, Copyright (c) Steinberg Media Technologies GmbH, under the SIL
Open Font License; see `www/OFL.txt`. Sibelius is a trademark of Avid. This program is not made by Avid.
