#!/usr/bin/env bash
# Rebuild the bundled Quran word tags and verb tables from their open sources.
# The built files are committed, so this is only needed when a source changes.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"
cd "$tmp"
git clone -q https://github.com/mustafa0x/quran-morphology morph
git -C morph checkout -q 8f38b39016824284f9ed16ae15069ff9102c4acf
npm pack -q quran-json@3.1.2 >/dev/null
mkdir names
tar xzf quran-json-*.tgz -C names
python3 -I "$root/scripts/build_quran.py" morph/quran-morphology.txt \
  names/package/dist/quran_en.json "$root/public/content/ar"
python3 -m venv venv
venv/bin/pip install -q libqutrub==1.2.4.1
venv/bin/python -I "$root/scripts/build_verbs.py" "$root/public/content/ar"
rm -rf "$tmp"
