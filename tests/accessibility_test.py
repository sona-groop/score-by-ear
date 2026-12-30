# SPDX-License-Identifier: AGPL-3.0-or-later
# Score by Ear. Copyright (C) 2026 Carol and Josh (jhdrummer3).
# The listener of accessibility-test.sh. Run it only through that script: it makes the private folders first.
import os, subprocess, sys, time
T, D = os.environ["TEST_DIR"], os.environ["DISPLAY"]
assert D != ":0" and os.environ["XDG_RUNTIME_DIR"].startswith(T) and os.environ["HOME"].startswith(T)
launcher = subprocess.Popen([os.environ["AT_SPI_LAUNCHER"], "--launch-immediately"], stderr=subprocess.DEVNULL); time.sleep(1)
where = subprocess.run(["gdbus", "call", "--session", "--dest", "org.a11y.Bus", "--object-path", "/org/a11y/bus", "--method", "org.a11y.Bus.GetAddress"], capture_output=True, text=True).stdout
print("accessibility bus:", where.strip()); assert T in where, "this is not a private accessibility bus"
import gi
gi.require_version("Atspi", "2.0")
from gi.repository import Atspi, GLib
Atspi.init(); heard = []; twice = []; bad = []; n = 0
def words(o):
    r = o.get_role_name(); s = o.get_state_set(); t = o.get_name() or ""
    if r == "check box": t += ", " + ("checked" if s.contains(Atspi.StateType.CHECKED) else "not checked")
    # GTK gives the focus to a nameless button inside a list. Linda and Orca then read the list above it, and what is chosen in it.
    if r == "toggle button" and not t:
        p = o.get_parent()
        while p and p.get_role_name() not in ("combo box", "frame"): p = p.get_parent()
        if p and p.get_role_name() == "combo box": return chosen(p)
    return (r, t)
def chosen(p):
    q = Atspi.Accessible.get_selection_iface(p); c = q.get_selected_child(0) if q and q.get_n_selected_children() else None
    return ("combo box", (p.get_name() or "") + ", " + ((c.get_name() if c else "") or ""))
def on(e):
    try:
        if e.type.startswith("object:state-changed:focused") and e.detail1: heard.append(words(e.source))
    except GLib.Error: pass
lis = Atspi.EventListener.new(on); lis.register("object:state-changed:focused")
app = subprocess.Popen(["gjs", "linux/main.js"], stdout=open(T + "/said", "w"), stderr=open(T + "/log", "w"))
loop = GLib.MainContext.default()
def settle(s=0.35):
    end = time.time() + s
    while time.time() < end:
        while loop.pending(): loop.iteration(False)
        time.sleep(0.01)
def x(*a): return subprocess.run(["xdotool", *a], capture_output=True, text=True).stdout.strip()
win = ""
for _ in range(60):
    settle(0.2); win = x("search", "--onlyvisible", "--name", "Score by Ear").split("\n")[0]
    if win: break
assert win, "no window: " + open(T + "/log").read()[-500:]
x("windowfocus", win); settle(1.5)
def press(k, s=0.35):   # a busy computer gets up to 4 seconds more to answer
    heard.clear(); x("key", k); settle(s); end = time.time() + 4
    while not heard and k != "Escape" and time.time() < end: settle(0.1)
    if heard: settle(0.05)
    return heard[-1] if heard else None
def must(ok, what):
    global n; n += 1
    if not ok: bad.append(what); print("NOT OK " + what)
def frame():
    d = Atspi.get_desktop(0)
    for i in range(d.get_child_count()):
        a = d.get_child_at_index(i)
        if a and a.get_child_count(): return a.get_child_at_index(0)
def walk(o, out):
    if not o: return out
    s = o.get_state_set()
    if not s.contains(Atspi.StateType.SHOWING) and o.get_role_name() not in ("frame",): pass
    out.append((o.get_role_name(), chosen(o)[1] if o.get_role_name() == "combo box" else o.get_name() or "", s.contains(Atspi.StateType.FOCUSABLE), s.contains(Atspi.StateType.VISIBLE), s.contains(Atspi.StateType.FOCUSED)))
    if o.get_role_name() != "combo box":
        for i in range(o.get_child_count()): walk(o.get_child_at_index(i), out)
    return out
