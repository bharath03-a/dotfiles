-- ~/.config/nvim/lua/config/options.lua
local opt = vim.opt
local g = vim.g

g.mapleader = " "
g.maplocalleader = " "
g.python3_host_prog = "/Users/bharathvelamala/.pyenv/versions/3.12.9/bin/python"
vim.env.PATH = vim.fn.expand("~/.local/bin") .. ":" .. vim.env.PATH

opt.number = true
opt.relativenumber = true
opt.cursorline = true
opt.signcolumn = "yes"
opt.termguicolors = true
opt.scrolloff = 8
opt.sidescrolloff = 8
opt.wrap = false

opt.tabstop = 4
opt.shiftwidth = 4
opt.softtabstop = 4
opt.expandtab = true
opt.smartindent = true
opt.autoindent = true

opt.ignorecase = true
opt.smartcase = true
opt.incsearch = true
opt.hlsearch = true

opt.splitright = true
opt.splitbelow = true

opt.undofile = true
opt.undolevels = 10000
opt.swapfile = false
opt.backup = false
opt.updatetime = 250
opt.timeoutlen = 1000

opt.clipboard = "unnamedplus"
opt.mouse = "a"
opt.completeopt = { "menu", "menuone", "noselect" }
opt.pumheight = 12
opt.list = true
opt.listchars = { tab = "» ", trail = "·", nbsp = "␣" }
opt.fillchars = { eob = " " }

opt.confirm = true
opt.inccommand = "split"
opt.laststatus = 3 -- global statusline

-- Per-language indent overrides (set via autocmd too, this is just the default)
g.python_indent = { open_paren = "shiftwidth()" }
