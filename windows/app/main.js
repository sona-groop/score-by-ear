// SPDX-License-Identifier: AGPL-3.0-or-later
// Score by Ear for Windows: shows the app (www) in a window that NVDA, JAWS and Narrator can read, and gives
// it the Music folder and the window that asks for a file. Only the YouTube page, which opens in your web browser, uses the internet. Copyright (C) 2026 Carol and Josh (jhdrummer3).
"use strict";
const { app, BrowserWindow, Menu, ipcMain, session, dialog, shell } = require("electron"), http = require("http");
const path = require("path"), fs = require("fs");
if (!app.requestSingleInstanceLock()) app.quit();
// Tests only (never set on a real computer): no sound is heard, no speech, and a self-test.
const TEST = process.env.BP_TEST === "1";
if (TEST) { app.commandLine.appendSwitch("mute-audio"); app.commandLine.appendSwitch("disable-speech-api"); }
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
let win = null, web = null;
app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
ipcMain.on("reader", e => { e.returnValue = app.accessibilitySupportEnabled; });
ipcMain.on("test", e => { e.returnValue = TEST; });
const methods = {
  quit: () => { app.quit(); return true; },
  // Saves in Music, Score by Ear. A file that is there already is never replaced.
  save: a => {
    const m = /^([\w -]{1,90})\.(wav|mid|pdf|musicxml)$/.exec(a.name || ""); if (!m || !(a.bytes instanceof Uint8Array)) throw new Error("bad file");
    const dir = path.join(app.getPath("music"), "Score by Ear"); fs.mkdirSync(dir, { recursive: true });
    let file = a.name; for (let i = 2; fs.existsSync(path.join(dir, file)); i++) file = m[1] + " " + i + "." + m[2];
    fs.writeFileSync(path.join(dir, file), a.bytes, { flag: "wx" }); return file;
  },
  // Asks which MusicXML file, and gives its bytes.
  open: async () => {
    let file = TEST ? process.env.BP_OPEN : null;
    if (!TEST) { const r = await dialog.showOpenDialog(win, { title: "Open a MusicXML file", properties: ["openFile"], filters: [{ name: "MusicXML", extensions: ["musicxml", "xml", "mxl"] }, { name: "All files", extensions: ["*"] }] }); if (r.canceled || !r.filePaths[0]) return null; file = r.filePaths[0]; }
    if (!file) return null; if (fs.statSync(file).size > 30e6) throw new Error("too big"); return { name: path.basename(file), bytes: new Uint8Array(fs.readFileSync(file)) };
  },
  // Asks for a sound file, and gives its bytes.
  openSound: async () => {
    let file = TEST ? process.env.BP_SONG : null;
    if (!TEST) { const r = await dialog.showOpenDialog(win, { title: "Open a sound file", properties: ["openFile"], filters: [{ name: "Sound files", extensions: ["mp3", "wav", "ogg", "oga", "opus", "flac", "m4a", "aac", "mp4", "webm", "weba"] }, { name: "All files", extensions: ["*"] }] }); if (r.canceled || !r.filePaths[0]) return null; file = r.filePaths[0]; }
    if (!file) return null; if (fs.statSync(file).size > 300e6) throw new Error("too big"); return { name: path.basename(file), bytes: new Uint8Array(fs.readFileSync(file)) };
  },
  // YouTube's player wants to be on a web page. This serves that one page, to this computer only, and opens it in the web browser.
  tube: async a => {
    if (!/^[\w-]{11}$/.test(a.id || "")) throw new Error("bad address");
    if (!web) { const files = { "/tube.html": "text/html", "/tube.js": "text/javascript", "/style.css": "text/css" }; const s = http.createServer((q, r) => { const p = q.url.split("?")[0], type = q.method === "GET" && Object.prototype.hasOwnProperty.call(files, p) ? files[p] : null; r.writeHead(type ? 200 : 404, { "Content-Type": (type || "text/plain") + "; charset=utf-8" }); r.end(type ? fs.readFileSync(path.join(__dirname, "www", p.slice(1))) : ""); }); await new Promise((ok, no) => { s.once("error", no); s.listen(0, "127.0.0.1", ok); }); web = s; }
    const url = "http://localhost:" + web.address().port + "/tube.html?v=" + a.id + (Number(a.at) > 0 ? "&t=" + Math.floor(Number(a.at)) : ""); if (!TEST) await shell.openExternal(url); return url;
  },
  shot: async a => { if (!TEST || !process.env.BP_SHOTS || !/^[\w-]+$/.test(a.name || "")) return false; const img = await win.webContents.capturePage(); fs.writeFileSync(path.join(process.env.BP_SHOTS, a.name + ".png"), img.toPNG()); return true; }
};
ipcMain.handle("host", (_e, method, args) => { const f = Object.prototype.hasOwnProperty.call(methods, method) ? methods[method] : null; if (!f) throw new Error("unknown"); return f(args || {}); });
if (process.platform === "win32") app.setAppUserModelId("org.sona.ScoreByEar");
app.whenReady().then(() => {
  session.defaultSession.webRequest.onBeforeRequest((d, done) => done({ cancel: !/^(file|blob|data|devtools):/.test(d.url) }));
  session.defaultSession.setPermissionRequestHandler((_w, _p, done) => done(false));
  // No Edit menu: its keys would take Control C, V and Z away from the notes. Text boxes have them anyway.
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: "&File", submenu: [{ role: "quit", label: "E&xit" }] },
    { label: "&View", submenu: [{ role: "zoomIn" }, { role: "zoomOut" }, { role: "resetZoom" }, { role: "togglefullscreen" }] }
  ]));
  win = new BrowserWindow({ width: 1000, height: 860, title: "Score by Ear", icon: path.join(__dirname, "icon.ico"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", e => e.preventDefault());
  if (TEST) win.webContents.on("console-message", e => { if (e.level === "error" || e.level === "warning") console.log("SELFTEST console: " + e.message); });
  win.loadFile(path.join(__dirname, "www", "index.html"));
  if (TEST && process.env.BP_SELFTEST) win.webContents.on("did-finish-load", () => {
    win.webContents.executeJavaScript("window.appSelfTest()", true).then(r => { console.log("SELFTEST " + r); app.quit(); }, e => { console.log("SELFTEST FAILED " + e); app.exit(1); });
  });
});
app.on("window-all-closed", () => app.quit());
