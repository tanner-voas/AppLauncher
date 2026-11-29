#!/usr/bin/env bash
# Read credentials are installed by actions/checkout for all GitHub submodules.
# Only promotion uses AppLauncher's repository-scoped GITHUB_TOKEN instead.
release_push() {
    if [[ -z ${APP_LAUNCHER_PUSH_TOKEN:-} ]]; then
        if [[ ${GITHUB_ACTIONS:-} == true ]]; then
            echo '::error title=Missing promotion token::AppLauncher GITHUB_TOKEN is required' >&2
            return 1
        fi
        # Local tests and manual local releases use their normal Git credentials.
        git push "$@"
        return
    fi
    local auth
    auth=$(printf 'x-access-token:%s' "$APP_LAUNCHER_PUSH_TOKEN" | base64 | tr -d '\n')
    if [[ ${GITHUB_ACTIONS:-} == true ]]; then
        printf '::add-mask::%s\n' "$auth"
    fi
    # An empty extraheader resets the checkout-provided authorization header.
    # Keep the replacement in a command-local environment, not Git config or argv.
    RELEASE_PUSH_AUTH="AUTHORIZATION: basic $auth" \
        git -c http.https://github.com/.extraheader= \
            --config-env=http.https://github.com/.extraheader=RELEASE_PUSH_AUTH \
            push "$@"
}
