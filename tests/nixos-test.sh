#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Score by Ear. Copyright (C) 2026 Carol and Josh (jhdrummer3).
# Tests the Linux download's Nix path in a private container with Nix (no nixpkgs channel):
# the starter's installer builds Score by Ear with Nix and adds it to the profile,
# then the installed app runs its self-test on a hidden screen inside the container.
#   nix-shell -p podman --run 'bash tests/nixos-test.sh'
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=$(mktemp); podman run --rm -v "$PWD/dist:/dist:ro" docker.io/nixos/nix bash -c '
set -e
export NIX_CONFIG="sandbox = false
filter-syscalls = false
experimental-features = nix-command flakes"
cd /tmp && tar xzf /dist/ScoreByEar-Linux.tar.gz
bash ScoreByEar/scripts/build-linux.sh 2>&1 | grep -v "^copying\|^building\|^these\|^  /nix" | tail -4
command -v score-by-ear || ls ~/.nix-profile/bin
nix-shell -I nixpkgs=https://github.com/NixOS/nixpkgs/archive/nixos-unstable.tar.gz -p xvfb dbus --run "Xvfb :5 -nolisten tcp >/dev/null 2>&1 & sleep 3; DISPLAY=:5 NO_AT_BRIDGE=1 BP_SILENT=1 BP_SELFTEST=1 dbus-run-session --config-file=\$(dirname \$(dirname \$(command -v dbus-daemon)))/share/dbus-1/session.conf -- score-by-ear 2>&1 | grep -v Gtk-WARNING | grep -E \"SELFTEST|JS ERROR|CRITICAL\"" 2>&1 | grep -v "^copying\|^these\|^  /nix\|^building\|^unpacking" | tail -12
' | tee "$OUT"
OK=0; grep -q "SELFTEST OK" "$OUT" || OK=1; rm -f "$OUT"; [ $OK = 0 ] || echo "NOT OK: the app did not pass its self-test"; exit $OK
