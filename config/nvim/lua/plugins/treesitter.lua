return {
	{
		"nvim-treesitter/nvim-treesitter",
		branch = "master", -- main is a full incompatible rewrite; master keeps the .configs API below working
		build = ":TSUpdate",
		event = { "BufReadPost", "BufNewFile" },
		dependencies = {
			{ "nvim-treesitter/nvim-treesitter-textobjects", branch = "master" },
			"windwp/nvim-ts-autotag",
		},
		opts = {
			ensure_installed = {
				"python",
				"typescript",
				"tsx",
				"javascript",
				"rust",
				"lua",
				"json",
				"jsonc",
				"yaml",
				"toml",
				"bash",
				"markdown",
				"markdown_inline",
				"html",
				"css",
				"sql",
				"dockerfile",
				"gitignore",
				"regex",
				"vim",
				"vimdoc",
			},
			auto_install = true,
			highlight = { enable = true },
			indent = { enable = true },
			incremental_selection = {
				enable = true,
				keymaps = {
					init_selection = "<C-space>",
					node_incremental = "<C-space>",
					scope_incremental = false,
					node_decremental = "<bs>",
				},
			},
			textobjects = {
				select = {
					enable = true,
					lookahead = true,
					keymaps = {
						["af"] = "@function.outer",
						["if"] = "@function.inner",
						["ac"] = "@class.outer",
						["ic"] = "@class.inner",
						["aa"] = "@parameter.outer",
						["ia"] = "@parameter.inner",
					},
				},
			},
		},
		config = function(_, opts)
			require("nvim-treesitter.configs").setup(opts)
		end,
	},

	{
		"windwp/nvim-ts-autotag",
		event = { "BufReadPost", "BufNewFile" },
		opts = {},
	},
}
