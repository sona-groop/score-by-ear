// SPDX-License-Identifier: AGPL-3.0-or-later
// Score by Ear for Windows, Android and a web browser. The app itself (score.js) and its sounds (synth.js) are
// shared with Linux; this file shows the pages, plays, speaks, copies, pastes and saves.
// Copyright (C) 2026 Carol and Josh (jhdrummer3).
"use strict";
const $ = id => document.getElementById(id), KEY = "score-by-ear";
// ---- The host: Windows (Electron), Android, or nothing (a web page)
const host = (() => {
  if (window.AppHost) return window.AppHost;
  const n = window.AppNative;
  if (n && n.request) {
    const waiting = {}; let next = 1;
    window.appReply = (id, ok, data) => { const w = waiting[id]; if (!w) return; delete waiting[id]; let v = data; try { v = JSON.parse(data); } catch (e) { /* text */ } ok ? w.res(v) : w.rej(new Error(String(v))); };
    return { platform: "android", call: (m, a) => new Promise((res, rej) => { const id = next++; waiting[id] = { res, rej }; n.request(id, m, JSON.stringify(a || {})); }), screenReader: () => !!(n.isScreenReaderOn && n.isScreenReaderOn()) };
  }
  return { platform: "web", screenReader: () => true, call: () => Promise.reject(new Error("not here")) };
})();
const WINDOWS = host.platform === "windows", ANDROID = host.platform === "android", TEST = !!host.test;
let stored = null; try { stored = JSON.parse(localStorage.getItem(KEY)); } catch (e) { stored = null; }
const player = { cur: null, wait: 0, note: null };
const plat = { name: host.platform, canQuit: WINDOWS, touch: ANDROID || (!WINDOWS && matchMedia("(pointer: coarse)").matches), position: () => position(), saveTo: WINDOWS ? "The file goes in your Music folder, in the folder Score by Ear." : ANDROID ? "The phone asks where to put the file." : "The browser puts the file with your downloads." };
const G = SB.newApp(stored, plat);
function persist() { G.dirty = false; try { localStorage.setItem(KEY, JSON.stringify(G.store)); } catch (e) { console.log("not saved: " + e); } }

// ---- Sound
let ac = null; const uiBuf = {};
function audio() { if (!ac) { const A = window.AudioContext || window.webkitAudioContext; try { ac = new A({ sampleRate: SBY.RATE }); } catch (e) { try { ac = new A(); } catch (e2) { return null; } } } if (ac.state === "suspended") ac.resume(); return ac; }
function buffer(b) { const x = ac.createBuffer(2, b.l.length, SBY.RATE); x.copyToChannel(b.l, 0); x.copyToChannel(b.r, 1); return x; }
function source(b, vol) { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; g.gain.value = vol; s.connect(g).connect(ac.destination); s.gainNode = g; return s; }
function fade(s, secs) { if (!s) return; try { s.gainNode.gain.setTargetAtTime(0, ac.currentTime, secs / 3); s.stop(ac.currentTime + secs * 2); } catch (e) { /* it is over */ } }
const vol = () => G.S.volume / 80;
function playNotes(e) { if (!audio()) return; fade(player.note, 0.05); player.note = source(buffer(SBY.notes(e.notes, e.inst, e.kit)), vol()); player.note.start(); }
function playUi(name) { if (!audio()) return; if (!uiBuf[name]) uiBuf[name] = buffer(SBY.ui(name)); source(uiBuf[name], vol() * 0.7).start(); }
function position() { const c = player.cur; return c ? Math.max(0, ac.currentTime - c.t0) : 0; }
// The music is made piece by piece, a little ahead of what you hear, so a long score starts at once.
function playScore(R) {
  if (!audio()) return; stopScore(); fade(player.note, 0.05); player.note = null; const g = ac.createGain(); g.gain.value = vol(); g.connect(ac.destination);
  const c = player.cur = { R, g, parts: [], made: 0, end: R.secs + 2.5, t0: 0 }; more(c); c.timer = setInterval(() => { more(c); if (position() > c.R.secs + 1.2 && player.cur === c) { stopScore(1.5); run(SB.act(G, "ended")); } }, 250);
}
function more(c) {
  while (c.made < c.end && (!c.made || c.made < position() + 9)) { const to = Math.min(c.end, c.made + (c.made ? 12 : 5)), b = buffer(SBY.render(c.R, c.made, to)); if (!c.t0) c.t0 = ac.currentTime + 0.06; const s = ac.createBufferSource(), late = ac.currentTime - (c.t0 + c.made); s.buffer = b; s.connect(c.g); s.start(Math.max(0, c.t0 + c.made), Math.max(0, late)); c.parts.push(s); if (c.parts.length > 4) c.parts.shift(); c.made = to; }
}
function stopScore(slow) { const c = player.cur; if (!c) return; player.cur = null; clearInterval(c.timer); c.g.gain.setTargetAtTime(0, ac.currentTime, slow ? 0.5 : 0.02); c.parts.forEach(s => { try { s.stop(ac.currentTime + (slow || 0.12)); } catch (e) { /* over */ } }); }
let duckTimer = 0;
function duck(text) { if (!G.S.duck || !player.cur || mode() === "off") return; const g = player.cur.g.gain; g.setTargetAtTime(vol() * 0.3, ac.currentTime, 0.05); clearTimeout(duckTimer); duckTimer = setTimeout(() => { if (player.cur) player.cur.g.gain.setTargetAtTime(vol(), ac.currentTime, 0.15); }, Math.min(6000, 600 + text.split(/\s+/).length * 330)); }

