#!/bin/sh
# Runs in the consumer repository; its sibling guard belongs to Flowtils.
set -eu

if [ "$#" -eq 0 ] && [ -n "${FLOWTILS_BRANCH_NAME:-}" ]; then
    set -- "$FLOWTILS_BRANCH_NAME" "${FLOWTILS_BRANCH_BASE:-origin/main}"
fi
if [ "$#" -lt 1 ] || [ "$#" -gt 2 ]; then
    echo "usage: new-branch.sh <type>/<slug> [base-ref]" >&2
    echo "For the pre-commit manual hook, set FLOWTILS_BRANCH_NAME and optional FLOWTILS_BRANCH_BASE." >&2
    exit 2
fi
script_dir=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
"$script_dir/check-branch-name.sh" "$1"
git switch -c "$1" "${2:-origin/main}"
