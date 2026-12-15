# Flowtils

## Reusable workflows

| Workflow under .github/workflows/ | Purpose | Caller permissions |
| --- | --- | --- |
| checks.yml | Caller's pre-commit and pre-push hooks | contents: read |
| node-ci.yml | Node matrix, changed-path filtering, optional CLI pack/install smoke test | contents: read, pull-requests: read |
| pr-text.yml | Conventional Commit titles/subjects, branch names, authorship, optional body cleanup | pull-requests: write |
| release-please.yml | Release PRs, changelogs, exact version tags, optional moving version tags | contents: write, pull-requests: write |
| pr-explorer.yml | Publish a pull request's explorer page to GitHub Pages, remove it on close | contents: write |
| npm-release-assets.yml | Test and pack a tagged npm CLI, attach stable and versioned tarballs | contents: write |

These workflows operate on the caller's repository. Flowtils helpers are loaded
from the called workflow's commit using GitHub's self-repository syntax.
Examples target the planned first release v0.1.0 and become usable once it is
published. Later, pin an exact release, SHA, or moving tag such as v0 or v0.1.

## Run repository hooks

Save this as .github/workflows/checks.yml in a consuming repository:

~~~yaml
name: checks
on:
  push:
    branches: [main]
  pull_request:
permissions: {}
jobs:
  checks:
    permissions:
      contents: read
    uses: dimbrici/flowtils/.github/workflows/checks.yml@v0.1.0
~~~

The caller supplies .pre-commit-config.yaml. Inputs: node-version (default 24),
config (default .pre-commit-config.yaml), and skip (comma-separated hook IDs).
Node hooks use the configured Node; other hook toolchains use pre-commit
environments. Run these cached checks with read permissions.

## Check a Node package

~~~yaml
jobs:
  node:
    permissions:
      contents: read
      pull-requests: read
    uses: dimbrici/flowtils/.github/workflows/node-ci.yml@v0.1.0
    with:
      working-directory: tools/my-cli
      pack-and-smoke: true
      binary: my-cli
      required-files: |
        package.json
        LICENSE
        dist/cli.js
      filters: |
        package:
          - 'tools/my-cli/**'
          - '.github/workflows/**'
~~~

The default matrix is Node 22/24 on Ubuntu and Node 24 on macOS. Override matrix
with a JSON matrix object. Filters must contain a group named package; omit
filters to run on all changes. Pushes always run. The package needs
package-lock.json and an npm test script. Optional pack-and-smoke requires the
installed binary to support --version, reporting the package version alone or
followed by a space and parenthesized revision, as Black Museum does.

## Check PR titles, commits, and branches

~~~yaml
name: pr-text
on:
  pull_request:
    types: [opened, synchronize, reopened, edited]
permissions: {}
jobs:
  pr-text:
    permissions:
      pull-requests: write
    uses: dimbrici/flowtils/.github/workflows/pr-text.yml@v0.1.0
    with:
      clean-body: true
~~~

PR titles and individual commit subjects use Conventional Commits. Branches
start with build/, chore/, ci/, docs/, feat/, fix/, perf/, refactor/, revert/,
style/, or test/, followed by a lowercase slug. Nested slugs are supported.
Agent prefixes such as codex/ are rejected. main, Dependabot, and release-please
branches are exceptions.

Black Museum's attribution guard rejects AI credit, co-author trailers, and AI
author/committer identities. Set check-authorship to false to opt out. Set
check-commit-messages to false to enforce only the PR title before squash merging.
Release-please PRs created by github-actions[bot] in the same repository skip
attribution checks and body cleanup automatically. The author must be the Actions
bot and the branch must start with release-please--; a release-like branch name
alone does not exempt a human or fork PR. Conventional Commit titles, individual
commit subjects, and branch names are still checked.
Validation reads all commit API pages without checking out PR code. API metadata
does not expose signer identities; local range checks retain that source check.
GitHub caps PR commit listings at 250; an incomplete listing fails validation
instead of silently skipping commits.