// ---- Speaking: your screen reader (it reads the line at the bottom), or the computer's own voice
const mode = () => G.S.talk === "auto" ? (host.screenReader() ? "reader" : "voice") : G.S.talk;
let odd = false;
function status(text) { odd = !odd; $("status").setAttribute("aria-live", mode() === "reader" ? "polite" : "off"); $("status").textContent = text + (odd ? "" : "\u00a0"); }
function speak(text, urgent) {
  if (ANDROID && window.AppNative.speak) window.AppNative.speak(text, G.S.rate, !!urgent);
  else if (window.speechSynthesis && !TEST) { if (urgent) speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = G.S.rate; u.lang = "en-US"; speechSynthesis.speak(u); }
}
function say(text, urgent, force) { status(text); duck(text); if (mode() === "voice" || (force && mode() === "off")) speak(text, urgent); }

// ---- What the app asks for
let said = false;
function run(evs, fromRow) {
  said = false;
  for (const e of evs || []) {
    if (e.say) { say(e.say, e.urgent || !said, e.force); said = true; }
    if (e.status) status(e.status);
    if (e.ui) playUi(e.ui);
    if (e.stop || e.notes || e.play) clearTimeout(player.late);
    if (e.stop) stopScore();
    if (e.late && mode() !== "off") { player.late = setTimeout(() => e.notes ? playNotes(e) : playScore(e.play), 1900 / G.S.rate); continue; }
    if (e.notes) playNotes(e);
    if (e.play) playScore(e.play);
    if (e.volume && player.cur) player.cur.g.gain.value = vol();
    if (e.save) setTimeout(() => saveFile(e), 60);
    if (e.open === "sound") openSound(); else if (e.open) openFile();
    if (e.work) setTimeout(() => run(SB.act(G, "work")), 5);
    if (e.tube) openTube(e.tube);
    if (e.quit) { persist(); host.call("quit", {}).catch(() => {}); }
  }
  if (G.dirty) persist();
  document.body.classList.toggle("contrast", !!G.S.contrast); document.body.classList.toggle("big", !!G.S.large);
  const zone = SB.takeFocus(G); if (G.pv !== shownPv) render();
  // From a button below the row, the focus stays there, and the chord is said.
  if (zone && fromRow) { const c = cells(zone)[SB.zoneCur(G, zone)]; if (c && !said) say(c.getAttribute("aria-label"), true); roll(zone); } else if (zone) focusCell(zone);
}
function act(a, value, fromRow) {
  audio();
  run(SB.act(G, a, value, values()), fromRow);
}
function values() { const v = {}; document.querySelectorAll("[data-entry]").forEach(e => { v[e.dataset.entry] = e.value; }); return v; }
async function saveFile(e) {
  let answer;
  try {
    const bytes = SB.file(G, e, new Date().toISOString().slice(0, 10));
    if (WINDOWS) answer = "Saved as " + await host.call("save", { name: e.name, bytes }) + ".";
    else if (ANDROID) {
      await host.call("saveStart", {}); for (let i = 0; i < bytes.length; i += 393216) { let s = ""; const part = bytes.subarray(i, i + 393216); for (let j = 0; j < part.length; j += 8192) s += String.fromCharCode.apply(null, part.subarray(j, j + 8192)); await host.call("saveChunk", { data: btoa(s) }); }
      answer = await host.call("saveEnd", { name: e.name, type: e.type }) === "yes" ? "Saved as " + e.name + "." : "Not saved.";
    } else { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([bytes], { type: e.type })); a.download = e.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); answer = "Saved as " + e.name + ", with your downloads."; }
  } catch (err) { console.log("save: " + err); answer = "Sorry, the file could not be saved."; }
  run(SB.act(G, "saved", answer));
}

