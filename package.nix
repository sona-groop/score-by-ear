# SPDX-License-Identifier: AGPL-3.0-or-later
# Score by Ear. Copyright (C) 2026 Carol and Josh (jhdrummer3).
{ lib, stdenv, gjs, gtk3, gobject-introspection, wrapGAppsHook3, gst_all_1, at-spi2-core
, gsettings-desktop-schemas, python3, espeak-ng, procps }:

stdenv.mkDerivation {
  pname = "score-by-ear";
  version = "1.5.0";
  src = lib.cleanSource ./.;
  nativeBuildInputs = [ wrapGAppsHook3 gobject-introspection ];
  buildInputs = [ gjs gtk3 at-spi2-core gsettings-desktop-schemas
    gst_all_1.gstreamer gst_all_1.gst-plugins-base gst_all_1.gst-plugins-good gst_all_1.gst-libav ];
  dontBuild = true;
  installPhase = ''
    runHook preInstall
    d=$out/share/score-by-ear
    mkdir -p $d/www $d/linux $out/bin
    cp www/glyphs.js www/music.js www/theory.js www/march.js www/jazz.js www/listen.js www/kits.js www/tube.html www/tube.js www/style.css www/synth.js www/engrave.js www/xml.js www/library.js www/score.js www/OFL.txt $d/www/
    cp linux/main.js linux/speak_helper.py linux/app_voices.py $d/linux/
    cat > $out/bin/score-by-ear <<SH
    #!${stdenv.shell}
    exec ${gjs}/bin/gjs $d/linux/main.js "\$@"
    SH
    chmod +x $out/bin/score-by-ear
    install -Dm644 data/org.sona.ScoreByEar.desktop $out/share/applications/org.sona.ScoreByEar.desktop
    install -Dm644 data/org.sona.ScoreByEar.svg $out/share/icons/hicolor/scalable/apps/org.sona.ScoreByEar.svg
    runHook postInstall
  '';
  preFixup = ''
    gappsWrapperArgs+=(--prefix PATH : ${lib.makeBinPath [ python3 espeak-ng procps gjs ]})
  '';
  meta = {
    description = "Score by Ear: write sheet music by ear, with every note spoken; plays, prints and trades MusicXML";
    license = lib.licenses.agpl3Plus;
    mainProgram = "score-by-ear";
    platforms = lib.platforms.linux;
  };
}
