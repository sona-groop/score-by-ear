#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 Carol and Josh (jhdrummer3).
# Score by Ear: speaks for the Linux app with the voice chosen for all your apps
# (app_voices.py: Speech Dispatcher, or eSpeak NG). Used when no screen reader
# is running, or when the person chooses it.
# It reads lines on standard input:
#   SAY <rate> <0 or 1 for urgent> <text>   speak a message (urgent stops what is said)
#   READ <id> <rate> <text>                  read a line; prints "DONE <id>" when finished
#   READP <id> <rate> <pitch> <text>         the same, with another pitch (-100 to 100)
#   READER <id> <rate> <text>                your screen reader says the line (on Sona, Linda takes it
#                                            from the agent speech socket); "DONE <id>" about when it is
#                                            said. When no screen reader answers, the computer voice reads it.
#   STOP                                     be quiet
import json
import os
import select
import socket
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import app_voices  # noqa: E402


def done(ident):
    if ident:
        try:
            sys.stdout.write("DONE " + ident + "\n")
            sys.stdout.flush()
        except OSError:
            pass


def tell_reader(text):
    """Hands TEXT to the running screen reader, as Sona's own programs do. True if it took it."""
    path = os.path.join(os.environ.get("XDG_RUNTIME_DIR", ""), "sona-agent-speech.sock")
    request = json.dumps({"kind": "alert", "text": text, "source": "Score by Ear", "pids": []})
    try:
        with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as reader:
            reader.settimeout(1.5)
            reader.connect(path)
            reader.sendall(request.encode() + b"\n")
            return reader.recv(16) == b"ok\n"
    except OSError:
        return False


def main():
    queue, current, current_id = [], None, None
    at_reader = []  # (when it should be said by now, id) for lines the screen reader took
    buf = b""
    while True:
        ready, _, _ = select.select([sys.stdin.buffer], [], [], 0.08)
        if ready:
            data = os.read(sys.stdin.fileno(), 65536)
            if not data:
                app_voices.stop_all()
                return
            buf += data
            while b"\n" in buf:
                line, buf = buf.split(b"\n", 1)
                line = line.decode("utf-8", "replace")
                if line == "STOP":
                    for _, _, ident, _ in queue:
                        done(ident)
                    for _, ident in at_reader:
                        done(ident)
                    at_reader.clear()
                    queue.clear()
                    app_voices.stop_all()
                    done(current_id)
                    current, current_id = None, None
                elif line.startswith("READER "):
                    parts = line.split(" ", 3)
                    if len(parts) < 4:
                        continue
                    ident, rate, text = parts[1], parts[2], parts[3]
                    rate = int(rate) if rate.isdigit() else 175
                    if tell_reader(text):
                        at_reader.append((time.monotonic() + 0.6 + max(1, len(text.split())) * 60.0 / max(120, rate * 1.3), ident))
                    else:
                        queue.append((text, rate, ident, 0))
                elif line.startswith("SAY ") or line.startswith("READ ") or line.startswith("READP "):
                    pitch = 0
                    if line.startswith("READP "):
                        parts = line.split(" ", 4)
                        if len(parts) < 5:
                            continue
                        ident, rate, urgent, text = parts[1], parts[2], True, parts[4]
                        try:
                            pitch = max(-100, min(100, int(parts[3])))
                        except ValueError:
                            pitch = 0
                    else:
                        parts = line.split(" ", 3)
                        if len(parts) < 4:
                            continue
                        if parts[0] == "SAY":
                            rate, urgent, text, ident = parts[1], parts[2] == "1", parts[3], None
                        else:
                            ident, rate, urgent, text = parts[1], parts[2], True, parts[3]
                    rate = int(rate) if rate.isdigit() else 175
                    if urgent:
                        for _, _, old, _ in queue:
                            done(old)
                        queue.clear()
                        app_voices.stop_all()
                        done(current_id)
                        current, current_id = None, None
                    queue.append((text, rate, ident, pitch))
        now = time.monotonic()
        for item in [x for x in at_reader if x[0] <= now]:
            at_reader.remove(item)
            done(item[1])
        if current is not None and current.poll() is not None:
            done(current_id)
            current, current_id = None, None
        if queue and current is None:
            text, rate, ident, pitch = queue.pop(0)
            try:
                current, current_id = app_voices.start(text, rate, pitch=pitch), ident
            except OSError:
                done(ident)
                current, current_id = None, None


if __name__ == "__main__":
    main()
