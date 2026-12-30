#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Score by Ear. Copyright (C) 2026 Carol and Josh (jhdrummer3).
# Runs the Linux app's self-test on a hidden screen (Xvfb), with its own home, config and runtime folders
# and its own D-Bus session. It never touches the real desktop, screen reader or accessibility
# bus. The music really plays, into a silent output.
#   nix-shell -p gjs gtk3 gst_all_1.gstreamer gst_all_1.gst-plugins-base gst_all_1.gst-plugins-good gst_all_1.gst-libav xvfb dbus gobject-introspection --run 'bash tests/run-private-display-test.sh'
set -euo pipefail
echo 900 > /proc/self/oom_score_adj 2>/dev/null || true   # if memory runs out, this test stops first, not the screen reader
cd "$(dirname "$0")/.."
T=$(mktemp -d /tmp/sb-test.XXXXXX)
trap 'kill ${XPID:-} 2>/dev/null || true; rm -rf "$T"' EXIT
mkdir -p "$T/home" "$T/run" "$T/config" "$T/data" "$T/cache"; chmod 700 "$T/run"
exec 3>"$T/displayno"
Xvfb -displayfd 3 -screen 0 1280x1024x24 -nolisten tcp >/dev/null 2>&1 &
XPID=$!
for _ in $(seq 50); do [ -s "$T/displayno" ] && break; sleep 0.1; done
D=":$(cat "$T/displayno")"; [ "$D" != ":0" ] || { echo "Refusing to use the real display"; exit 1; }
env -i PATH="$PATH" GI_TYPELIB_PATH="${GI_TYPELIB_PATH:-}" XDG_DATA_DIRS="${XDG_DATA_DIRS:-}" GST_PLUGIN_SYSTEM_PATH_1_0="${GST_PLUGIN_SYSTEM_PATH_1_0:-}" \
  HOME="$T/home" XDG_RUNTIME_DIR="$T/run" XDG_CONFIG_HOME="$T/config" XDG_DATA_HOME="$T/data" XDG_CACHE_HOME="$T/cache" \
  DISPLAY="$D" NO_AT_BRIDGE=1 BP_SILENT=1 BP_SELFTEST=1 BP_SHOTS="${BP_SHOTS:-}" BP_SAY="${BP_SAY:-}" \
  dbus-run-session -- timeout 120 gjs linux/main.js > "$T/log" 2>&1 || true
grep -E '^SAY |SELFTEST|JS ERROR|CRITICAL|@.*:[0-9]' "$T/log" | head -200 || true
grep -q "SELFTEST OK" "$T/log" || { echo "NOT OK"; tail -5 "$T/log"; exit 1; }
echo "Files left in the cache: $(find "$T/cache/score-by-ear" -type f 2>/dev/null | wc -l)"
