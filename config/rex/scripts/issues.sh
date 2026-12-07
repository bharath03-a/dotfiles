#!/usr/bin/env bash
set -euo pipefail

REPO=""
if REPO_JSON=$(gh repo view --json nameWithOwner 2>/dev/null); then
  REPO=$(python3 -c 'import json,sys; print(json.load(sys.stdin).get("nameWithOwner",""))' <<<"$REPO_JSON" || true)
fi

clear
printf '\033[1;34m  Issues\033[0m'
if [[ -n "$REPO" ]]; then
  printf '  \033[90m(%s)\033[0m\n\n' "$REPO"
  gh issue list --repo "$REPO" --state open --limit 25
else
  printf '  \033[90m(Assigned to me)\033[0m\n\n'
  gh search issues --assignee=@me --state=open --limit 20 || true
fi

printf '\n\033[90mPress Enter to close or r to refresh...\033[0m'
while read -rsn1 key; do
  if [[ "$key" == "r" ]]; then
    exec "$0"
  else
    break
  fi
done
