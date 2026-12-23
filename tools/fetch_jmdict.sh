#!/bin/sh
# Downloads the latest JMdict (English) from scriptin/jmdict-simplified and builds the reading index
# used by build_content.py's dictionary check (tools/data/jmdict_readings.json.gz, not committed).
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
T=$(git ls-remote --tags https://github.com/scriptin/jmdict-simplified | sed -n 's#.*refs/tags/\(3\.[0-9.]*+[0-9]*\)$#\1#p' | sort -V | tail -1)
W=$(mktemp -d)
curl -sSL -o "$W/j.zip" "https://github.com/scriptin/jmdict-simplified/releases/download/${T}/jmdict-eng-${T}.json.zip"
(cd "$W" && unzip -q j.zip)
python3 -I "$HERE/jmdict_index.py" "$W"/jmdict-eng-*.json "$HERE/data/jmdict_readings.json.gz"
rm -rf "$W"
