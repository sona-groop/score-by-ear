// SPDX-License-Identifier: AGPL-3.0-or-later
// Score by Ear for Linux: GTK 3, run with GJS. Copyright (C) 2026 Carol and Josh (jhdrummer3).
// The app itself (score.js) and its sounds (synth.js) are shared with Windows, Android and the web, in ../www.
// This file shows the pages, plays with GStreamer, draws, speaks, opens and saves.
imports.gi.versions.Gtk = "3.0";
imports.gi.versions.Gdk = "3.0";
imports.gi.versions.Atk = "1.0";
const { Gtk, Gdk, GLib, Gio, Atk } = imports.gi;
const System = imports.system;
let Gst = null;
try { imports.gi.versions.Gst = "1.0"; Gst = imports.gi.Gst; Gst.init(null); } catch (e) { Gst = null; }

const APP_ID = "org.sona.ScoreByEar";
const HERE = GLib.path_get_dirname(System.programPath || System.programInvocationName);
const WWW = GLib.build_filenamev([HERE, "..", "www"]);
const SILENT = !!GLib.getenv("BP_SILENT");   // tests: no speech, and every sound goes to a silent output
function readText(path) { const [, bytes] = GLib.file_get_contents(path); return new TextDecoder().decode(bytes); }
const { SBM, SBY, SBE, SBW, SB } = (0, eval)(["glyphs.js", "music.js", "theory.js", "march.js", "jazz.js", "listen.js", "kits.js", "synth.js", "engrave.js", "xml.js", "library.js", "score.js"].map(f => readText(GLib.build_filenamev([WWW, f])).replace(/^if \(typeof module.*$/m, "")).join("\n;\n") + "\n;({ SBM, SBY, SBE, SBW, SB })");

// ---- Files
const CONFIG_DIR = GLib.build_filenamev([GLib.get_user_config_dir(), "score-by-ear"]), SAVE = GLib.build_filenamev([CONFIG_DIR, "save.json"]);
const CACHE_DIR = GLib.build_filenamev([GLib.get_user_cache_dir(), "score-by-ear", String(new Gio.Credentials().get_unix_pid())]);
const MUSIC_DIR = GLib.build_filenamev([GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_MUSIC) || GLib.build_filenamev([GLib.get_home_dir(), "Music"]), "Score by Ear"]);
function loadSave() { try { return JSON.parse(readText(SAVE)); } catch (e) { return null; } }
function writeSave(v) { try { GLib.mkdir_with_parents(CONFIG_DIR, 0o700); GLib.file_set_contents(SAVE + ".new", JSON.stringify(v)); GLib.rename(SAVE + ".new", SAVE); } catch (e) { logError(e, "not saved"); } }
function screenReaderRunning() { try { const [, out] = GLib.spawn_command_line_sync("pgrep -f -i -c /linda-|orca"); return parseInt(new TextDecoder().decode(out), 10) > 0; } catch (e) { return false; } }

// ---- Speaking: through your screen reader, or with the computer's own voice
class Speaker {
  constructor() {
    this.pipe = null; this.proc = null; this.waiting = {}; this.next = 1;
    if (SILENT) return;
    try {
      this.proc = Gio.Subprocess.new(["python3", GLib.build_filenamev([HERE, "speak_helper.py"])], Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDOUT_PIPE);
      this.pipe = this.proc.get_stdin_pipe(); this.out = new Gio.DataInputStream({ base_stream: this.proc.get_stdout_pipe() }); this.listen();
    } catch (e) { this.proc = null; }
  }
  listen() {
    this.out.read_line_async(GLib.PRIORITY_DEFAULT, null, (s, r) => {
      let line = null; try { [line] = s.read_line_finish_utf8(r); } catch (e) { line = null; }
      if (line === null) { for (const k in this.waiting) this.waiting[k](); this.waiting = {}; return; }
      const m = /^DONE (\d+)$/.exec(line); if (m && this.waiting[m[1]]) { const f = this.waiting[m[1]]; delete this.waiting[m[1]]; f(); }
      this.listen();
    });
  }
  send(line) { if (!this.pipe) return; try { this.pipe.write_all(new TextEncoder().encode(line + "\n"), null); } catch (e) { this.pipe = null; } }
  say(text, urgent, rate) { this.send("SAY " + Math.round(175 * (rate || 1)) + " " + (urgent ? 1 : 0) + " " + String(text).replace(/\s+/g, " ")); }
  // The screen reader says it (on Sona, Linda takes it from the agent speech socket). The helper falls back to the computer voice.
  reader(text, rate) {
    return new Promise(res => {
      if (!this.pipe) { GLib.timeout_add(GLib.PRIORITY_DEFAULT, SILENT ? 10 : 400, () => { res(); return false; }); return; }
      const id = String(this.next++); this.waiting[id] = res;
      this.send("READER " + id + " " + Math.round(175 * (rate || 1)) + " " + String(text).replace(/\s+/g, " "));
    });
  }
  read(text, rate, pitch) {
    return new Promise(res => {
      if (!this.pipe) { GLib.timeout_add(GLib.PRIORITY_DEFAULT, SILENT ? 10 : 400, () => { res(); return false; }); return; }
      const id = String(this.next++); this.waiting[id] = res;
      this.send("READP " + id + " " + Math.round(175 * (rate || 1)) + " " + Math.round(pitch || 0) + " " + String(text).replace(/\s+/g, " "));
    });
  }
  stop() { this.send("STOP"); }
  close() { this.stop(); if (this.proc) this.proc.force_exit(); }
}