// Opening a MusicXML file: Windows and the phone ask which one; a browser does the same.
const unpack = r => { if (!r || !r.data) return null; const t = atob(r.data), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return { name: r.name, bytes: b }; };
async function openFile() {
  let f = null;
  try {
    if (WINDOWS) f = await host.call("open", {});
    else if (ANDROID) { const r = await host.call("open", {}); f = unpack(r); }
    else f = await new Promise(res => { const i = document.createElement("input"); i.type = "file"; i.accept = ".musicxml,.xml,.mxl"; i.addEventListener("change", async () => { const x = i.files[0]; res(x ? { name: x.name, bytes: new Uint8Array(await x.arrayBuffer()) } : null); }); i.addEventListener("cancel", () => res(null)); i.click(); });
    if (f && f.bytes && !(f.bytes instanceof Uint8Array)) f.bytes = new Uint8Array(f.bytes);
  } catch (err) { console.log("open: " + err); f = { error: true }; }
  run(SB.act(G, "opened", f));
}

// Opening a sound file. The browser inside every system knows MP3, WAV, OGG, FLAC and M4A.
async function openSound() {
  let f = null, v = null;
  try {
    if (WINDOWS) f = await host.call("openSound", {});
    else if (ANDROID) f = await fetched(await host.call("openSound", {}));
    else f = await new Promise(res => { const i = document.createElement("input"); i.type = "file"; i.accept = "audio/*,video/*"; i.addEventListener("change", async () => { const x = i.files[0]; res(x ? { name: x.name, bytes: new Uint8Array(await x.arrayBuffer()) } : null); }); i.addEventListener("cancel", () => res(null)); i.click(); });
    if (f) v = await decode(f);
  } catch (err) { console.log("sound file: " + err); v = { error: true }; }
  run(SB.act(G, "heard", v));
}
const fetched = async r => r && r.song ? { name: r.name, bytes: new Uint8Array(await (await fetch("/song")).arrayBuffer()) } : null;
async function decode(f) {
  const u = f.bytes instanceof Uint8Array ? f.bytes : new Uint8Array(f.bytes), O = window.OfflineAudioContext || window.webkitOfflineAudioContext; status("Opening " + f.name + "."); const b = await new O(1, 1, SBW.RATE).decodeAudioData(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength)); if (b.duration > SBW.LONGEST) return { error: true, long: true };
  const n = b.length, o = new Int16Array(n), c = b.numberOfChannels; for (let k = 0; k < c; k++) { const x = b.getChannelData(k); for (let i = 0; i < n; i++) o[i] += Math.max(-1, Math.min(1, x[i])) * 32000 / c; } return { name: f.name, pcm: o };
}
function openTube(t) { const to = "tube.html?v=" + t.id + (t.at ? "&t=" + t.at : ""); if (WINDOWS) host.call("tube", t).catch(() => run(SB.act(G, "saved", "Sorry, the web browser could not be opened."))); else if (ANDROID) { persist(); setTimeout(() => { location.href = to; }, 900); } else window.open(to, "_blank", "noopener"); }