Body cleanup defaults to false. When enabled it removes source-defined attribution
footers in a separate write-permission job, only for same-repository PRs.
Fork PRs skip cleanup and still undergo validation with a read-only token.
Use the pull_request event; the caller grants write permission for the cleanup job.

## Serve a pull request explorer page

A pull request can come with an interactive page that explains it. Pages live on a
Pages branch, one folder per pull request, and are served at
`https://<owner>.github.io/<repo>/pr-<number>/`.

~~~yaml
name: pr-explorer
on:
  pull_request:
    types: [opened, synchronize, reopened, closed]
permissions: {}
jobs:
  pr-explorer:
    permissions:
      contents: write
    uses: dimbrici/flowtils/.github/workflows/pr-explorer.yml@v0.1.0
~~~

Inputs: source-dir (default .pr-explorer) and pages-branch (default gh-pages). Publish
and clean-up are separate jobs of one workflow. Publish copies the whole source-dir to
`pr-<number>/` when it holds an index.html, and does nothing otherwise, so a page can
also be put on the Pages branch by hand. A file in source-dir merges into the default
branch with its pull request. Clean-up removes `pr-<number>/` when the pull request
closes or merges. The caller creates the Pages branch once, with a .nojekyll file, and
sets Pages to serve it. Same-repository pull requests only: nothing from the pull
request is run, and a fork gets no write token. Calls share one concurrency group per
repository, so two pull requests cannot race on the branch.

## Release a caller repository

~~~yaml
name: release
on:
  push:
    branches: [main]
permissions: {}
concurrency:
  group: release-main
  cancel-in-progress: false
jobs:
  release:
    permissions:
      contents: write
      pull-requests: write
    uses: dimbrici/flowtils/.github/workflows/release-please.yml@v0.1.0
    with:
      publish-version-tags: true
    secrets:
      release-token: ${{ secrets.RELEASE_PLEASE_TOKEN }}
~~~

The caller owns release-please-config.json and .release-please-manifest.json.
Copy Flowtils' root configuration for an actions repository; use release-type:
node for an npm package. Inputs config-file, manifest-file, and target-branch
default to the standard filenames and main. Outputs: release-created (string
"true" when released), tag-name, and version.

publish-version-tags defaults to false. Enable it for an actions repository.
A stable v1.2.3 release advances v1 and v1.2. Prereleases do not publish aliases.
Backwards or diverged history moves fail. Pin a SHA for an immutable reference.
See [releasing](docs/releasing.md) for token and repository settings.

For an npm CLI distributed as GitHub release assets, add a dependent job:

~~~yaml
  assets:
    needs: release
    if: needs.release.outputs.release-created == 'true'
    permissions:
      contents: write
    uses: dimbrici/flowtils/.github/workflows/npm-release-assets.yml@v0.1.0
    with:
      tag: ${{ needs.release.outputs.tag-name }}
      binary: my-cli
      stable-name: my-cli.tgz
~~~

The asset workflow verifies tag ancestry and package version, installs without
a cache, tests the package, checks a clean checkout, then uploads both tarball
names with clobber for reruns. It never publishes to npm. Other inputs:
working-directory, node-version, target-branch, required-files.
This dependent job also works with tags created by GITHUB_TOKEN. A manual caller
can invoke it to repair an existing release.

## Composite actions

| Action path under .github/actions/ | Inputs | Outputs |
| --- | --- | --- |
| detect-changes | filters (required YAML) | changes (JSON filter names) |
| setup-node-deps | node-version (required), working-directory | none |
| run-hooks | config, skip, run-pre-push | none |
| pack-and-smoke | version, binary (required), working-directory, required-files, stable-name | versioned (filename), tarball (absolute stable path) |
| pr-text | token, check-authorship, check-commit-messages | none |
| clean-pr-body | token | none |
| update-version-tags | tag (required), token | none |
| pr-explorer | mode (required), pages-dir (required), pr-number (required), source-dir, token | none |

