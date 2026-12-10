#!/bin/sh
# Full integration gate for the pinned AppLauncher release candidate.
set -eu
cd "$(dirname "$0")/.."
# The index records the exact submodule SHAs (including staged updates).
git submodule update --init --recursive
for repo in shared/pwa-core shared/google-drive $(git ls-files --stage apps | awk '$1=="160000"{print $4}'); do
    # Source metadata remains pinned and checked even if runtime tests are skipped.
    deprecated=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1])).get("deprecated",False) is True)' "$repo/package.json")
    if [ "$deprecated" = True ]; then
        printf '\n=== Deprecated, skipping runtime tests: %s ===\n' "$repo"
        continue
    fi
    printf '\n=== Testing %s ===\n' "$repo"
    (cd "$repo" && npm test)
done
python3 build.py
npm test
python3 scripts/check-release.py dist/release-manifest.json
