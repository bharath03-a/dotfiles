#!/usr/bin/env bash
set -euo pipefail

clear
python3 - <<'PY'
import json, os, time
from pathlib import Path

home = Path.home()
cutoff = time.time() - 86400

def count_jsonl(path, ts_key, scale=1.0):
    total = 0
    recent = 0
    if not path.exists():
        return 0, 0
    with path.open("r", errors="ignore") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            total += 1
            try:
                ts = float(json.loads(line).get(ts_key, 0)) * scale
                if ts >= cutoff:
                    recent += 1
            except Exception:
                pass
    return total, recent

c_total, c_24h = count_jsonl(home / ".claude/history.jsonl", "timestamp", 0.001)
x_total, x_24h = count_jsonl(home / ".codex/history.jsonl", "ts", 1.0)

last_date = "n/a"
cache = home / ".claude/stats-cache.json"
if cache.exists():
    try:
        last_date = json.loads(cache.read_text()).get("lastComputedDate", "n/a")
    except Exception:
        pass

print("\033[1;34m  Agent Usage\033[0m\n")
print(f"  \033[33m●\033[0m \033[1mClaude Code\033[0m   24h: \033[32m{c_24h}\033[0m prompts   total: {c_total}   cache: {last_date}")
print(f"  \033[34m●\033[0m \033[1mCodex\033[0m         24h: \033[32m{x_24h}\033[0m prompts   total: {x_total}")
PY

printf '\n\033[90mPress Enter to close or r to refresh...\033[0m'
while read -rsn1 key; do
  if [[ "$key" == "r" ]]; then
    exec "$0"
  else
    break
  fi
done