// ---- The page. When only something on it changed, only that is changed, so a screen reader stays where it is.
let shownPv = 0, shownId = "", shape = "", nodes = [];
function el(tag, props, kids) { const e = document.createElement(tag); for (const k in props || {}) { if (k === "text") e.textContent = props[k]; else if (k === "cls") e.className = props[k]; else if (props[k] !== null && props[k] !== undefined) e.setAttribute(k, props[k]); } for (const c of kids || []) e.appendChild(c); return e; }
const cells = zone => { const z = document.querySelector('[data-zone="' + zone + '"]'); return z ? [...z.children] : []; };
function roll(zone) { const list = cells(zone), cur = SB.zoneCur(G, zone); list.forEach((c, i) => { c.tabIndex = i === cur ? 0 : -1; }); return list[cur]; }
function focusCell(zone) { const c = roll(zone); if (c) { c.focus(); c.scrollIntoView({ block: "nearest" }); } }
function fillCell(b, c) { b.setAttribute("aria-label", c.label); b.className = "cell" + (c.sel ? " sel" : "") + (c.black ? " black" : ""); b.textContent = ""; b.appendChild(el("b", { text: c.text, "aria-hidden": "true" })); if (c.sub) b.appendChild(el("span", { text: c.sub, "aria-hidden": "true" })); }
function newCell(z, i) { const b = el("button", { type: "button" }); b.addEventListener("click", () => act("cell:" + z, i())); return b; }
function fillZone(z, it) {
  const cur = SB.zoneCur(G, it.id);
  while (z.children.length > it.cells.length) z.lastChild.remove();
  while (z.children.length < it.cells.length) { const b = newCell(it.id, () => [...z.children].indexOf(b)); z.appendChild(b); }
  it.cells.forEach((c, i) => {
    let b = z.children[i]; if (b.getAttribute("aria-label") === c.label && b.classList.contains("sel") === !!c.sel) return;
    // The chord you are on gets a new button, so that every screen reader says its new name.
    if (i === cur && b === document.activeElement) { const n = newCell(it.id, () => [...z.children].indexOf(n)); z.insertBefore(n, b); fillCell(n, c); n.tabIndex = 0; if (!said || mode() === "reader") n.focus(); else { quiet = true; n.focus(); quiet = false; } b.remove(); b = n; } else fillCell(b, c);
  });
  roll(it.id);
}
let quiet = false, filling = false;
function fill(n, it) { filling = true; try { fillIt(n, it); } finally { filling = false; } }
function fillIt(n, it) {
  if (it.t === "button") { n.textContent = it.label; n.className = "item" + (it.main ? " main" : ""); if (it.key && it.key.length === 1) n.setAttribute("aria-keyshortcuts", it.key.toUpperCase()); if (it.desc) n.setAttribute("aria-description", it.desc); }
  else if (it.t === "text") n.textContent = it.text;
  else if (it.t === "check") n.querySelector("input").checked = !!it.value;
  else if (it.t === "choose") { const s = n.querySelector("select"), want = JSON.stringify(it.options); if (s.dataset.o !== want) { s.dataset.o = want; s.textContent = ""; it.options.forEach(o => s.appendChild(el("option", { value: String(o[0]), text: o[1] }))); } s.value = String(it.value); }
  else if (it.t === "zone") { n.setAttribute("aria-label", it.label); fillZone(n, it); }
}
function make(it, i) {
  let n;
  if (it.t === "button") { n = el("button", { type: "button", "data-act": it.act }); n.addEventListener("click", () => act(SB.view(G).items[i].act)); }
  else if (it.t === "text") n = el("p", { tabindex: "0" });
  else if (it.t === "check") { const c = el("input", { type: "checkbox", id: "i" + i }); c.addEventListener("change", () => { act(it.act, c.checked); if (!said && mode() === "voice") speak(c.checked ? "On" : "Off", true); }); n = el("div", { cls: "check" }, [c, el("label", { for: "i" + i, text: it.label })]); }
  else if (it.t === "choose") { const s = el("select", { id: "i" + i }); s.addEventListener("change", () => act(it.act, s.value)); n = el("div", { cls: "entry" }, [el("label", { for: "i" + i, text: it.label }), s]); }
  else if (it.t === "entry") { const e = el("input", { id: "i" + i, type: "text", autocomplete: "off", autocapitalize: "off", spellcheck: "false", maxlength: it.long ? "2000" : "40", "data-entry": it.id }); e.value = it.value || ""; e.addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); act(it.submit); } }); n = el("div", { cls: "entry" }, [el("label", { for: "i" + i, text: it.label }), e]); }
  else if (it.t === "zone") n = el("div", { role: "application", "data-zone": it.id, cls: "zone w" + it.wrap });
  else if (it.t === "row") { n = el("div", { role: "toolbar", "aria-label": it.label, cls: "row" }); it.items.forEach((b, k) => { const x = el("button", { type: "button", text: b.label, tabindex: k ? "-1" : "0", "data-act": b.act }); x.addEventListener("click", () => { [...n.children].forEach(o => { o.tabIndex = o === x ? 0 : -1; }); act(b.act, undefined, true); }); n.appendChild(x); }); }
  fill(n, it); return n;
}
const shapeOf = v => v.id + "|" + v.lines.length + "|" + v.items.map(i => i.t + ":" + (i.t === "button" || i.t === "zone" || i.t === "entry" ? "" : i.act || i.label || "")).join(",") + v.items.map(i => i.fresh === undefined ? "" : i.fresh).join("") + (v.picture ? "p" : "");
function render() {
  const v = SB.view(G), m = $("main"), sh = shapeOf(v), same = v.id === shownId; shownPv = G.pv; const fresh = !same && shownId; document.title = v.title + " - " + SB.NAME;
  if (sh === shape) { m.querySelector("h1").textContent = v.title; m.firstChild.setAttribute("aria-label", v.title); const ps = m.querySelectorAll(".line"); v.lines.forEach((t, i) => { if (ps[i].textContent !== t) ps[i].textContent = t; }); v.items.forEach((it, i) => fill(nodes[i], it)); paint(); return; }
  const had = same && document.activeElement ? nodes.findIndex(n => n.contains(document.activeElement)) : -1; shape = sh; shownId = v.id; m.textContent = "";
  // The page has a name, so a screen reader says it when you come in.
  const page = el("div", { role: "group", "aria-label": v.title }); m.appendChild(page); if (fresh && !said && mode() === "voice") { speak(v.title, true); said = true; }
  const h = el("h1", { text: v.title, tabindex: "-1" }); page.appendChild(h); v.lines.forEach(t => page.appendChild(el("p", { cls: "line", text: t })));
  if (v.picture) page.appendChild(el("canvas", { id: "music", "aria-hidden": "true" })); nodes = v.items.map((it, i) => make(it, i)); nodes.forEach(n => page.appendChild(n)); window.scrollTo(0, 0);
  const zone = v.items.find(i => i.t === "zone"), pick = n => n.matches("button,p") ? n : n.querySelector('[tabindex="0"],select,input,button');
  paint(); let to = had >= 0 && nodes[had] ? pick(nodes[had]) : zone && zone.list ? null : m.querySelector("button,select,input") || h;
  if (!to && zone) to = roll(zone.id); (to || h).focus();
}
document.addEventListener("focusin", ev => {
  const t = ev.target, z = t.parentNode && t.parentNode.dataset ? t.parentNode.dataset.zone : null; if (z && !filling) { SB.landed(G, z, [...t.parentNode.children].indexOf(t)); roll(z); }
  if (quiet) return; let text = t.getAttribute("aria-label") || (t.labels && t.labels[0] ? t.labels[0].textContent : t.textContent) || "";
  if (t.type === "checkbox") text += t.checked ? ", on" : ", off"; else if (t.tagName === "SELECT") text += ", " + (t.selectedOptions[0] || {}).text; else if (t.tagName === "INPUT") text += ", " + (t.value || "empty");
  if (player.cur) duck(text); if (mode() === "voice" && text) speak(text, !said);
});
// ---- The sheet music around the place where you are, or where the music is
let playPlace = "";
function pen(c) {
  let on = false; const go = () => { if (!on) { c.beginPath(); on = true; } };
  return { move: (x, y) => { go(); c.moveTo(x, y); }, line: (x, y) => c.lineTo(x, y), curve: (a, b, d, e, f, g) => c.bezierCurveTo(a, b, d, e, f, g), close: () => c.closePath(), fill: () => { c.fill(); on = false; }, stroke: w => { c.lineWidth = w; c.stroke(); on = false; }, text: (x, y, t, size, style, al) => { c.font = (style === "b" ? "bold " : style === "i" ? "italic " : "") + size + "px 'Times New Roman', Times, serif"; c.textAlign = al === "c" ? "center" : al === "r" ? "right" : "left"; c.fillText(t, x, y, SBE.textWidth(t, size, style) * 1.02); } };
}
function paint(place) {
  const cv = $("music"); if (!cv) return; const sp = G.S.large ? 11 : 8, wide = cv.parentNode.clientWidth || 800, r = window.devicePixelRatio || 1, keep = place && { st: G.st, v: G.v, bar: G.bar, i: G.i }; let p;
  try { if (place) Object.assign(G, place); p = SB.picture(G, wide / sp); } finally { if (keep) Object.assign(G, keep); }
  cv.width = wide * r; cv.height = p.h * sp * r; cv.style.width = wide + "px"; cv.style.height = p.h * sp + "px"; const c = cv.getContext("2d"), dark = G.S.contrast; c.scale(r * sp, r * sp); c.fillStyle = dark ? "#000" : "#fff"; c.fillRect(0, 0, wide / sp, p.h);
  if (p.mark) { c.fillStyle = dark ? "#7a5f00" : "#ffd98a"; c.fillRect(...p.mark); } c.fillStyle = c.strokeStyle = dark ? "#fff" : "#000"; SBE.draw(p.d, pen(c));
}
setInterval(() => { if (!player.cur || !G.playing || player.cur.R.song) { if (playPlace) { playPlace = ""; paint(); } return; } const w = SBY.whereIs(player.cur.R, position()), q = SBM.findIn(SB.score(G), G.st, G.v, w.bar, w.tick), k = w.bar + "." + q.i; if (k !== playPlace) { playPlace = k; paint(q); } }, 100);
window.addEventListener("resize", () => paint());

