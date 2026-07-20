# Bharath's dotfiles

Portable setup for:

- WezTerm (`~/.config/wezterm`)
- Neovim (`~/.config/nvim`)
- Herdr (`~/.config/herdr/config.toml`)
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
- Open Neovim and run `:Lazy sync` if plugins are not installed automatically.
- Install app dependencies separately as needed: WezTerm, Neovim, Herdr, git, zsh, JetBrains Mono font.