// ---- Sound, with GStreamer. Everything is made by synth.js as uncompressed WAV files in the cache folder.
class Sounds {
  constructor(win) { this.win = win; this.ok = Gst !== null && Gst.ElementFactory.find("playbin") !== null; this.idle = []; this.shots = new Set(); this.n = 0; this.cur = null; if (this.ok) GLib.mkdir_with_parents(CACHE_DIR, 0o700); }
  volume() { return this.win.G.S.volume / 80; }
  bin() { const pb = Gst.ElementFactory.make("playbin", null); if (pb && SILENT) { const sink = Gst.ElementFactory.make("fakesink", null); sink.set_property("sync", true); pb.set_property("audio-sink", sink); } return pb; }
  file(data, kind) { this.n = (this.n + 1) % 40; const p = GLib.build_filenamev([CACHE_DIR, kind + this.n + ".wav"]); GLib.file_set_contents(p, SBY.wavFloat(data)); return p; }
  // Players are used again, so a long evening never runs out of open files.
  shot(path, vol) {
    let pb = this.idle.pop();
    if (!pb) { pb = this.bin(); if (!pb) return null; const bus = pb.get_bus(); bus.add_signal_watch(); bus.connect("message", (_b, m) => { if (m.type === Gst.MessageType.EOS || m.type === Gst.MessageType.ERROR) this.halt(pb); }); }
    if (this.shots.size > 10) this.halt(this.shots.values().next().value);
    pb.set_property("uri", GLib.filename_to_uri(path, null)); pb.set_property("volume", Math.min(1.5, vol)); this.shots.add(pb); pb.set_state(Gst.State.PLAYING); return pb;
  }
  halt(pb) { if (!pb || !this.shots.has(pb)) return; this.shots.delete(pb); pb.set_state(Gst.State.NULL); this.idle.push(pb); if (this.note === pb) this.note = null; }
  notes(e) { if (!this.ok) return; if (this.note) this.halt(this.note); this.note = this.shot(this.file(SBY.notes(e.notes, e.inst, e.kit), "note"), this.volume()); }
  ui(name) { if (!this.ok) return; const p = GLib.build_filenamev([CACHE_DIR, "ui-" + name + ".wav"]); if (!GLib.file_test(p, GLib.FileTest.EXISTS)) GLib.file_set_contents(p, SBY.wavFloat(SBY.ui(name))); this.shot(p, this.volume() * 0.7); }
  // The music is made piece by piece, a little ahead of what you hear, so a long score starts at once.
  play(R) {
    this.stop(); if (!Gst) return; if (this.note) this.halt(this.note); let pipe;
    try { pipe = Gst.parse_launch("appsrc name=src format=time max-bytes=0 caps=audio/x-raw,format=F32LE,rate=48000,channels=2,layout=interleaved ! audioconvert ! audioresample ! volume name=vol ! " + (SILENT ? "fakesink sync=true" : "autoaudiosink")); } catch (e) { logError(e, "sound"); return; }
    const c = this.cur = { R, pipe, src: pipe.get_by_name("src"), vol: pipe.get_by_name("vol"), made: 0, end: R.secs + 2.5, over: false }; c.vol.set_property("volume", this.volume()); this.more(); pipe.set_state(Gst.State.PLAYING); c.timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 250, () => { if (this.cur !== c) return false; this.more(); if (this.position() > R.secs + 1.2) { c.timer = 0; this.stop(); this.win.run(SB.act(this.win.G, "ended")); return false; } return true; });
  }
  more() {
    const c = this.cur; while (c.made < c.end && (!c.made || c.made < this.position() + 9)) {
      const to = Math.min(c.end, c.made + (c.made ? 12 : 5)), b = SBY.render(c.R, c.made, to), n = b.l.length, f = new Float32Array(n * 2); for (let i = 0; i < n; i++) { f[2 * i] = b.l[i]; f[2 * i + 1] = b.r[i]; }
      const buf = Gst.Buffer.new_wrapped(new Uint8Array(f.buffer)); buf.pts = Math.round(c.made * Gst.SECOND); buf.duration = Math.round(n / SBY.RATE * Gst.SECOND); c.src.emit("push-buffer", buf); c.made = to; this.pieces = (this.pieces || 0) + 1;
    }
    if (c.made >= c.end && !c.over) { c.over = true; c.src.emit("end-of-stream"); }
  }
  position() { if (!this.cur) return 0; const [ok, t] = this.cur.pipe.query_position(Gst.Format.TIME); return ok ? Math.max(0, t / Gst.SECOND) : 0; }
  loud(x) { if (this.cur) this.cur.vol.set_property("volume", Math.min(1.5, this.volume() * x)); }
  stop() { const c = this.cur; if (!c) return; this.cur = null; if (c.timer) GLib.source_remove(c.timer); c.pipe.set_state(Gst.State.NULL); }
  close() { this.stop(); for (const pb of [...this.shots]) this.halt(pb); try { const d = Gio.File.new_for_path(CACHE_DIR), list = d.enumerate_children("standard::name", 0, null); let i; while ((i = list.next_file(null))) d.get_child(i.get_name()).delete(null); d.delete(null); } catch (e) { /* nothing there */ } }
}

