// SPDX-License-Identifier: AGPL-3.0-or-later
// Score by Ear: YouTube's own player, with buttons for learning by ear. Copyright (C) 2026 Carol and Josh (jhdrummer3).
"use strict";
(() => {
  const $ = id => document.getElementById(id), q = new URLSearchParams(location.search), id = /^[\w-]{11}$/.test(q.get("v") || "") ? q.get("v") : "", at = Math.max(0, parseInt(q.get("t"), 10) || 0);
  let yt = null, ok = false, a = null, b = null, loop = false; const say = t => { $("status").textContent = $("status").textContent === t ? t + "\u00a0" : t; };
  const time = s => { s = Math.round(s); const m = Math.floor(s / 60), r = s % 60; return (m ? m + (m === 1 ? " minute" : " minutes") + (r ? " " : "") : "") + (r || !m ? r + (r === 1 ? " second" : " seconds") : ""); };
  const part = () => { $("part").textContent = a === null && b === null ? "No part is chosen." : "Part: from " + time(a || 0) + " to " + (b === null ? "the end" : time(b)) + "." + (loop ? " It is repeated." : ""); };
  const go = s => { yt.seekTo(Math.max(0, s), true); }, now = () => yt.getCurrentTime() || 0;
  const rate = up => { const l = yt.getAvailablePlaybackRates(), i = l.indexOf(yt.getPlaybackRate()), n = l[Math.max(0, Math.min(l.length - 1, i + up))]; yt.setPlaybackRate(n); say("Speed " + Math.round(n * 100) + " percent."); };
  const todo = [
    ["p", "Play or pause", () => { if (yt.getPlayerState() === 1) { yt.pauseVideo(); say("Paused at " + time(now()) + "."); } else { yt.playVideo(); say(""); } }],
    ["b", "Back 5 seconds", () => { go(now() - 5); say(time(Math.max(0, now() - 5)) + "."); }], ["o", "On 5 seconds", () => { go(now() + 5); say(time(now() + 5) + "."); }],
    ["l", "Slower", () => rate(-1)], ["f", "Faster", () => rate(1)],
    ["s", "The part starts here", () => { a = now(); if (b !== null && b < a + 0.5) b = null; part(); say("Starts at " + time(a) + "."); }],
    ["e", "The part ends here, and is repeated", () => { if (now() < (a || 0) + 0.5) { say("The end must come after the start."); return; } b = now(); loop = true; part(); say("Ends at " + time(b) + ". The part is repeated."); go(a || 0); }],
    ["g", "Go to the start of the part", () => { go(a || 0); yt.playVideo(); say(""); }],
    ["w", "The whole video again, without repeating", () => { a = b = null; loop = false; part(); say("The whole video."); }]
  ];
  const run = f => { if (!ok) { say("The video is not ready yet."); return; } f(); };
  for (const [k, name, f] of todo) { const n = document.createElement("button"); n.type = "button"; n.textContent = k.toUpperCase() + ". " + name; n.addEventListener("click", () => run(f)); $("buttons").appendChild(n); }
  const back = document.createElement("button"); back.type = "button"; back.textContent = "Back to the score"; const leave = () => { if (window.AppNative) location.href = "index.html"; else window.close(); }; if (window.AppNative) { back.addEventListener("click", leave); $("buttons").appendChild(back); window.appBack = () => { leave(); return true; }; }
  document.addEventListener("keydown", e => { if (e.ctrlKey || e.altKey || e.metaKey) return; const t = todo.find(x => x[0] === e.key.toLowerCase()); if (t) { e.preventDefault(); run(t[2]); } });
  setInterval(() => { if (ok && loop && b !== null && yt.getPlayerState() === 1 && now() >= b) go(a || 0); }, 60);
  if (!id) { say("This address has no video."); return; } $("link").href = "https://www.youtube.com/watch?v=" + id + (at ? "&t=" + at + "s" : "");
  const bad = t => { ok = false; say(t + " You can use the link to open it on YouTube itself."); $("link").focus(); };
  window.onYouTubeIframeAPIReady = () => {
    yt = new window.YT.Player("player", { videoId: id, width: "100%", height: "360", host: "https://www.youtube-nocookie.com", playerVars: { start: at, playsinline: 1, rel: 0, origin: location.origin },
      events: { onReady: () => { ok = true; window.tubeReady = true; const n = yt.getVideoData && yt.getVideoData().title; if (n) document.title = n + " - Score by Ear"; say((n ? n + ". " : "") + "Ready. Press P to play."); document.querySelector("button").focus(); }, onError: e => { window.tubeError = e.data; bad(e.data === 100 ? "This video is not there any more, or it is private." : e.data === 101 || e.data === 150 ? "The owner of this video does not let it play outside of YouTube." : "YouTube cannot play this video here."); } } });
  };
  const s = document.createElement("script"); s.src = "https://www.youtube.com/iframe_api"; s.onerror = () => bad("YouTube cannot be reached. Is this device on the internet?"); document.head.appendChild(s);
})();
