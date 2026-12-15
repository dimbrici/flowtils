#!/usr/bin/env bash
# Validate the first line of a commit message or PR title.
set -euo pipefail
if [[ $# == 2 && "$1" == "--text" ]]; then
  message=$2
elif [[ $# == 1 && -f "$1" ]]; then
  message=$(cat "$1")
else
  echo "usage: $0 <message-file> | --text <message>" >&2
  exit 2
fi
subject=${message%%$'\n'*}
pattern='^(build|chore|ci|docs|feat|fix|perf|refactor|revert|style|test)(\([^)]+\))?!?: [^[:space:]].*$'
if [[ ! "$subject" =~ $pattern ]]; then
  echo "expected a Conventional Commit: type(scope)!: subject" >&2
  exit 1
fi
