# Bharath's dotfiles

Portable setup for:

- WezTerm (`~/.config/wezterm`)
- Neovim (`~/.config/nvim`)
- Herdr TUI (`~/.config/herdr/config.toml`)
- Herdr App (`~/.config/herdr-app`: `my-herdr` layout, custom mods, themes, keybinds, settings)
- Rex (`~/.config/rex/init.lua` + workspace dashboard scripts)
- Starship terminal prompt (`~/.config/starship.toml`)
- zsh (`~/.zshrc`)

## Install on a new machine

```bash
git clone https://github.com/bharath03-a/dotfiles.git ~/dotfiles
cd ~/dotfiles
./install.sh
```

The installer creates symlinks and backs up existing files to `~/.dotfiles-backup/<timestamp>/`.

## Notes

- WezTerm transparency is set in `config/wezterm/wezterm.lua` with `window_background_opacity = 0.88`.
- The terminal "header"/prompt is powered by [Starship](https://starship.rs/) via `config/starship.toml` and `eval "$(starship init zsh)"` in `home/zshrc`.
  - Example prompt: `ptcg-agent on main via 🐍 v3.12.9 on ☁ data-engineering-ai-472818`
  - It shows the current folder/repo, git branch, language runtime versions, Google Cloud project, command duration, and git status on the right.
- Open Neovim and run `:Lazy sync` if plugins are not installed automatically.
- Install app dependencies separately as needed: WezTerm, Neovim, Herdr (`herdr-app` + `hc`), Rex, GitHub CLI (`gh`), Node.js (`node`), Starship, git, zsh, Monaco / JetBrains Mono font.

## Herdr App setup (`my-herdr`)

After running `./install.sh` and launching Herdr:

1. Authenticate GitHub CLI (`gh auth login`) so the **PRs**, **Issues**, and **Inbox** panels can load repos and review requests.
2. Select the **`my-herdr`** layout in **Settings → Look** (or run `herdr-app do layout.switch '{"name":"my-herdr"}'`).
3. Included features:
   - **Themes** (`config/herdr-app/themes/`): `mono-dark` (active), `polar-aurora`, `alpine-milk`, `tokyo-night` — switchable in **Settings → Look → Theme**.
   - **Left sidebar**: Space Folders (`space-folders`) with folder grouping, drag-and-drop, and an **Agents** tree that tracks both `hc run` subagents and active Claude Code background subagents.
   - **Top-right panels**: **Files**, **Changes**, **PRs** (workspace-repo scoped), **Issues** (workspace-repo scoped + *Hand to agent*), **Inbox** (blocked/done agents + inline reply + GitHub review requests), and **Usage** (Claude, Codex, Antigravity, Cursor).
   - **Pane header**: Shows inline subagent pills (`terminal.peek` on click).
   - **Bottom status bar**: `workspace-status` (machine, branch, agent count, `⇧⌘P commands`).
   - *(Note: Herdr does not hot-reload symlinked mod folders on live edits; restart Herdr after pulling updates if a mod changed.)*

## Rex setup

1. After `./install.sh`, press `ctrl+s>r` in Rex to reload `config/rex/init.lua`.
2. Keybinds under `ctrl+s`:
   - `ctrl+s>p` — Open **Pull Requests** right split
   - `ctrl+s>i` — Open **Issues** right split
   - `ctrl+s>u` — Open **Agent Usage** right split
   - `ctrl+s>g` — Open **Git Changes** right split
