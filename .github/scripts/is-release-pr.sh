#!/bin/sh
# Recognize the release-please PRs created by this repository's Actions bot.
# Read the live REST pull-request payload on stdin, not a contributor's checkout.
set -eu
[ "$#" -eq 1 ] || exit 2
jq -e --arg repo "$1" '
  .user.login == "github-actions[bot]" and
  .user.type == "Bot" and
  .head.repo.full_name == $repo and
  .base.repo.full_name == $repo and
  ((.head.ref // "") | startswith("release-please--"))
' >/dev/null