# Writing and moving: every key gives one new focus with the right words
STEPS = [("c", "C 4, quarter"), ("d", "D 4, quarter"), ("e", "E 4, quarter"), ("f", "F 4, quarter"), ("g", "Bar 2. G 4, quarter"), ("Left", "Bar 1, 4 4 time, C major. F 4, quarter"), ("Left", "E 4, quarter"), ("Up", "F 4, quarter"), ("Down", "E 4, quarter"), ("8", "E sharp 4"), ("7", "E 4, quarter"), ("shift+3", "chord"), ("alt+Up", "note 1 of 2"), ("Escape", "chord"), ("Right", "F 4, quarter"), ("shift+Left", "chosen"), ("Escape", None), ("ctrl+Home", "C 4, quarter"), ("Page_Down", "left hand"), ("Page_Up", "right hand"), ("ctrl+z", "Undone"), ("Right", ""), ("Delete", "rest")]
for k, want in STEPS:
    h = press(k); print("  %-11s %s" % (k, h))
    if want is None: continue
    must(h is not None, k + " says nothing"); must(h is None or want in h[1], "%s should say %s, and says %s" % (k, want, h)); must(len(set(heard)) <= 1, "%s is heard as different things: %s" % (k, heard))   # GTK itself sends each one twice
# Every page: a title, a place to be, and a name on everything that can have the focus; Tab reaches all of it
PAGES = [("i", "Instruments"), ("k", "Key"), ("t", "Time"), ("shift+r", "Rhythm"), ("shift+t", "Tempo"), ("z", "Theory"), ("shift+m", "Marching"), ("shift+j", "Jazz"), ("shift+l", "Learn a song"), ("shift+k", "Drum kit"), ("m", "Marks"), ("y", "Dynamics"), ("l", "Bar"), ("n", "Go to"), ("q", "Clef"), ("ctrl+l", "Words"), ("ctrl+k", "Chord"), ("ctrl+t", "Words"), ("ctrl+shift+t", "Transpose"), ("ctrl+s", "Print"), ("ctrl+o", "My scores"), ("ctrl+n", "New"), ("F1", "Help")]
for k, title in PAGES:
    press("ctrl+Home"); h = press(k, 0.5); f = frame()
    if h and h[0] == "combo box": must(", " in h[1] and not h[1].endswith(", "), "%s: the list does not say what is chosen: %s" % (k, h))
    name = f.get_name(); tree = walk(f, []); can = [t for t in tree if t[2] and t[3] and t[0] not in ("frame", "panel", "scroll pane", "viewport")]
    print("  %-13s %-46s first: %s, %d places" % (k, name, h, len(can))); must(title in name, k + " should open " + title + ", not " + name); must(h is not None and h[1], k + " says no first place")
    for r, t, _a, _b, _c in can: must(t.strip() != "", "%s: a %s has no name" % (name, r))
    seen = []; 
    for _ in range(len(can) + 3):
        q = press("Tab", 0.09); twice.append(len(heard))
        if q: seen.append(q); must(q[1].strip() != "", name + ": Tab comes to a nameless " + q[0])
    buttons = {t[1] for t in can if t[0] in ("push button", "button")}; missing = buttons - {s[1] for s in seen} - {h[1] if h else ""}
    lists = [q[1] for q in seen if q[0] == "combo box"]; must(all(", " in q and not q.endswith(", ") for q in lists), name + ": a list does not say what is chosen: " + str(lists))
    must(not missing, name + ": Tab does not reach " + ", ".join(sorted(missing))); b = press("Escape", 0.5)
    if not frame().get_name().startswith("Untitled"): b = press("Escape", 0.5)   # this page was inside another one
    must(frame().get_name().startswith("Untitled"), "Escape goes back from " + name); must(b is not None and b[1], "Escape from " + name + " says no place")
# A list with the arrows: open it, go down, choose; the new choice is heard
press("ctrl+s", 0.6); a = press("Tab", 0.3); heard.clear(); x("key", "space"); settle(0.6); x("key", "Down"); settle(0.3); inside = list(heard); x("key", "Return"); settle(0.6); shown = [t for t in walk(frame(), []) if t[0] == "combo box"]
print("  a list:", a, "inside:", inside, "after:", [t[1] for t in shown]); must(any("A4" in t[1] for t in shown), "choosing in a list works and is named"); said = open(T + "/said").read(); must("SAY A4" in said, "the app voice says the entries of an open list: " + said[-300:]); press("Escape", 0.5)
# The score page itself, with its rows of buttons, and Tab
press("ctrl+Home"); tree = walk(frame(), [])
for r, t, a, v, _f in tree:
    if a and v and r not in ("frame", "panel", "scroll pane", "viewport"): must(t.strip() != "", "score: a %s has no name" % r)
tabs = [press("Tab", 0.12) for _ in range(12)]; print("  Tab on the score:", [t[1] if t else None for t in tabs]); must(all(t and t[1] for t in tabs), "every Tab says something")
print("  focus messages for one Tab:", sorted(set(twice))); log = open(T + "/log").read(); must("JS ERROR" not in log and "CRITICAL" not in log, "errors in the log: " + log[-600:])
app.terminate(); launcher.terminate()
print("ACCESSIBILITY %s: %d checks, %d faults" % ("OK" if not bad else "NOT OK", n, len(bad))); sys.exit(1 if bad else 0)
