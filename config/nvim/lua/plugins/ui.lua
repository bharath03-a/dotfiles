return {
	{
		"catppuccin/nvim",
		name = "catppuccin",
		priority = 1000,
		opts = {
			flavour = "mocha",
			transparent_background = true, -- let WezTerm's opacity/blur show through
			term_colors = true,
			styles = {
				comments = { "italic" },
				keywords = { "italic" },
			},
			integrations = {
				cmp = true,
				gitsigns = true,
				telescope = true,
				neotree = true,
				dap = true,
				dap_ui = true,
				which_key = true,
				treesitter = true,
				native_lsp = { enabled = true },
			},
		},
		config = function(_, opts)
			require("catppuccin").setup(opts)
			vim.cmd.colorscheme("catppuccin")

			-- Clear a few extra groups so the terminal's transparency/blur
			-- actually shows through floating windows, the tree, etc.
			local clear_bg = {
				"Normal",
				"NormalNC",
				"NormalFloat",
				"FloatBorder",
				"SignColumn",
				"NeoTreeNormal",
				"NeoTreeNormalNC",
				"NeoTreeEndOfBuffer",
				"TelescopeNormal",
				"TelescopeBorder",
				"WhichKeyFloat",
				"EndOfBuffer",
			}
			for _, group in ipairs(clear_bg) do
				vim.api.nvim_set_hl(0, group, { bg = "none" })
			end
		end,
	},

	{
		"nvim-lualine/lualine.nvim",
		event = "VeryLazy",
		opts = function()
			local lualine_theme = require("lualine.themes.catppuccin-mocha")
			for _, mode in pairs(lualine_theme) do
				if mode.c then
					mode.c.bg = "none"
				end
				if mode.a then
					mode.a.bg = "none"
				end
			end
			return {
				options = {
					theme = lualine_theme,
					globalstatus = true,
					section_separators = "",
					component_separators = "",
				},
				sections = {
					lualine_c = { { "filename", path = 1 } },
					lualine_x = { "diagnostics", "encoding", "filetype" },
				},
			}
		end,
	},

	{
		"akinsho/bufferline.nvim",
		event = "VeryLazy",
		version = "*",
		opts = {
			options = {
				mode = "buffers",
				diagnostics = "nvim_lsp",
				separator_style = "thin",
				always_show_bufferline = true,
				offsets = {
					{ filetype = "neo-tree", text = "Explorer", highlight = "Directory", text_align = "left" },
				},
			},
		},
		keys = {
			{ "<S-l>", "<cmd>BufferLineCycleNext<CR>" },
			{ "<S-h>", "<cmd>BufferLineCyclePrev<CR>" },
		},
	},

	{
		"lukas-reineke/indent-blankline.nvim",
		main = "ibl",
		event = "BufReadPost",
		opts = {
			indent = { char = "│" },
			scope = { enabled = true, show_start = false, show_end = false },
		},
	},

	{
		"folke/which-key.nvim",
		event = "VeryLazy",
		opts = {
			preset = "modern",
		},
	},

	{ "stevearc/dressing.nvim", event = "VeryLazy", opts = {} },

	{
		"j-hui/fidget.nvim",
		event = "LspAttach",
		opts = { notification = { window = { winblend = 0 } } },
	},
}
