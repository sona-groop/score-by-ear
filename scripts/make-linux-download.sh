#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 Carol and Josh (jhdrummer3).
# Builds the Linux download for a release: dist/ScoreByEar-Linux.tar.gz
# dist/ScoreByEar-Linux-Installer.sh, and the web version, dist/ScoreByEar-Web.zip.
#   bash scripts/make-linux-download.sh [TAG]     (default: the newest tag)
# The download holds the app's code from TAG. The starter "score-by-ear" at the top runs it.
set -euo pipefail
cd "$(dirname "$0")/.."
TAG=${1:-$(git describe --tags --abbrev=0)}
OUT=dist; mkdir -p "$OUT"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
git archive --prefix=ScoreByEar/ "$TAG" | tar x -C "$W"
# Only the starter and the .sh scripts may be marked as programs.
find "$W/ScoreByEar" -type f -exec chmod a-x {} +
chmod +x "$W/ScoreByEar/score-by-ear" "$W/ScoreByEar"/scripts/*.sh
tar czf "$OUT/ScoreByEar-Linux.tar.gz" --owner=0 --group=0 --sort=name -C "$W" ScoreByEar
cp scripts/linux-installer.sh "$OUT/ScoreByEar-Linux-Installer.sh"
(cd "$W/ScoreByEar/www" && zip -qr - .) > "$OUT/ScoreByEar-Web.zip"
echo "Made $OUT/ScoreByEar-Web.zip, $OUT/ScoreByEar-Linux.tar.gz and $OUT/ScoreByEar-Linux-Installer.sh from $TAG."
