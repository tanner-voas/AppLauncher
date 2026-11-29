#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
source "$root/scripts/release-auth.sh"
# Use a fake git command to check the command boundary without actual credentials.
# No real network calls or GitHub secrets are used here.
export APP_LAUNCHER_PUSH_TOKEN=test-promotion-token
export GITHUB_ACTIONS=true
calls=0
git() {
    calls=$((calls + 1))
    [[ "$1" == -c && "$2" == 'http.https://github.com/.extraheader=' ]]
    [[ "$3" == '--config-env=http.https://github.com/.extraheader=RELEASE_PUSH_AUTH' ]]
    [[ "$4" == push && "$5" == --atomic && "$6" == origin ]]
    [[ "$RELEASE_PUSH_AUTH" == "AUTHORIZATION: basic $(printf 'x-access-token:test-promotion-token' | base64 | tr -d '\n')" ]]
    [[ "$7" == candidate:refs/heads/main && "$8" == candidate:refs/heads/production ]]
}
release_push --atomic origin candidate:refs/heads/main candidate:refs/heads/production >/dev/null
[[ $calls == 1 && -z ${RELEASE_PUSH_AUTH+x} ]]
echo 'PASS: promotion uses command-local authorization with checkout header reset'
unset APP_LAUNCHER_PUSH_TOKEN
if release_push --atomic origin candidate:refs/heads/main candidate:refs/heads/production >/dev/null 2>&1; then exit 1; fi
[[ $calls == 1 ]]
echo 'PASS: CI fails closed without promotion credential'
unset GITHUB_ACTIONS
git() { [[ "$1" == push && "$2" == --atomic ]]; calls=$((calls + 1)); }
release_push --atomic origin candidate:refs/heads/main candidate:refs/heads/production
[[ $calls == 2 ]]
echo 'PASS: local regression tests retain normal Git authentication'