// ---- Keys
const NAMES = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", " ": "space", Escape: "escape", Enter: "enter", Home: "home", End: "end", Delete: "delete", Backspace: "backspace", PageUp: "pageup", PageDown: "pagedown", F1: "f1", F2: "f2", F3: "f3", F4: "f4", "+": "=" };
function keyName(ev) {
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(ev.code || ""), c = ev.ctrlKey || ev.metaKey; let k = ev.code === "NumpadEnter" ? "kpenter" : NAMES[ev.key];
  if (digit && (ev.shiftKey || ev.altKey || /^\d$/.test(ev.key))) k = digit[1]; if (!k) k = ev.key.length === 1 ? ev.key.toLowerCase() : null; if (!k || ev.isComposing) return null;
  if (ev.altKey && !/^(up|down|1|2)$/.test(k)) return null; if (ev.altKey && c) return null;   // the other Alt keys belong to the menus
  return (c ? "ctrl+" : "") + (ev.shiftKey && k !== "=" ? "shift+" : "") + (ev.altKey ? "alt+" : "") + k;
}
document.addEventListener("keydown", ev => {
  const k = keyName(ev), t = document.activeElement, field = t && /^(SELECT|INPUT)$/.test(t.tagName) && t.type !== "checkbox"; if (!k) return;
  if (field && !/^(escape|f\d)$/.test(k)) return;
  const zone = t && t.parentNode && t.parentNode.dataset ? t.parentNode.dataset.zone || null : null, row = t && t.parentNode && t.parentNode.getAttribute && t.parentNode.getAttribute("role") === "toolbar" ? t.parentNode : null;
  if (row && /^(left|right|home|end)$/.test(k)) { const l = [...row.children], i = l.indexOf(t), n = k === "home" ? 0 : k === "end" ? l.length - 1 : i + (k === "left" ? -1 : 1); if (l[n]) { l[i].tabIndex = -1; l[n].tabIndex = 0; l[n].focus(); } ev.preventDefault(); return; }
  if (!zone && /^(enter|kpenter|space)$/.test(k)) return;   // these press the button
  // On the other pages, Up and Down go from button to button.
  if (G.page !== "score" && /^(up|down)$/.test(k) && t && t.tagName !== "SELECT") { const l = [...document.querySelectorAll("main button, main select, main input, main p[tabindex]")], n = l[l.indexOf(t) + (k === "up" ? -1 : 1)]; if (n) n.focus(); ev.preventDefault(); return; }
  audio(); const evs = SB.key(G, k, zone); if (evs) { ev.preventDefault(); run(evs); }
});
// The phone closed the app while you chose a place or a file; Android finished the work, and this is the answer.
window.appLate = (ok, data) => { if (/^(yes|no|not saved)$/.test(data)) run(SB.act(G, "saved", !ok ? "Sorry, the file could not be saved." : data === "yes" ? "The file is saved." : "Not saved.")); else { let r = null; try { r = JSON.parse(data); } catch (e) { /* not a file */ } if (ok && r && r.song) { fetched(r).then(decode).catch(() => ({ error: true })).then(v => run(SB.act(G, "heard", v))); return; } run(SB.act(G, "opened", ok ? unpack(r) : { error: true })); } };
window.appBack = () => { const v = SB.view(G); if (v.back) { act(v.back); return true; } return false; };
window.appPause = () => { if (G.playing) act("play:here"); };

