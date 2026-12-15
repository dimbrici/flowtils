#!/bin/sh
# Keep one folder per pull request on a Pages branch: pr-<number>/.
#
#   pr-explorer.sh publish <pages-dir> <source-dir> <pr-number>
#       replace pr-<number>/ with the files in <source-dir> and commit when that changes
#       anything; does nothing when <source-dir>/index.html does not exist
#   pr-explorer.sh remove <pages-dir> <pr-number>
#       delete pr-<number>/ and commit when it existed
#
# <pages-dir> is a checkout of the Pages branch. The script only commits; the caller
# pushes. Running either mode twice leaves the same result as running it once.
#
# Exit 0 on success, 1 when a Git command fails, 2 on usage error.
set -eu

usage() {
    echo "usage: $0 publish <pages-dir> <source-dir> <pr-number> | remove <pages-dir> <pr-number>" >&2
    exit 2
}

# The number becomes part of a path, so only digits are accepted.
check_number() {
    case $1 in
        "" | *[!0-9]*) echo "not a pull request number: $1" >&2; exit 2 ;;
    esac
}

commit() {
    git -C "$1" -c user.name="github-actions[bot]" \
        -c user.email="41898282+github-actions[bot]@users.noreply.github.com" commit -q -m "$2"
}

mode=${1:-}
case $mode in
    publish)
        [ $# -eq 4 ] || usage
        pages=$2
        source=$3
        pr=$4
        check_number "$pr"
        if [ ! -f "$source/index.html" ]; then
            echo "No index.html in $source; nothing to publish."
            exit 0
        fi
        rm -rf "${pages:?}/pr-$pr"
        mkdir -p "$pages/pr-$pr"
        cp -R "$source/." "$pages/pr-$pr/"
        git -C "$pages" add -A "pr-$pr"
        if git -C "$pages" diff --cached --quiet; then
            echo "The page for pull request $pr is already up to date."
            exit 0
        fi
        commit "$pages" "chore: publish the explorer for pull request $pr"
        echo "Published pr-$pr/."
        ;;
    remove)
        [ $# -eq 3 ] || usage
        pages=$2
        pr=$3
        check_number "$pr"
        git -C "$pages" rm -r -q --ignore-unmatch -- "pr-$pr"
        if git -C "$pages" diff --cached --quiet; then
            echo "No page for pull request $pr."
            exit 0
        fi
        commit "$pages" "chore: remove the explorer for pull request $pr"
        echo "Removed pr-$pr/."
        ;;
    *) usage ;;
esac
