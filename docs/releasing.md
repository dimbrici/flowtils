# Releasing Flowtils

Flowtils has one repository-wide version. Every action and reusable workflow
releases together. The simple release-please strategy updates version.txt,
CHANGELOG.md, and .release-please-manifest.json. The initial release is 0.1.0.

## Repository setup

1. Push the initial Conventional Commit to main to install the workflows.
2. In Settings → Actions → General, allow GitHub Actions to create and approve
   pull requests. The release job requests contents: write and pull-requests: write.
3. Optionally add RELEASE_PLEASE_TOKEN, a GitHub App token or PAT with Contents
   and Pull requests read/write access. The workflow falls back to GITHUB_TOKEN.
4. Import .github/rulesets/branch-names.json into the repository's rulesets.

The GitHub CLI equivalent for the branch creation rule is:

~~~sh
gh api --method POST repos/dimbrici/flowtils/rulesets \
  --input .github/rulesets/branch-names.json
~~~

Inspect existing rulesets first to avoid duplicates. Local hooks and CI already
enforce branch naming; the ruleset also blocks unsupported prefixes on GitHub.

## Main branch protection

The main-protection ruleset is recorded in .github/rulesets/main.json. It requires
a pull request, resolved review conversations, and passing checks / pre-commit
and pr-text / validate checks from GitHub Actions. Branches must be up to date
before merging. Force pushes and deletion are blocked, with no bypass actors.
No additional reviewer is required, allowing the sole maintainer to merge PRs.

Use the ruleset file with the GitHub rulesets API to reproduce this policy.
Inspect existing rulesets and update the matching rule instead of creating duplicates.

GITHUB_TOKEN-created PRs do not trigger normal PR workflows. Use an App token or
PAT when release PRs must run required checks automatically. Otherwise, explicitly
run the checks on the release branch before merging. Editing the PR title does
not make a GITHUB_TOKEN-created PR trigger CI.

## Release process

1. Merge changes with Conventional Commit messages. feat adds a feature, fix
   corrects behavior, and breaking changes use ! or a BREAKING CHANGE footer.
2. Each push to main updates a release PR with the proposed version and changelog.
3. Review and merge it. The next main push creates the exact vX.Y.Z tag and GitHub
   Release, then advances vX and vX.Y in that same workflow run.

Before 1.0, features and breaking changes increment the minor version; fixes
increment the patch. After 1.0, breaking changes increment the major version.
Changes to required inputs, output semantics, permissions, runtime requirements,
and validation rules can be breaking.

Exact release tags stay fixed. Only major/minor aliases move. The alias updater
resolves annotated tags to commits and refuses backwards or diverged history
moves. Rerun a failed tag-update job from the same workflow run; repeating an
update to the same commit is safe.

Flowtils does not publish an npm package. GitHub loads action and workflow files
directly from the requested Git tag or commit.

## Validation

~~~sh
make check
make test
~~~

Tests cover consumer CLI pack/install, missing package files and version mismatch,
PR metadata pagination, fork behavior, Conventional Commit and branch rejection,
attribution cleanup, annotated tags, and moving tag safeguards. Local checks do
not execute GitHub's hosted engine or create real release PRs. The first pushed
run verifies GitHub-side permissions and release-please behavior.