// ---- The window
const KEYS = { Up: "up", Down: "down", Left: "left", Right: "right", KP_Up: "up", KP_Down: "down", KP_Left: "left", KP_Right: "right", space: "space", Return: "enter", KP_Enter: "kpenter", Escape: "escape", Home: "home", End: "end", Delete: "delete", BackSpace: "backspace", Page_Up: "pageup", Page_Down: "pagedown", F1: "f1", F2: "f2", F3: "f3", F4: "f4", period: ".", KP_Decimal: ".", minus: "-", equal: "=", plus: "=", KP_Add: "=", KP_Subtract: "-" };
class Win {
  constructor(app) {
    this.reader = !SILENT && screenReaderRunning();
    this.G = SB.newApp(loadSave(), { name: "linux", canQuit: true, position: () => this.sounds.position(), saveTo: "The file goes in the folder Score by Ear, in your music folder." });
    this.speaker = new Speaker(); this.sounds = new Sounds(this); this.nodes = []; this.zones = {}; this.shape = ""; this.shownPv = 0; this.spoken = [];
    this.win = new Gtk.ApplicationWindow({ application: app, title: SB.NAME, default_width: 980, default_height: 860 });
    this.css = new Gtk.CssProvider(); Gtk.StyleContext.add_provider_for_screen(Gdk.Screen.get_default(), this.css, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
    const outer = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL }); this.holder = new Gtk.Stack({ vexpand: true });
    this.statusLabel = new Gtk.Label({ label: "", wrap: true, xalign: 0, margin: 8, selectable: true, lines: 3, ellipsize: 3 }); this.statusLabel.get_style_context().add_class("status");
    outer.pack_start(this.holder, true, true, 0); outer.pack_start(this.statusLabel, false, false, 0); this.win.add(outer);
    this.win.connect("key-press-event", (_w, ev) => this.onKey(ev)); this.win.connect("set-focus", (_w, w) => this.onFocus(w)); this.win.connect("delete-event", () => { this.quit(); return false; });
    this.run(SB.start(this.G)); this.win.show_all();
    this.beat = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 100, () => { this.markNow(); return true; });
  }
  mode() { const t = this.G.S.talk; return t === "auto" ? (this.reader ? "reader" : "voice") : t; }
  status(t) { this.statusLabel.set_text(t); }
  duck(text) {
    if (!this.G.S.duck || !this.sounds.cur || this.mode() === "off") return; this.sounds.loud(0.3); if (this.ducked) GLib.source_remove(this.ducked);
    this.ducked = GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.min(6000, 600 + text.split(/\s+/).length * 330), () => { this.ducked = 0; this.sounds.loud(1); return false; });
  }
  speak(text, urgent) { if (GLib.getenv("BP_SAY")) print("SAY " + text); this.spoken.push(text); if (this.spoken.length > 1000) this.spoken.shift(); this.speaker.say(text, urgent, this.G.S.rate); }
  say(text, urgent, force) { this.status(text); this.duck(text); const m = this.mode(); if (m === "reader") { this.spoken.push(text); this.speaker.reader(text, this.G.S.rate); } else if (m === "voice" || force) this.speak(text, urgent); }
  name(w, name, desc) { const a = w.get_accessible(); if (a) { if (name) Atk.Object.prototype.set_name.call(a, name); if (desc) Atk.Object.prototype.set_description.call(a, desc); } return w; }
  applyStyle() {
    const S = this.G.S, size = S.large ? 24 : 17, c = S.contrast;
    this.css.load_from_data(`* { font-size: ${size}px; } .title { font-size: ${size + 10}px; font-weight: bold; } button { padding: 7px; } .cell { padding: 6px 4px; } .cell .big { font-size: ${size + 5}px; font-weight: bold; } .cell .sub { font-size: ${size - 3}px; } .key { padding: 4px 0; } .key .big { font-size: ${size - 1}px; }` + (c
      ? "window, scrolledwindow, viewport, box, grid, label { background: #000; color: #fff; } button, combobox button, entry { background: #000; color: #ffde00; border: 3px solid #ffde00; } button label, button box { background: transparent; color: inherit; } button:focus { background: #ffde00; color: #000; } .sel { border: 5px double #fff; } .now { border-bottom: 9px solid #00e5ff; }"
      : "window, viewport { background: #f3f7f7; color: #10262b; } button { background: #fff; color: #10262b; border: 2px solid #0f5c66; border-radius: 10px; } button:focus { background: #d5eef0; outline: 4px solid #b3400a; } .status { background: #d3e6e8; color: #10262b; } .main { background: #0f5c66; } .main label { color: #fff; } .main:focus { background: #08363c; } .black { background: #24363a; } .black label { color: #fff; } .black:focus label { color: #10262b; } .sel { background: #ffe2a8; border-width: 4px; } .sel label { color: #10262b; } .now { border-bottom: 9px solid #b3400a; }"));
  }
  // ---- What the app asks for
  run(evs, fromRow) {
    this.said = false; const G = this.G;
    for (const e of evs || []) {
      if (e.say) { this.say(e.say, e.urgent || !this.said, e.force); this.said = true; }
      if (e.status) this.status(e.status);
      if (e.ui) this.sounds.ui(e.ui);
      if ((e.stop || e.notes || e.play) && this.late) { GLib.source_remove(this.late); this.late = 0; }
      if (e.stop) this.sounds.stop();
      if (e.late && this.mode() !== "off") { this.late = GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.round(1900 / G.S.rate), () => { this.late = 0; if (e.notes) this.sounds.notes(e); else this.sounds.play(e.play); return false; }); continue; }
      if (e.notes) this.sounds.notes(e);
      if (e.play) this.sounds.play(e.play);
      if (e.volume) this.sounds.loud(1);
      if (e.save) GLib.timeout_add(GLib.PRIORITY_DEFAULT, 60, () => { this.saveFile(e); return false; });
      if (e.open) GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { if (e.open === "sound") this.openSound(); else this.openFile(); return false; });
      if (e.work) GLib.timeout_add(GLib.PRIORITY_DEFAULT_IDLE, 5, () => { this.run(SB.act(G, "work")); return false; });
      if (e.tube) this.openTube(e.tube);
      if (e.quit) { GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { this.quit(); return false; }); }
    }
    if (G.dirty) { G.dirty = false; writeSave(G.store); }
    const style = G.S.large + "," + G.S.contrast; if (this.styled !== style) { this.styled = style; this.applyStyle(); }
    const zone = SB.takeFocus(G); this.coming = zone && !fromRow; if (G.pv !== this.shownPv) this.render(); this.coming = false;
    // From a button below the row, the focus stays there, and the chord is said.
    if (zone && fromRow) { this.roll(zone); const c = this.zones[zone] && this.zones[zone].cells[SB.zoneCur(G, zone)]; if (c && !this.said) this.say(c.it.label, true); } else if (zone) this.focusCell(zone);
  }
  act(a, value, fromRow) {
    this.run(SB.act(this.G, a, value, this.values()), fromRow);
  }
  values() { const v = {}; for (const n of this.nodes) if (n.entry) v[n.id] = n.entry.get_text(); return v; }
  saveFile(e) {
    let answer;
    try {
      GLib.mkdir_with_parents(MUSIC_DIR, 0o755); const dot = e.name.lastIndexOf("."), base = e.name.slice(0, dot), end = e.name.slice(dot); let file = e.name; for (let i = 2; GLib.file_test(GLib.build_filenamev([MUSIC_DIR, file]), GLib.FileTest.EXISTS); i++) file = base + " " + i + end;
      GLib.file_set_contents(GLib.build_filenamev([MUSIC_DIR, file]), SB.file(this.G, e, GLib.DateTime.new_now_local().format("%Y-%m-%d"))); answer = "Saved as " + file + ", in the folder Score by Ear in your music folder.";
    } catch (err) { logError(err, "save"); answer = "Sorry, the file could not be saved."; }
    this.run(SB.act(this.G, "saved", answer));
  }
  // Asks for a sound file. GStreamer turns any kind of sound into plain numbers, in a file of its own that is deleted at once.
  openSound() {
    let path = GLib.getenv("BP_SONG");
    if (!path) {
      const d = new Gtk.FileChooserDialog({ title: "Open a sound file", action: Gtk.FileChooserAction.OPEN, transient_for: this.win, modal: true }), some = new Gtk.FileFilter(), all = new Gtk.FileFilter(); d.add_button("_Cancel", Gtk.ResponseType.CANCEL); d.add_button("_Open", Gtk.ResponseType.ACCEPT); d.set_default_response(Gtk.ResponseType.ACCEPT);
      some.set_name("Sound files"); some.add_mime_type("audio/*"); some.add_mime_type("video/*"); all.set_name("All files"); all.add_pattern("*"); d.add_filter(some); d.add_filter(all); const m = GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_MUSIC); if (m) d.set_current_folder(m); if (d.run() === Gtk.ResponseType.ACCEPT) path = d.get_filename(); d.destroy();
    }
    if (!path) { this.run(SB.act(this.G, "heard", null)); return; } if (!Gst) { this.run(SB.act(this.G, "heard", { error: true })); return; }
    const raw = GLib.build_filenamev([CACHE_DIR, "song.raw"]), name = GLib.path_get_basename(path); let pipe, watch = 0, done = false; GLib.mkdir_with_parents(CACHE_DIR, 0o700);
    const end = bad => { if (done) return; done = true; if (watch) GLib.source_remove(watch); if (pipe) { pipe.get_bus().remove_signal_watch(); pipe.set_state(Gst.State.NULL); } let v = { error: true, long: bad === "long" }; if (!bad) try { const [, by] = GLib.file_get_contents(raw); v = { name, pcm: new Int16Array(by.buffer.slice(by.byteOffset, by.byteOffset + (by.length & ~1))) }; } catch (err) { logError(err, "sound file"); } try { Gio.File.new_for_path(raw).delete(null); } catch (err) { /* nothing there */ } this.run(SB.act(this.G, "heard", v)); };
    try {
      pipe = Gst.parse_launch('uridecodebin name=in caps="audio/x-raw" ! audioconvert ! audioresample ! audio/x-raw,format=S16LE,rate=48000,channels=1,layout=interleaved ! filesink name=out'); pipe.get_by_name("in").set_property("uri", Gio.File.new_for_path(path).get_uri()); pipe.get_by_name("out").set_property("location", raw);
      const bus = pipe.get_bus(); bus.add_signal_watch(); bus.connect("message", (_b, m) => { if (m.type === Gst.MessageType.EOS) end(); else if (m.type === Gst.MessageType.ERROR) { const [err] = m.parse_error(); print("sound file: " + err.message); end("bad"); } });
      watch = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 200, () => { let n = 0; try { n = Gio.File.new_for_path(raw).query_info("standard::size", 0, null).get_size(); } catch (err) { /* not yet */ } if (n > SBW.LONGEST * 96000) { watch = 0; end("long"); return false; } return true; }); this.status("Opening " + name + "."); pipe.set_state(Gst.State.PLAYING);
    } catch (err) { logError(err, "sound file"); end("bad"); }
  }
  // YouTube's player wants to be on a web page. This serves that one page, to this computer only, and opens it in the web browser.
  openTube(t) {
    try {
      if (!this.web) {
        const files = { "/tube.html": "text/html", "/tube.js": "text/javascript", "/style.css": "text/css" }, web = new Gio.SocketService(), port = web.add_any_inet_port_loopback ? web.add_any_inet_port_loopback(null) : 0; let at = port;
        if (!at) { const [, real] = web.add_address(new Gio.InetSocketAddress({ address: Gio.InetAddress.new_loopback(Gio.SocketFamily.IPV4), port: 0 }), Gio.SocketType.STREAM, Gio.SocketProtocol.TCP, null); at = real.get_port(); }
        web.connect("incoming", (_s, con) => { con.get_input_stream().read_bytes_async(8192, GLib.PRIORITY_DEFAULT, null, (st, res) => { try { const m = /^GET (\/[\w.]*)(?:\?\S*)? HTTP/.exec(new TextDecoder().decode(st.read_bytes_finish(res).toArray())), type = m && files[m[1]]; let body = new Uint8Array(0); if (type) [, body] = GLib.file_get_contents(GLib.build_filenamev([WWW, m[1].slice(1)])); const head = new TextEncoder().encode("HTTP/1.1 " + (type ? "200 OK" : "404 Not Found") + "\r\nContent-Type: " + (type || "text/plain") + "; charset=utf-8\r\nContent-Length: " + body.length + "\r\nConnection: close\r\n\r\n"), out = con.get_output_stream(); out.write_all(head, null); if (body.length) out.write_all(body, null); con.close(null); } catch (err) { /* the browser went away */ } }); return true; });
        web.start(); this.web = web; this.webPort = at;
      }
      const url = "http://localhost:" + this.webPort + "/tube.html?v=" + t.id + (t.at ? "&t=" + t.at : ""); this.tubeUrl = url; if (!SILENT) Gio.AppInfo.launch_default_for_uri(url, null);
    } catch (err) { logError(err, "YouTube"); this.run(SB.act(this.G, "saved", "Sorry, the web browser could not be opened.")); }
  }
  // Asks which MusicXML file, and opens it.
  openFile() {
    let path = GLib.getenv("BP_OPEN"), f = null;
    if (!path) {
      const d = new Gtk.FileChooserDialog({ title: "Open a MusicXML file", action: Gtk.FileChooserAction.OPEN, transient_for: this.win, modal: true }), some = new Gtk.FileFilter(), all = new Gtk.FileFilter(); d.add_button("_Cancel", Gtk.ResponseType.CANCEL); d.add_button("_Open", Gtk.ResponseType.ACCEPT); d.set_default_response(Gtk.ResponseType.ACCEPT);
      some.set_name("MusicXML"); for (const x of ["*.musicxml", "*.xml", "*.mxl", "*.MXL", "*.XML"]) some.add_pattern(x); all.set_name("All files"); all.add_pattern("*"); d.add_filter(some); d.add_filter(all); if (d.run() === Gtk.ResponseType.ACCEPT) path = d.get_filename(); d.destroy();
    }
    if (path) { try { const [, bytes] = GLib.file_get_contents(path); f = { name: GLib.path_get_basename(path), bytes }; } catch (e) { f = { error: true }; } }
    this.run(SB.act(this.G, "opened", f));
  }
  // ---- The page. When only something on it changed, only that is changed, so a screen reader stays where it is.
  cellFor(zone, i) {
    const b = new Gtk.Button({ can_focus: false }), box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, valign: Gtk.Align.CENTER }), big = new Gtk.Label({ wrap: true, justify: 2 }), sub = new Gtk.Label({ wrap: true, justify: 2 });
    big.get_style_context().add_class("big"); sub.get_style_context().add_class("sub"); box.add(big); box.add(sub); b.add(box); b.get_style_context().add_class("cell"); if (zone === "keys") b.get_style_context().add_class("key");
    const c = { b, big, sub, i, zone, it: null }; b._cell = c; b.connect("clicked", () => this.act("cell:" + zone, c.i)); return c;
  }
  fillCell(c, it, list) {
    const left = list && c.zone !== "chords"; c.it = it; c.big.set_text(it.text); c.sub.set_text(it.sub || ""); c.sub.set_visible(!!it.sub); c.sub.set_no_show_all(!it.sub); for (const l of [c.big, c.sub]) l.set_xalign(left ? 0 : 0.5);
    this.name(c.b, it.label); const s = c.b.get_style_context(); for (const k of ["sel", "black"]) it[k] ? s.add_class(k) : s.remove_class(k);
  }
  fillZone(z, it) {
    const cur = SB.zoneCur(this.G, it.id);
    if (z.cells.length !== it.cells.length) { while (z.cells.length > it.cells.length) z.cells.pop().b.destroy(); while (z.cells.length < it.cells.length) { const c = this.cellFor(it.id, z.cells.length); z.cells.push(c); this.place(z, c, it); } }
    it.cells.forEach((x, i) => {
      const c = z.cells[i]; if (c.it && c.it.label === x.label && !!c.it.sel === !!x.sel) return;
      // The chord you are on gets a new button, so that the screen reader says its new name.
      if (i === cur && c.b.is_focus) { const n = this.cellFor(it.id, i); this.fillCell(n, x, it.list); n.b.set_can_focus(true); z.grid.remove(c.b); z.cells[i] = n; this.place(z, n, it); n.b.show_all(); this.quiet = this.said && this.mode() !== "reader"; n.b.grab_focus(); this.quiet = false; c.b.destroy(); } else this.fillCell(c, x, it.list);
    });
    this.roll(it.id);
  }
  place(z, c, it) { z.grid.attach(c.b, c.i % it.wrap, Math.floor(c.i / it.wrap), 1, 1); c.b.show_all(); }
  // One chord of the row can be reached with Tab: the one you are on.
  roll(zone) { const z = this.zones[zone]; if (!z) return null; const cur = SB.zoneCur(this.G, zone); if (z.cells[cur]) z.cells[cur].b.set_can_focus(true); z.cells.forEach((c, i) => { if (i !== cur && c.b.get_can_focus() && !c.b.is_focus) c.b.set_can_focus(false); }); return z.cells[cur]; }
  focusCell(zone) { const c = this.roll(zone); if (c) { c.b.grab_focus(); this.roll(zone); } }
  // The sheet music around the place where you are, or where the music is.
  picture() { const a = new Gtk.DrawingArea({ hexpand: true }); a.connect("draw", (_w, cr) => { this.paint(a, cr); return true; }); a.connect("size-allocate", (_w, r) => { if (this.musicWide !== r.width) { this.musicWide = r.width; this.fit(); } }); return a; }
  shown() { const G = this.G, keep = { st: G.st, v: G.v, bar: G.bar, i: G.i }; try { if (this.playPlace) Object.assign(G, this.playPlace); return SB.picture(G, (this.musicWide || 900) / this.space()); } finally { Object.assign(G, keep); } }
  space() { return this.G.S.large ? 11 : 8; }
  fit() { if (!this.music) return; this.pic = this.shown(); const h = Math.ceil(this.pic.h * this.space()), a = this.music; if (this.musicHigh !== h) { this.musicHigh = h; GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { if (this.music === a && !this.closed) a.set_size_request(-1, h); return false; }); } a.queue_draw(); }
  paint(a, cr) {
    if (!this.pic) this.pic = this.shown(); const p = this.pic, sp = this.space(), dark = this.G.S.contrast, ink = () => dark ? cr.setSourceRGB(1, 1, 1) : cr.setSourceRGB(0, 0, 0);
    if (dark) cr.setSourceRGB(0, 0, 0); else cr.setSourceRGB(1, 1, 1); cr.paint(); cr.scale(sp, sp); if (p.mark) { if (dark) cr.setSourceRGB(0.48, 0.37, 0); else cr.setSourceRGB(1, 0.85, 0.54); cr.rectangle(...p.mark); cr.fill(); } ink();
    SBE.draw(p.d, { move: (x, y) => cr.moveTo(x, y), line: (x, y) => cr.lineTo(x, y), curve: (b, c, d, e, f, g) => cr.curveTo(b, c, d, e, f, g), close: () => cr.closePath(), fill: () => cr.fill(), stroke: w => { cr.setLineWidth(w); cr.stroke(); }, text: (x, y, t, size, style, al) => { cr.selectFontFace("serif", style === "i" ? 1 : 0, style === "b" ? 1 : 0); cr.setFontSize(size); const w = cr.textExtents(t).xAdvance, room = SBE.textWidth(t, size, style), q = w > room ? room / w : 1; cr.save(); cr.translate(x - (al === "c" ? w / 2 : al === "r" ? w : 0) * q, y); cr.scale(q, 1); cr.moveTo(0, 0); cr.showText(t); cr.restore(); } }); cr.$dispose();
  }
  make(it, i) {
    const n = { t: it.t, id: it.id, w: null, f: null };
    if (it.t === "button") { const b = new Gtk.Button({ label: it.label }); b.get_child().set_line_wrap(true); b.get_child().set_xalign(0); b.connect("clicked", () => this.act(SB.view(this.G).items[i].act)); n.w = n.f = b; }
    else if (it.t === "text") n.w = n.f = new Gtk.Label({ wrap: true, xalign: 0, selectable: true, can_focus: true });
    else if (it.t === "check") { const c = new Gtk.CheckButton({ label: it.label, active: !!it.value }); this.name(c, it.label); c.connect("toggled", () => { if (this.filling) return; this.act(it.act, c.get_active()); if (!this.said && this.mode() === "voice") this.speak(c.get_active() ? "On" : "Off", true); }); n.w = n.f = c; }
    else if (it.t === "choose") {
      const row = new Gtk.Box({ spacing: 8 }), c = new Gtk.ComboBoxText({ hexpand: true }), l = new Gtk.Label({ label: it.label + ":", xalign: 0 }); l.set_mnemonic_widget(c); this.name(c, it.label);
      c.connect("changed", () => { if (!this.filling) this.act(it.act, c.get_active_id()); }); row.pack_start(l, false, false, 0); row.pack_start(c, true, true, 0); n.w = row; n.f = c;
    } else if (it.t === "entry") {
      const row = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 4 }), e = new Gtk.Entry({ max_length: it.long ? 2000 : 40, text: it.value || "" }), l = new Gtk.Label({ label: it.label, xalign: 0 }); l.set_mnemonic_widget(e); this.name(e, it.label); e.connect("activate", () => this.act(it.submit)); row.add(l); row.add(e); n.w = row; n.f = n.entry = e;
    } else if (it.t === "zone") { const g = new Gtk.Grid({ column_spacing: it.wrap === 12 ? 3 : 6, row_spacing: 6, column_homogeneous: true }); this.name(g, it.label); n.w = g; this.zones[it.id] = { grid: g, cells: [] }; }
    else if (it.t === "row") { const g = new Gtk.Grid({ column_spacing: 6, row_spacing: 6 }); this.name(g, it.label); n.w = g; n.row = it.items.map((b, k) => { const x = new Gtk.Button({ label: b.label, can_focus: k === 0 }); x._row = n; x.connect("clicked", () => { x.set_can_focus(true); this.act(b.act, undefined, true); }); this.name(x, b.label); g.attach(x, k % 5, Math.floor(k / 5), 1, 1); return x; }); }
    this.fill(n, it); return n;
  }
  fill(n, it) {
    this.filling = true;
    if (it.t === "button") { if (n.w.get_label() !== it.label) { n.w.set_label(it.label); n.w.get_child().set_line_wrap(true); n.w.get_child().set_xalign(0); } this.name(n.w, it.label, it.desc || (it.key && it.key.length === 1 ? "Key " + it.key.toUpperCase() : null)); const s = n.w.get_style_context(); it.main ? s.add_class("main") : s.remove_class("main"); }
    else if (it.t === "text") { n.w.set_text(it.text); this.name(n.w, it.text); }
    else if (it.t === "check") n.w.set_active(!!it.value);
    else if (it.t === "choose") {
      const o = JSON.stringify(it.options); if (n.o !== o) { n.o = o; n.f.remove_all(); for (const [id, text] of it.options) n.f.append(String(id), text); }
      n.f.set_active_id(String(it.value));
      // Ask for the list's accessible parts now, so a screen reader hears its first entry (Sona's LESSONS.md).
      try { const pa = n.f.get_popup_accessible(), menu = pa && pa.get_widget ? pa.get_widget() : null; if (menu) { menu.get_accessible(); menu.get_children().forEach((c, k) => { c.get_accessible();
        // Without a screen reader, the app voice says each entry of the open list.
        if (!c._heard && it.options[k]) { c._heard = true; c.connect("select", () => { if (this.mode() === "voice" && !this.filling && menu.get_mapped()) this.speak(it.options[k][1], true); }); } }); } } catch (e) { /* older GTK */ }
    } else if (it.t === "zone") { this.name(n.w, it.label); this.fillZone(this.zones[it.id], it); }
    this.filling = false;
  }
  render() {
    const G = this.G, v = SB.view(G); this.shownPv = G.pv; this.win.set_title(v.title + " - " + SB.NAME);
    const shape = v.id + "|" + v.lines.length + "|" + v.items.map(i => i.t + ":" + (i.t === "button" || i.t === "zone" || i.t === "entry" ? "" : i.act || i.label || "")).join(",") + v.items.map(i => i.fresh === undefined ? "" : i.fresh).join("") + (v.picture ? "p" : "");
    if (shape === this.shape) { this.title.set_text(v.title); v.lines.forEach((t, i) => { if (this.lines[i].get_text() !== t) { this.lines[i].set_text(t); this.name(this.lines[i], t); } }); v.items.forEach((it, i) => this.fill(this.nodes[i], it)); this.fit(); return; }
    const focused = this.win.get_focus(), had = v.id === this.shownId && focused ? this.nodes.findIndex(n => focused === n.w || focused.is_ancestor(n.w)) : -1; this.shape = shape; this.shownId = v.id; this.zones = {};
    const box = new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL, spacing: 8, margin: 16 }); this.title = new Gtk.Label({ label: v.title, wrap: true, xalign: 0 }); this.title.get_style_context().add_class("title"); box.add(this.title);
    this.lines = v.lines.map(t => { const l = new Gtk.Label({ label: t, wrap: true, xalign: 0, selectable: true, can_focus: true }); this.name(l, t); box.add(l); return l; });
    this.music = null; this.musicHigh = 0; this.musicWide = 0; if (v.picture) { this.music = this.picture(); this.music.set_size_request(-1, 160); box.add(this.music); }
    this.nodes = v.items.map((it, i) => this.make(it, i)); for (const n of this.nodes) box.add(n.w);
    const scroll = new Gtk.ScrolledWindow({ hscrollbar_policy: Gtk.PolicyType.NEVER }), view = new Gtk.Viewport(); view.add(box); view.set_focus_vadjustment(scroll.get_vadjustment()); box.set_focus_vadjustment(scroll.get_vadjustment()); scroll.add(view); this.scroll = scroll;
    // Nothing has the focus while the pages change places, so nothing is read that you did not go to.
    this.quiet = true; this.win.set_focus(null); const old = this.holder.get_children(); this.holder.add(scroll); scroll.show_all(); this.holder.set_visible_child(scroll); for (const c of old) c.destroy(); this.win.set_focus(null); this.quiet = false;
    this.name(box, v.title); box.get_accessible().set_role(Atk.Role.PANEL); if (this.pageId !== v.id && this.pageId && !this.said && this.mode() === "voice") { this.speak(v.title, true); this.said = true; } this.pageId = v.id;
    const zone = v.items.find(i => i.t === "zone"), z = zone && this.roll(zone.id);
    const to = had >= 0 && this.nodes[had] ? this.nodes[had].f || (z && z.b) : zone && zone.list ? z.b : (this.nodes.find(n => n.f) || {}).f;
    if (to && !this.coming) to.grab_focus();
    // GTK selects all of a label's text when it is shown; nobody asked for that.
    const labels = this.lines.concat(this.nodes.filter(n => n.t === "text").map(n => n.w)); GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { if (this.scroll === scroll && !this.closed) for (const l of labels) { try { l.select_region(0, 0); } catch (e) { /* gone */ } } return false; });
  }
  onFocus(w) {
    if (!w) return; const c = w._cell; if (c && !this.filling) { SB.landed(this.G, c.zone, c.i); }
    if (this.quiet) return; let node = w; while (node && !(node instanceof Gtk.ComboBoxText) && node.get_parent && !(node.get_parent() instanceof Gtk.Box) && node.get_parent()) node = node.get_parent(); if (node instanceof Gtk.ComboBoxText) w = node;
    const acc = w.get_accessible(); let t = acc ? Atk.Object.prototype.get_name.call(acc) || "" : ""; if (w instanceof Gtk.CheckButton) t += w.get_active() ? ", on" : ", off"; if (w instanceof Gtk.ComboBoxText) t += ", " + (w.get_active_text() || ""); if (w instanceof Gtk.Entry) t += ", " + (w.get_text() || "empty");
    if (!t) return; if (this.sounds.cur) this.duck(t); if (this.mode() === "voice") this.speak(t, !this.said);
  }
  // While the music plays, the picture goes with it.
  markNow() { const c = this.sounds.cur; if (!c || !this.G.playing || c.R.song) { if (this.playPlace) { this.playPlace = null; this.fit(); } return; } const w = SBY.whereIs(c.R, this.sounds.position()), q = SBM.findIn(SB.score(this.G), this.G.st, this.G.v, w.bar, w.tick), o = this.playPlace; if (!o || o.bar !== q.bar || o.i !== q.i) { this.playPlace = q; this.fit(); } }
  // ---- Keys
  onKey(ev) {
    const [, val] = ev.get_keyval(), [, code] = ev.get_keycode(), state = ev.get_state()[1], name = Gdk.keyval_name(val) || "", ctrl = !!(state & Gdk.ModifierType.CONTROL_MASK), shift = !!(state & Gdk.ModifierType.SHIFT_MASK), alt = !!(state & Gdk.ModifierType.MOD1_MASK);
    let k = KEYS[name] || (name.length === 1 ? name.toLowerCase() : /^KP_\d$/.test(name) ? name[3] : null); if ((shift || alt) && code >= 10 && code <= 18) k = String(code - 9); if (!k || (alt && (ctrl || !/^(up|down|1|2)$/.test(k)))) return false;
    k = (ctrl ? "ctrl+" : "") + (shift && k !== "=" ? "shift+" : "") + (alt ? "alt+" : "") + k; return this.press(k);
  }
  press(k) {
    const w = this.win.get_focus(), cell = w && w._cell; if (w instanceof Gtk.Entry && !/^(escape|f\d)$/.test(k)) return false;
    if (w instanceof Gtk.Label && /^ctrl\+c$/.test(k) && w.get_selection_bounds()[0]) return false;
    if (w && w._row && /^(left|right|home|end)$/.test(k)) { const l = w._row.row, i = l.indexOf(w), n = k === "home" ? 0 : k === "end" ? l.length - 1 : i + (k === "left" ? -1 : 1); if (l[n]) { l[n].set_can_focus(true); l[n].grab_focus(); l[i].set_can_focus(false); } return true; }
    if (!cell && /^(enter|kpenter|space)$/.test(k)) return false;   // these press the button
    if (this.G.page !== "score" && /^(up|down)$/.test(k)) { let c = w; while (c && !(c instanceof Gtk.ComboBoxText)) c = c.get_parent(); if (!c) { this.win.child_focus(k === "up" ? Gtk.DirectionType.TAB_BACKWARD : Gtk.DirectionType.TAB_FORWARD); return true; } }
    const evs = SB.key(this.G, k, cell ? cell.zone : null); if (!evs) return false; this.run(evs); return true;
  }
  quit() { if (this.closed) return; this.closed = true; if (this.beat) GLib.source_remove(this.beat); if (this.late) GLib.source_remove(this.late); if (this.ducked) GLib.source_remove(this.ducked); this.sounds.close(); this.speaker.close(); writeSave(this.G.store); this.win.destroy(); }
}

