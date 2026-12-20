#!/bin/sh
# Has Mozilla sign this version of Seek as a self-distributed Firefox add-on, then adds it to firefox/ and to
# firefox/updates.json, which installed copies check for updates. Bump "version" in manifest.json first.
# Needs addons.mozilla.org API keys in ~/.config/seek/amo.env (WEB_EXT_API_KEY=..., WEB_EXT_API_SECRET=...).
# Writes only firefox/ in this repo; commit and push afterwards.
set -eu
cd "$(dirname "$0")/.."
KEYS="${SEEK_AMO_ENV:-$HOME/.config/seek/amo.env}"
[ -f "$KEYS" ] || { echo "sign: no keys at $KEYS" >&2; exit 1; }
VERSION=$(python3 -c 'import json; print(json.load(open("manifest.json"))["version"])')
OUT=$(mktemp -d)
set -a; . "$KEYS"; set +a
npx --yes web-ext@8 sign --channel unlisted --source-dir . --artifacts-dir "$OUT" \
  --ignore-files "docs/**" "*.md" "firefox/**" "scripts/**" --approval-timeout 840000
cp "$OUT"/*.xpi "firefox/seek-$VERSION.xpi"
python3 - "$VERSION" <<'PY'
import json, sys
v = sys.argv[1]; p = 'firefox/updates.json'
d = json.load(open(p)); ups = d['addons']['seek@i-dipanshu']['updates']
if not any(u['version'] == v for u in ups):
    ups.append({'version': v, 'update_link': f'https://raw.githubusercontent.com/i-dipanshu/seek/main/firefox/seek-{v}.xpi'})
open(p, 'w').write(json.dumps(d, indent=2) + '\n')
PY
echo "sign: firefox/seek-$VERSION.xpi ready; commit and push it with firefox/updates.json"
