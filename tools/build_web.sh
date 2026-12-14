#!/usr/bin/env bash
# Builds the browser version into build/web/.
# Downloads Godot and its web export templates (checked against the official
# SHA-512 sums) into a cache folder, exports the project, then moves the game
# data (index.pck) into index.pck.js, because the artifact host does not serve
# .pck files.
set -euo pipefail

GODOT_VERSION="${GODOT_VERSION:-4.8}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CACHE="${GODOT_CACHE:-$HOME/.cache/godot-$GODOT_VERSION}"
OUT="$ROOT/build/web"
NAME="Godot_v${GODOT_VERSION}-stable"
BIN="$CACHE/${NAME}_linux.x86_64"
TEMPLATES="$HOME/.local/share/godot/export_templates/${GODOT_VERSION}.stable"

fetch() { curl -sSfL -o "$CACHE/$1" "https://downloads.godotengine.org/?version=${GODOT_VERSION}&flavor=stable&slug=${2}"; }

mkdir -p "$CACHE"
if [ ! -x "$BIN" ] || [ ! -f "$TEMPLATES/web_nothreads_release.zip" ]; then
  echo "Downloading Godot $GODOT_VERSION..."
  curl -sSfL -o "$CACHE/SHA512-SUMS.txt" \
    "https://github.com/godotengine/godot/releases/download/${GODOT_VERSION}-stable/SHA512-SUMS.txt"
  fetch "${NAME}_linux.x86_64.zip" "linux.x86_64.zip&platform=linux.64"
  fetch "${NAME}_export_templates.tpz" "export_templates.tpz&platform=templates"
  (cd "$CACHE" && grep -E " ${NAME}_(linux\.x86_64\.zip|export_templates\.tpz)$" SHA512-SUMS.txt | sha512sum -c -)
  unzip -oq "$CACHE/${NAME}_linux.x86_64.zip" -d "$CACHE"
  mkdir -p "$TEMPLATES"
  unzip -oqj "$CACHE/${NAME}_export_templates.tpz" 'templates/web*' 'templates/version.txt' -d "$TEMPLATES"
  rm -f "$CACHE/${NAME}_export_templates.tpz" "$CACHE/${NAME}_linux.x86_64.zip"
fi

rm -rf "$OUT" && mkdir -p "$OUT"
cd "$ROOT"
"$BIN" --headless --import >/dev/null 2>&1 || true
"$BIN" --headless --export-release "Web" "$OUT/index.html"

# Move the game data into a script and point the loader at it.
{
  printf 'window.GODOT_PCK_DATA=(function(){var s=atob("'
  base64 -w0 "$OUT/index.pck"
  printf '");var b=new Uint8Array(s.length);for(var i=0;i<s.length;i++)b[i]=s.charCodeAt(i);return b.buffer;})();\n'
} > "$OUT/index.pck.js"
rm "$OUT/index.pck"
python3 - "$OUT" <<'EOF'
import pathlib, sys
out = pathlib.Path(sys.argv[1])
js = out / "index.js"
text = js.read_text()
old = "this.preloadFile(pack, pack),"
assert text.count(old) == 1, "Godot loader changed: update tools/build_web.sh"
js.write_text(text.replace(old, "this.preloadFile(window.GODOT_PCK_DATA || pack, pack),"))
html = out / "index.html"
text = html.read_text()
old = '<script src="index.js"></script>'
assert text.count(old) == 1, "Godot page changed: update tools/build_web.sh"
text = text.replace(old, '<script src="index.pck.js"></script>\n\t\t' + old)
text = text.replace("</title>", '</title>\n\t\t<meta name="claude:search" content="A 3D first-person medieval battle game played in the browser. Pick a main-hand weapon such as a longsword, spear or mace and an off-hand bow or shield, then fight alongside the blue army of knights against the red army on a grassy field. Open-source Godot game in the style of a knights team-battle arena.">', 1)
html.write_text(text)
EOF
cp "$ROOT/LICENSE" "$OUT/LICENSE.txt"
echo "Built: $OUT"
ls -la "$OUT"