// A check for tests: writes a small score through the window's own keys and buttons, plays, prints, saves and opens it.
async function selfTest(w) {
  const G = w.G, must = (ok, what) => { if (!ok) throw new Error(what); }, pause = ms => new Promise(r => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => { r(); return false; }));
  const shots = GLib.getenv("BP_SHOTS"), shot = async name => { if (!shots) return; await pause(250); const gw = w.win.get_window(), pb = Gdk.pixbuf_get_from_window(gw, 0, 0, gw.get_width(), gw.get_height()); if (pb) pb.savev(GLib.build_filenamev([shots, name + ".png"]), "png", [], []); };
  const label = () => { const f = w.win.get_focus(); return f ? Atk.Object.prototype.get_name.call(f.get_accessible()) || "" : "nothing"; }, find = re => { const n = w.nodes.find(x => x.t === "button" && re.test(x.w.get_label())); must(n, "button " + re + " on " + w.shownId); return n.w; }, click = re => { const b = find(re); b.grab_focus(); b.clicked(); }, S = () => SB.score(G);
  must(/Empty bar/.test(label()), "starts on an empty bar: " + label()); await shot("k1-empty"); for (const k of "cdef") w.press(k); must(/^F 4, quarter/.test(label()), "four notes: " + label()); w.press("g"); must(/^Bar 2\. G 4, quarter/.test(label()), "next bar: " + label()); w.press("8"); must(/G sharp 4/.test(label()), "sharp: " + label());
  w.press("3"); w.press("a"); must(/A 4, eighth/.test(label()), "eighth: " + label()); w.press("up"); must(/B 4, eighth/.test(label()), "up: " + label()); w.press("shift+3"); must(/chord, eighth/.test(label()), "chord: " + label()); w.press("alt+up"); must(/note 1 of 2/.test(label()), "in the chord: " + label()); w.press("escape"); await shot("k2-notes");
  w.press("left"); w.press("left"); must(/F 4, quarter/.test(label()), "back over the bar line: " + label()); w.press("shift+left"); must(/chosen/.test(label()), "chosen: " + label()); w.press("s"); must(/Slur over the chosen notes/.test(label()), "slur: " + label()); w.press("ctrl+z"); must(/^Undone: slur/.test(label()), "undone: " + label());
  const row = w.nodes.filter(n => n.row)[2].row; row[0].grab_focus(); row[0].clicked(); must(w.win.get_focus() === row[0], "the focus stays on the button"); w.press("right"); must(label() === "Lower", "along the buttons: " + label()); w.press("ctrl+home"); must(w.win.get_focus()._cell, "back on the notes: " + label());
  w.press("space"); if (Gst) { must(w.sounds.cur, "plays"); await pause(1300); const p = w.sounds.position(); must(p > 0.5 && p < 2, "time goes on: " + p); must(w.playPlace, "the picture follows"); w.press("enter"); must(!w.sounds.cur && G.i > 0, "stops at the place of the music: " + G.i); w.press("ctrl+end"); w.press("space"); for (let i = 0; i < 160 && G.playing; i++) await pause(100); must(!w.sounds.cur && !G.playing, "ends by itself, after " + w.sounds.position()); w.press("ctrl+home"); }
  w.press("t"); must(w.shownId === "time", "time page"); w.nodes[0].f.set_active_id("3/4"); click(/^U\. Use this time/); must(w.shownId === "score" && S().bars[G.bar].m[0] === 3, "three four"); w.press("ctrl+l"); must(w.shownId === "words", "words page"); w.nodes.find(n => n.entry).entry.set_text("La la-la"); click(/^Put them/); must(/sung: /.test(SBM.describe(SB.cur(G))), "words: " + SBM.describe(SB.cur(G))); await shot("k3-words");
  w.act("page:mine"); await shot("k4-mine"); click(/^Example: Twinkle/); must(/Twinkle/.test(S().title), "example"); await shot("k5-example"); w.press("pagedown"); must(/Piano, right hand/.test(label()), "next staff: " + label()); w.press("u"); w.press("space"); if (Gst) { await pause(1200); must(w.sounds.cur && w.sounds.position() > 0.4, "a longer score plays"); await shot("k5-playing"); } w.press("space"); must(!w.sounds.cur, "stops");
  for (const a of ["inst", "clef", "key", "time", "rhythm", "tempo", "theory", "march", "terms", "listen", "ear", "writeout", "kit", "jazz", "changes", "rsection", "jterms", "harmony", "check", "roman", "scale", "rework", "marks", "dyn", "text", "chord", "words", "bars", "goto", "transpose", "mix", "details", "new", "export", "settings", "help"]) { w.act("page:" + a); must(w.nodes.length, a); await shot("k6-" + a); w.act("back"); if (w.shownId !== "score") w.act("page:score"); }
  w.press("ctrl+end"); w.press("3"); w.press("c"); w.press("ctrl+5"); must(/quintuplet/.test(label()), "a quintuplet: " + label()); w.press("ctrl+z"); w.press("z"); must(w.shownId === "theory" && /^H\. The harmony/.test(w.nodes[0].f.get_label ? w.nodes[0].f.get_label() : "H. The harmony"), "theory page"); click(/^H\. The harmony/); must(w.shownId === "harmony", "harmony page"); w.act("back"); w.act("back"); w.act("page:score"); w.press("shift+m"); must(w.shownId === "march", "marching page"); w.act("march:add"); w.press("d"); must(/Rim shot, /.test(label()), "a rim shot: " + label()); w.press("shift+m"); click(/^F\. Flam/); must(/flam/.test(label()), "a flam: " + label()); w.press("shift+k"); must(w.shownId === "kit", "the kit page"); w.act("kit:pick", "corps"); must(S().staves[G.st].kit.id === "corps", "another snare"); await shot("k6-kit2"); w.act("page:score"); w.press("ctrl+z"); must(!S().staves[G.st].kit, "undone"); await shot("k6-drumline"); w.press("shift+m"); await shot("k6-march2"); w.act("page:score"); for (let i = 0; i < 3; i++) w.press("ctrl+z"); must(S().staves.length === 3, "the drumline is gone again: " + S().staves.length); w.press("ctrl+home"); w.act("page:export"); for (const [re, end] of [[/^P\. Sheet/, "pdf"], [/^X\. MusicXML/, "musicxml"], [/^M\. MIDI/, "mid"], [/^W\. Sound/, "wav"]]) { G.saved = ""; click(re); for (let i = 0; i < 100 && !G.saved; i++) await pause(100); must(new RegExp("^Saved as .*\\." + end).test(G.saved || ""), "saved " + end + ": " + G.saved); }
  GLib.setenv("BP_OPEN", GLib.build_filenamev([MUSIC_DIR, "Twinkle twinkle little star.musicxml"]), true); w.act("page:mine"); click(/^F\. Open a MusicXML/); await pause(400); must(S().staves.length === 3 && G.store.scores.length === 3 && /Twinkle/.test(S().title), "opened again: " + G.note);
  if (Gst) {
    if (!GLib.getenv("BP_SONG")) GLib.setenv("BP_SONG", GLib.build_filenamev([MUSIC_DIR, "Twinkle twinkle little star.wav"]), true); w.act("page:score"); w.press("shift+l"); must(w.shownId === "listen", "the song page"); click(/^F\. Open a sound file/); for (let i = 0; i < 200 && !G.song; i++) await pause(50); must(G.song && G.song.secs > 20, "a sound file is opened: " + G.note); await shot("k8-listen"); w.act("song:speed", "0.5"); w.act("song:play"); await pause(900); must(w.sounds.cur && w.sounds.position() > 0.3, "the song plays"); w.act("song:play"); must(!w.sounds.cur && G.song.at > 0.1 && G.song.at < 2, "and stops at " + G.song.at); w.nodes.filter(n => n.entry).forEach((n, i) => n.entry.set_text(["0", "0:08"][i] || "")); w.act("song:from"); must(G.song.b === 8, "a part"); w.act("page:ear"); click(/^F\. The first note/); for (let i = 0; i < 200 && !G.heard; i++) await pause(50); must(/The first note is/.test(G.note), "a hint: " + G.note); await shot("k8-ear"); w.act("page:writeout"); const many = G.store.scores.length; click(/^W\. Write it/); for (let i = 0; i < 200 && G.store.scores.length === many; i++) await pause(50); must(w.shownId === "score" && G.store.scores.length === many + 1, "the song is written: " + G.note); await shot("k8-written"); w.press("shift+p"); await pause(300); must(w.sounds.cur, "the song plays while you write"); w.press("shift+p"); must(!w.sounds.cur, "and stops"); w.act("page:mine"); w.act("open:2"); G.store.scores.splice(3); G.dirty = true; w.act("page:score");
    w.act("page:listen"); w.nodes.filter(n => n.entry).pop().entry.set_text("https://youtu.be/dQw4w9WgXcQ?t=5"); w.act("tube"); must(/localhost:\d+\/tube\.html\?v=dQw4w9WgXcQ&t=5$/.test(w.tubeUrl || ""), "YouTube: " + w.tubeUrl); const conn = await new Promise((res, rej) => new Gio.SocketClient().connect_to_host_async("127.0.0.1", w.webPort, null, (c, r) => { try { res(c.connect_to_host_finish(r)); } catch (e) { rej(e); } })); conn.get_output_stream().write_all(new TextEncoder().encode("GET /tube.html?v=x HTTP/1.1\r\n\r\n"), null); const got = await new Promise(res => conn.get_input_stream().read_bytes_async(4096, 0, null, (s, r) => res(new TextDecoder().decode(s.read_bytes_finish(r).toArray())))); must(/^HTTP\/1\.1 200 OK/.test(got), "the YouTube page is served: " + got.slice(0, 80)); w.act("page:score");
  }
  w.act("set:contrast", true); w.act("set:large", true); await shot("k7-contrast"); must(JSON.parse(readText(SAVE)).scores.length === 3, "saved by itself"); must(w.spoken.some(t => /^A 4, eighth/.test(t)), "the voice says the notes");
  print("SELFTEST OK " + G.store.scores.length + " scores, " + (w.sounds.pieces || 0) + " pieces of music, " + w.spoken.length + " lines spoken"); w.quit();
}
const app = new Gtk.Application({ application_id: APP_ID, flags: Gio.ApplicationFlags.FLAGS_NONE });
let main = null;
app.connect("activate", () => {
  if (main) { main.win.present(); return; } main = new Win(app);
  if (GLib.getenv("BP_SELFTEST")) GLib.timeout_add(GLib.PRIORITY_DEFAULT, 400, () => { selfTest(main).catch(e => { print("SELFTEST FAILED " + e + "\n" + e.stack); main.quit(); }); return false; });
});
app.run([System.programInvocationName].concat(ARGV));
