#!/usr/bin/env bash
# Keep collected data on its own branch, so that main stays free of automatic commits.
#   data_branch.sh restore   replace the collected data folders with the copies on the branch
#   data_branch.sh save      publish these folders as the branch's only commit
# Used by GitHub Actions. You do not need it on your own computer.
set -euo pipefail
cd "$(dirname "$0")/.."
ref=refs/heads/fire-data
folders=(data/fires data/air data/weather data/places data/geostationary)

# Status 2 means that the branch does not exist. Any other failure must stop the run:
# continuing would replace the collected history with the older copy on main.
status=0
line=$(git ls-remote --exit-code origin "$ref") || status=$?
if [ "$status" -ne 0 ] && [ "$status" -ne 2 ]; then exit "$status"; fi
remote=${line%%[[:space:]]*}

case "${1:-}" in
  restore)
    if [ -z "$remote" ]; then echo "No fire-data branch yet, starting from the data on main"; exit; fi
    git fetch --quiet --depth=1 origin "$ref"
    for folder in "${folders[@]}"; do
      if [ -z "$(git ls-tree FETCH_HEAD "$folder")" ]; then continue; fi # not collected online yet
      rm -rf "$folder"
      git archive FETCH_HEAD "$folder" | tar x
    done
    ;;
  save)
    export GIT_INDEX_FILE
    GIT_INDEX_FILE=$(mktemp -u)
    trap 'rm -f "$GIT_INDEX_FILE"' EXIT
    for folder in "${folders[@]}"; do if [ -d "$folder" ]; then git add -f "$folder"; fi; done
    export GIT_AUTHOR_NAME="github-actions[bot]" GIT_COMMITTER_NAME="github-actions[bot]"
    export GIT_AUTHOR_EMAIL="41898282+github-actions[bot]@users.noreply.github.com"
    export GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"
    commit=$(git commit-tree "$(git write-tree)" -m "Collected data")
    git push --quiet --force-with-lease="$ref:$remote" origin "$commit:$ref"
    ;;
  *) echo "usage: data_branch.sh restore|save" >&2; exit 2 ;;
esac
