#!/usr/bin/env bash
set -euo pipefail
scripts="$ACTION_PATH/../../scripts"
pr=$(jq -er '.pull_request.number' "$GITHUB_EVENT_PATH")
repo=$(jq -er '.repository.full_name' "$GITHUB_EVENT_PATH")
# Read live text so this also works after the optional cleanup job.
metadata=$(gh api "repos/$repo/pulls/$pr")
if bash "$scripts/is-release-pr.sh" "$repo" <<<"$metadata"; then
  CHECK_AUTHORSHIP=false
  echo "Skipping attribution checks for a trusted release-please PR."
fi
title=$(jq -r '.title' <<<"$metadata")
body=$(jq -r '.body // ""' <<<"$metadata")
head_ref=$(jq -r '.head.ref' <<<"$metadata")
bash "$scripts/check-conventional-commit.sh" --text "$title"
bash "$scripts/check-branch-name.sh" "$head_ref"
if [[ "$CHECK_AUTHORSHIP" == "true" ]]; then
  bash "$scripts/check-commit-message.sh" --text "$title"
  bash "$scripts/check-commit-message.sh" --text "$body"
fi
if [[ "$CHECK_AUTHORSHIP" == "true" || "$CHECK_COMMIT_MESSAGES" == "true" ]]; then
  # API pagination covers fork commits without checking out or executing PR code.
  commits=$(gh api --paginate --slurp "repos/$repo/pulls/$pr/commits?per_page=100")
  expected=$(jq -er '.commits' <<<"$metadata")
  actual=$(jq -er '[.[][]] | length' <<<"$commits")
  if [[ "$actual" != "$expected" ]]; then
    echo "cannot validate all $expected commits: GitHub returned $actual (the PR API caps at 250)" >&2
    exit 1
  fi
  commit_lines=$(jq -c '.[][]' <<<"$commits")
  while IFS= read -r commit; do
    message=$(jq -r '.commit.message' <<<"$commit")
    if [[ "$CHECK_COMMIT_MESSAGES" == "true" ]]; then
      bash "$scripts/check-conventional-commit.sh" --text "$message"
    fi
    if [[ "$CHECK_AUTHORSHIP" == "true" ]]; then
      bash "$scripts/check-commit-message.sh" --text "$message"
      for identity in author committer; do
        value=$(jq -r --arg kind "$identity" '.commit[$kind] | "\(.name) <\(.email)>"' <<<"$commit")
        bash "$scripts/check-commit-message.sh" --identity "$value"
      done
    fi
  done <<<"$commit_lines"
fi
