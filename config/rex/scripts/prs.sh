#!/usr/bin/env bash
set -euo pipefail

REPO=""
if REPO_JSON=$(gh repo view --json nameWithOwner 2>/dev/null); then
  REPO=$(python3 -c 'import json,sys; print(json.load(sys.stdin).get("nameWithOwner",""))' <<<"$REPO_JSON" || true)
fi

clear
printf '\033[1;34m  Pull Requests\033[0m'
if [[ -n "$REPO" ]]; then
  printf '  \033[90m(%s)\033[0m\n\n' "$REPO"
  gh pr list --repo "$REPO" --state open --limit 20
else
  printf '  \033[90m(All repos)\033[0m\n\n'
  printf '\033[33mReview Requested:\033[0m\n'
  gh search prs --review-requested=@me --state=open --limit 10 || true
  printf '\n\033[32mMy Open PRs:\033[0m\n'
  gh search prs --author=@me --state=open --limit 15 || true
fi

printf '\n\033[90mPress Enter to close or r to refresh...\033[0m'
while read -rsn1 key; do
  if [[ "$key" == "r" ]]; then
    exec "$0"
  else
    break
  fi
done
