# Bharath's dotfiles

Portable setup for:

- WezTerm (`~/.config/wezterm`)
- Neovim (`~/.config/nvim`)
- Herdr (`~/.config/herdr/config.toml`)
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
- Install app dependencies separately as needed: WezTerm, Neovim, Herdr, Starship, git, zsh, JetBrains Mono font.
