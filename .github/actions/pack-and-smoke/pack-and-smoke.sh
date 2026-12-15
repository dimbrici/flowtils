#!/usr/bin/env bash
set -euo pipefail

if [[ ! "$BINARY" =~ ^[a-zA-Z0-9][a-zA-Z0-9._-]*$ ]] ||
   [[ ! "$STABLE_NAME" =~ ^[a-zA-Z0-9][a-zA-Z0-9._-]*\.tgz$ ]]; then
  echo "binary and stable-name must be filenames, without directory components" >&2
  exit 2
fi

scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
# npm lifecycle scripts can write before the JSON array.
npm pack --json --loglevel=error | sed -n '/^\[/,$p' >"$scratch/pack.json"
versioned=$(node - "$scratch/pack.json" <<'NODE'
const fs = require('node:fs');
const path = require('node:path');
const [info] = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
if (!info || path.basename(info.filename) !== info.filename) {
  throw new Error('npm returned an invalid tarball filename');
}
if (info.version !== process.env.VERSION) {
  throw new Error('package version does not match expected version');
}
const packed = new Set(info.files.map((file) => file.path));
const required = process.env.REQUIRED_FILES.split(/\r?\n/).filter(Boolean);
const missing = required.filter((file) => !packed.has(file));
if (missing.length) throw new Error('missing from tarball: ' + missing.join(', '));
process.stdout.write(info.filename);
NODE
)
if [[ "$versioned" != "$STABLE_NAME" ]]; then
  cp "$versioned" "$STABLE_NAME"
fi
npm install --global --prefix "$scratch/install" --no-audit --no-fund "$PWD/$STABLE_NAME"
out=$("$scratch/install/bin/$BINARY" --version)
if [[ "$out" != "$VERSION" && "$out" != "$VERSION ("* ]]; then
  echo "expected '$VERSION' or '$VERSION (<revision>)', got '$out'" >&2
  exit 1
fi
if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
  printf 'versioned=%s\ntarball=%s/%s\n' "$versioned" "$PWD" "$STABLE_NAME" >>"$GITHUB_OUTPUT"
fi
echo "smoke test passed: $out"
