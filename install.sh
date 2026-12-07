#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
backup_dir="$HOME/.dotfiles-backup/$(date +%Y%m%d-%H%M%S)"

link_path() {
  local src="$1"
  local dest="$2"
  mkdir -p "$(dirname "$dest")"
  if [ -e "$dest" ] || [ -L "$dest" ]; then
    if [ "$(readlink "$dest" 2>/dev/null || true)" = "$src" ]; then
      echo "already linked: $dest"
      return
    fi
    mkdir -p "$backup_dir$(dirname "$dest")"
    mv "$dest" "$backup_dir$dest"
    echo "backed up: $dest -> $backup_dir$dest"
  fi
  ln -s "$src" "$dest"
  echo "linked: $dest -> $src"
}

link_path "$ROOT/config/nvim" "$HOME/.config/nvim"
link_path "$ROOT/config/wezterm" "$HOME/.config/wezterm"
link_path "$ROOT/config/herdr/config.toml" "$HOME/.config/herdr/config.toml"
link_path "$ROOT/config/herdr-app/settings.json" "$HOME/.config/herdr-app/settings.json"
link_path "$ROOT/config/herdr-app/keys.json" "$HOME/.config/herdr-app/keys.json"
link_path "$ROOT/config/herdr-app/themes/mono-dark.json" "$HOME/.config/herdr-app/themes/mono-dark.json"
link_path "$ROOT/config/herdr-app/themes/tokyo-night.json" "$HOME/.config/herdr-app/themes/tokyo-night.json"
link_path "$ROOT/config/herdr-app/themes/polar-aurora.json" "$HOME/.config/herdr-app/themes/polar-aurora.json"
link_path "$ROOT/config/herdr-app/themes/alpine-milk.json" "$HOME/.config/herdr-app/themes/alpine-milk.json"
link_path "$ROOT/config/herdr-app/layouts/my-herdr.json" "$HOME/.config/herdr-app/layouts/my-herdr.json"
for mod in prs issues inbox my-sheet-tabs my-sheet-pane space-folders agent-usage; do
  link_path "$ROOT/config/herdr-app/mods/$mod" "$HOME/.config/herdr-app/mods/$mod"
done
link_path "$ROOT/config/rex/init.lua" "$HOME/.config/rex/init.lua"
link_path "$ROOT/config/rex/scripts" "$HOME/.config/rex/scripts"
link_path "$ROOT/config/starship.toml" "$HOME/.config/starship.toml"
link_path "$ROOT/home/zshrc" "$HOME/.zshrc"

echo
echo "Done. Restart WezTerm/Herdr or open a new shell, and open Neovim. Run :Lazy sync if plugins need installing."
