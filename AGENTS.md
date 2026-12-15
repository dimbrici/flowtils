# Flowtils contributor instructions

- After completing changes, commit and push a conventionally named branch, open
  a pull request, and notify the user with its URL. Keep the PR open for review.
- Branches use a Conventional Commit type and lowercase slug: feat/reusable-workflows,
  fix/tag-update, docs/usage, ci/checks. Never prefix branches with codex/
  or another agent name. main, dependabot/…, and release-please--… are exceptions.
- Commit messages and PR titles use Conventional Commits: type(scope)!: subject.
  Supported types: build, chore, ci, docs, feat, fix, perf, refactor, revert, style, test.
- Use the human's Git identity and omit AI attribution and co-author trailers,
  following the imported Black Museum guard.
- For this owner's commits, use Git name dimbrici and email
  <43417646+dimbrici@users.noreply.github.com>. Do not use the inherited global identity.
- Keep actions usable from other repositories. Bundled scripts resolve from
  github.action_path; the working directory belongs to the caller.
- Pin external actions to commit SHAs and retain version comments for Dependabot.
- Run make check and make test before handing off changes.
- Release-please owns version.txt, .release-please-manifest.json, and
  CHANGELOG.md. Public action and workflow changes follow semantic versioning.

- Local consumer hooks are exported by `.pre-commit-hooks.yaml`. Keep scripts relative
  to that cached checkout and Git commands relative to the consumer. The install-hooks
  hook adds a full-ref pre-push guard before pre-commit, which only exposes one push ref.
  Consumer integration tests exercise the packaged manifest with real Git hooks.
