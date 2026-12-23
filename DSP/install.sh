#!/bin/sh
# Installs one or more of Gunnar Tynes' VST3 plugins on a Mac.
#   curl -fsSL https://gunnartynes.com/DSP/install.sh | sh -s -- REMANENCE
# Downloads the plugin, puts it in your own VST3 folder (no password needed) and stops.
# Files fetched this way are not blocked by macOS, so nothing has to be unlocked by hand.
set -eu
main() {
  base="https://github.com/gunnitynes/gunnartynes-site/releases/download/dsp-vst3"
  dest="${VST3_DIR:-$HOME/Library/Audio/Plug-Ins/VST3}"
  [ "$(uname)" = "Darwin" ] || { echo "These plugins are for macOS only."; exit 1; }
  [ $# -gt 0 ] || { echo "Which plugin? Copy the line from the plugin's page."; exit 1; }
  mkdir -p "$dest"
  tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
  for name in "$@"; do
    case "$name" in *[!A-Za-z0-9._-]*|"") echo "Not a plugin name: $name"; exit 1;; esac
    echo "Downloading $name ..."
    curl -fL --progress-bar -o "$tmp/p.zip" "$base/$name-macOS-VST3.zip" || { echo "Could not download $name."; exit 1; }
    rm -rf "$tmp/x"; mkdir "$tmp/x"; ditto -x -k "$tmp/p.zip" "$tmp/x"
    found="$(find "$tmp/x" -maxdepth 3 -name '*.vst3' -type d -prune -print | head -n 1)"
    [ -n "$found" ] || { echo "No plugin inside the download."; exit 1; }
    codesign --verify --deep "$found" 2>/dev/null || { echo "The download is damaged. Please try again."; exit 1; }
    xattr -dr com.apple.quarantine "$found" 2>/dev/null || true
    b="$(basename "$found")"
    # the new copy is complete before the old one goes
    rm -rf "$dest/.$b.new"; ditto "$found" "$dest/.$b.new"
    rm -rf "$dest/$b"; mv "$dest/.$b.new" "$dest/$b"
    echo "Installed: $dest/$b"
  done
  echo "Done. Restart your music program, or rescan its plugins."
}
main "$@"