~~~yaml
steps:
  - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
    with:
      persist-credentials: false
  - uses: dimbrici/flowtils/.github/actions/setup-node-deps@v0.1.0
    with:
      node-version: "24"
~~~

Shell actions support Linux/macOS with Bash. run-hooks needs Python 3.10+ and
installs pinned pre-commit; hook toolchains such as Go depend on the caller's
hooks. Set up Node/npm before pack-and-smoke. PR actions require gh, jq, and a
pull_request event. detect-changes needs pull-requests: read and a pull_request
event. The setup/cache actions need the caller's checkout; PR/tag helpers load
independently of that checkout.

## Contributing

Install Node 22+ (24 recommended), Python, Go, and pre-commit, then run:

~~~sh
make hooks
make check
make test
~~~

Hooks enforce branch names, Conventional Commit messages, whitespace, YAML/JSON,
shell lint, workflow syntax, and workflow security. Tests run at pre-push.
Commit-msg hooks run on actual commits; test them with:

~~~sh
printf 'feat: add a reusable workflow\n' >/tmp/flowtils-commit-message
pre-commit run --hook-stage commit-msg --commit-msg-filename /tmp/flowtils-commit-message
~~~

The [branch creation ruleset](.github/rulesets/branch-names.json) must be imported
into GitHub separately; committing the file does not activate it. It blocks
unknown prefixes; hooks and CI also validate slug syntax. See
[releasing](docs/releasing.md) for the import command.

## Origin and license

Extracted from Black Museum commit
[dbe1bd1](https://github.com/dimbrici/black-museum/commit/dbe1bd1778c5abbe41354d07efcce8222ec46e6b).
The branch, attribution, and body-cleanup guards and their tests retain the source
behavior. Package paths, CLI names, tarball names, matrices, and release settings
are caller inputs. Black Museum's framework-only tests, dependency-ring checks,
and private vocabulary checks are outside Flowtils' scope.

MIT licensed; the original copyright is retained in [LICENSE](LICENSE).

## Import local Git safeguards

Consumers import the hook manifest from a pinned Flowtils commit; no guard scripts
need to be copied into their repository. Install pre-commit 4.6.0 and add this to
`.pre-commit-config.yaml` (replace the revision with a full commit containing the
hook manifest):

~~~yaml
repos:
  - repo: https://github.com/dimbrici/flowtils
    rev: <full-commit-sha>
    hooks:
      - id: branch-name
      - id: commit-message-guard
      - id: conventional-commit
      - id: new-branch
      - id: commit-range
      - id: install-hooks
~~~

Install with `pre-commit run install-hooks --hook-stage manual --all-files`.
The installer replaces existing pre-commit, commit-msg, and pre-push hooks. It
validates every proposed push destination before delegating the original ref
updates to pre-commit. This covers multi-ref pushes, which pre-commit normally
reduces to a single ref. Tags and deleting old invalid branches are permitted.
Run the installer again after changing the pinned revision or clearing its cache.

The branch check also runs at commit-msg, covering empty commits and message-only
amends. Keep project build, format, typecheck, and test commands as caller-owned
local hooks. Consumers with stricter commitlint rules can retain those instead of
the optional conventional-commit hook.

Git has no local branch-creation hook. Use the checked creation hook to validate
before creating a ref:

~~~sh
FLOWTILS_BRANCH_NAME=feat/session-search FLOWTILS_BRANCH_BASE=origin/main \
  pre-commit run new-branch --hook-stage manual --all-files
~~~

The base defaults to origin/main. The same helper accepts `<type>/<slug> [base-ref]`
when invoked directly from a Flowtils checkout. `commit-range` checks messages,
author, committer, and signer identities over origin/main..HEAD; override its
`args` in the consumer configuration to select another range. Run it with
`pre-commit run commit-range --hook-stage manual --all-files`.

Use the existing reusable pr-text workflow for CI. The branch creation ruleset
in `.github/rulesets/branch-names.json` is a shared template applied to each
consumer repository by an administrator; see [releasing](docs/releasing.md).
