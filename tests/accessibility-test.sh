#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Score by Ear. Copyright (C) 2026 Carol and Josh (jhdrummer3).
# Checks what a screen reader gets from the Linux window: real key presses on a hidden screen (Xvfb), and a
# listener on an accessibility bus of its own. It has its own home and runtime folders and its own D-Bus session,
# makes no sound, and never touches the real desktop, screen reader or accessibility bus.
#   nix-shell -p gjs gtk3 gst_all_1.gstreamer gst_all_1.gst-plugins-base gst_all_1.gst-plugins-good gst_all_1.gst-libav xvfb xdotool dbus gobject-introspection at-spi2-core python3 python3Packages.pygobject3 --run 'bash tests/accessibility-test.sh'
set -euo pipefail
echo 900 > /proc/self/oom_score_adj 2>/dev/null || true   # if memory runs out, this test stops first, not the screen reader
cd "$(dirname "$0")/.."
T=$(mktemp -d /tmp/sb-at.XXXXXX); trap 'kill ${XPID:-} 2>/dev/null || true; rm -rf "$T"' EXIT
mkdir -p "$T/home" "$T/run" "$T/data" "$T/share"; chmod 700 "$T/run"
L=${AT_SPI_LAUNCHER:-}; IFS=: read -ra DIRS <<< "${XDG_DATA_DIRS:-}:${GI_TYPELIB_PATH:-}:/usr/share:/usr/lib"
for d in "${DIRS[@]}"; do d=${d%%/share*}; d=${d%%/lib*}; [ -z "$L" ] && [ -x "$d/libexec/at-spi-bus-launcher" ] && L=$d/libexec/at-spi-bus-launcher; done; true
[ -n "$L" ] || { echo "at-spi-bus-launcher was not found"; exit 1; }
exec 3>"$T/displayno"; Xvfb -displayfd 3 -screen 0 1280x1024x24 -nolisten tcp >/dev/null 2>&1 & XPID=$!
for _ in $(seq 50); do [ -s "$T/displayno" ] && break; sleep 0.1; done
D=":$(cat "$T/displayno")"; { [ "$D" != ":" ] && [ "$D" != ":0" ]; } || { echo "Refusing to use the real display"; exit 1; }
env -i PATH="$PATH" GI_TYPELIB_PATH="${GI_TYPELIB_PATH:-}" PYTHONPATH="${PYTHONPATH:-}" XDG_DATA_DIRS="${XDG_DATA_DIRS:-}" GST_PLUGIN_SYSTEM_PATH_1_0="${GST_PLUGIN_SYSTEM_PATH_1_0:-}" \
  HOME="$T/home" XDG_RUNTIME_DIR="$T/run" XDG_CONFIG_HOME="$T/home/.config" XDG_DATA_HOME="$T/data" XDG_CACHE_HOME="$T/home/.cache" \
  DISPLAY="$D" BP_SILENT=1 BP_SAY=1 TEST_DIR="$T" AT_SPI_LAUNCHER="$L" ATSPI_DBUS_IMPLEMENTATION=dbus-daemon LANG=C.UTF-8 \
  dbus-run-session -- timeout 170 python3 tests/accessibility_test.py