// ---- A test, for the test build: writes a small score through the keys and buttons, plays, prints, saves and opens it.
window.appSelfTest = async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms)), must = (ok, what) => { if (!ok) throw new Error(what); };
  const shot = async n => { await wait(150); await host.call("shot", { name: n }).catch(() => {}); };
  const click = re => { const b = [...document.querySelectorAll("main button")].find(x => re.test(x.textContent)); must(b, "button " + re + " on " + shownId); b.focus(); b.click(); };
  const CODES = { "3": "Digit3" }, press = (key, o) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", Object.assign({ key, code: CODES[key] || "", bubbles: true, cancelable: true }, o))), label = () => document.activeElement.getAttribute("aria-label") || "", pick = (re, v) => { const s = [...document.querySelectorAll("select")].find(x => re.test(x.labels[0].textContent)); must(s, "list " + re); s.focus(); s.value = v; s.dispatchEvent(new Event("change")); };
  must(/Empty bar/.test(label()), "starts on an empty bar: " + label()); await shot("s1-empty"); "cdef".split("").forEach(k => press(k)); must(/^F 4, quarter/.test(label()), "four notes: " + label()); press("g"); must(/^Bar 2\. G 4, quarter/.test(label()), "next bar: " + label()); press("8"); must(/G sharp 4/.test(label()), "sharp: " + label()); press("3"); press("a"); must(/A 4, eighth/.test(label()), "eighth: " + label()); press("ArrowUp"); must(/B 4, eighth/.test(label()), "up: " + label()); press("#", { code: "Digit3", shiftKey: true }); must(/chord, eighth/.test(label()), "third above: " + label()); press("ArrowUp", { altKey: true }); must(/note 1 of 2/.test(label()), "in the chord: " + label()); press("Escape");
  must($("music") && $("music").width > 100, "the picture"); await shot("s2-notes"); press("ArrowLeft"); press("ArrowLeft"); must(/F 4, quarter/.test(label()), "back over the bar line: " + label()); press("ArrowLeft", { shiftKey: true }); must(/chosen/.test(label()), "chosen: " + label()); press("s"); must(/Slur over the chosen notes/.test(label()), "slur: " + label()); press("z", { ctrlKey: true }); must(/^Undone: slur/.test(label()), "undone: " + label());
  click(/^Higher/); must(document.activeElement.textContent === "Higher", "the focus stays on the button"); press("Home", { ctrlKey: true }); must(document.querySelector("[data-zone=bar]").contains(document.activeElement), "back on the notes: " + document.activeElement.textContent); press(" "); must(player.cur && G.playing, "plays"); await wait(900); must(position() > 0.4, "it moves: " + position()); must(playPlace, "the picture follows"); press("Enter"); must(!player.cur, "stops there"); must(G.i > 0, "at the place of the music: " + G.i);
  press("t"); must(shownId === "time", "time page"); pick(/^Time/, "3/4"); click(/^U\. Use this time/); must(shownId === "score" && SB.score(G).bars[0].m[0] === 3, "three four"); press("ArrowDown", { code: "x" }); press("l", { ctrlKey: true }); must(shownId === "words", "words page"); document.querySelector("[data-entry=words]").value = "La la-la"; click(/^Put them/); must(/sung: /.test(SBM.describe(SB.score(G).staves[0].bars[G.bar][0][G.i])), "words"); await shot("s3-words");
  act("page:mine"); await shot("s4-mine"); click(/^Example: Twinkle/); must(/Twinkle/.test(SB.score(G).title), "example"); await shot("s5-example"); press("PageDown"); must(/Piano, right hand/.test(label()), "next staff: " + label()); press("u");
  for (const a of ["inst", "clef", "key", "time", "rhythm", "tempo", "theory", "march", "terms", "listen", "ear", "writeout", "kit", "jazz", "changes", "rsection", "jterms", "harmony", "check", "roman", "scale", "rework", "marks", "dyn", "text", "chord", "words", "bars", "goto", "transpose", "mix", "details", "new", "export", "settings", "help"]) { act("page:" + a); must(document.querySelectorAll("main button").length, a); await shot("s6-" + a); act("back"); if (shownId !== "score") act("page:score"); }
  act("page:march"); act("march:add"); press("d"); must(/Rim shot, /.test(label()), "a rim shot: " + label()); act("page:march"); click(/^F\. Flam/); must(/flam/.test(label()), "a flam: " + label()); await shot("s6-drumline"); for (let i = 0; i < 3; i++) press("z", { ctrlKey: true }); must(SB.score(G).staves.length === 3, "the drumline is gone again");
  { const y = SBY.ready(SBL.EXAMPLES[0][1](), {}), v = await decode({ name: "song.wav", bytes: SBY.wav24(SBY.render(y, 0, 12)) }), many = G.store.scores.length; act("page:listen"); run(SB.act(G, "heard", v)); must(G.song && Math.abs(G.song.secs - 12) < 0.1, "a sound file is opened: " + G.note); act("song:speed", "0.5"); act("song:play"); await wait(900); must(player.cur && position() > 0.3, "the song plays"); act("song:play"); must(!player.cur && G.song.at > 0.1, "it stops at " + G.song.at); act("page:ear"); click(/^F\. The first note/); for (let i = 0; i < 200 && !G.heard; i++) await wait(50); must(/The first note is/.test(G.note), "a hint: " + G.note); act("page:writeout"); click(/^W\. Write it/); for (let i = 0; i < 200 && G.store.scores.length === many; i++) await wait(50); must(G.store.scores.length === many + 1 && G.page === "score", "the song is written: " + G.note); act("page:mine"); act("open:" + (many - 1)); G.store.scores.splice(many); G.dirty = true; act("page:score"); }
  if (WINDOWS) { act("page:export"); for (const [re, end] of [[/^P\. Sheet/, "pdf"], [/^X\. MusicXML/, "musicxml"], [/^M\. MIDI/, "mid"], [/^W\. Sound/, "wav"]]) { G.saved = ""; click(re); for (let i = 0; i < 100 && !G.saved; i++) await wait(100); must(new RegExp("^Saved as .*\\." + end).test(G.saved || ""), "saved " + end + ": " + G.saved); } G.song = null; act("page:listen"); click(/^F\. Open a sound file/); for (let i = 0; i < 100 && !G.song; i++) await wait(50); must(G.song && G.song.secs > 20 && /Twinkle/.test(G.song.name), "a sound file from the folder: " + G.note); { const u = await host.call("tube", { id: "dQw4w9WgXcQ", at: 5 }); must(/^http:\/\/localhost:\d+\/tube\.html\?v=dQw4w9WgXcQ&t=5$/.test(u), "YouTube: " + u); } act("page:mine"); click(/^F\. Open a MusicXML/); await wait(500); must(SB.score(G).staves.length === 3 && /Twinkle/.test(SB.score(G).title) && G.store.scores.length === 3, "opened again: " + G.note); }
  act("page:score"); act("set:contrast", true); act("set:large", true); await shot("s7-contrast"); must(JSON.parse(localStorage.getItem(KEY)).scores.length === G.store.scores.length, "saved by itself"); return "OK " + G.store.scores.length + " scores, " + SB.score(G).bars.length + " bars";
};
run(SB.start(G));
