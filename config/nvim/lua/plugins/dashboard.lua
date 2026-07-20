return {
	{
		"goolord/alpha-nvim",
		event = "VimEnter",
		dependencies = { "nvim-tree/nvim-web-devicons" },
		config = function()
			local alpha = require("alpha")
			local dashboard = require("alpha.themes.dashboard")

			dashboard.section.header.val = {
				"                                                     ",
				"  ███╗   ██╗██╗   ██╗██╗███╗   ███╗                  ",
				"  ████╗  ██║██║   ██║██║████╗ ████║                  ",
				"  ██╔██╗ ██║██║   ██║██║██╔████╔██║                  ",
				"  ██║╚██╗██║╚██╗ ██╔╝██║██║╚██╔╝██║                  ",
				"  ██║ ╚████║ ╚████╔╝ ██║██║ ╚═╝ ██║                  ",
				"  ╚═╝  ╚═══╝  ╚═══╝  ╚═╝╚═╝     ╚═╝                  ",
				"                                                     ",
			}

			dashboard.section.buttons.val = {
				dashboard.button("f", "  Find file", ":Telescope find_files<CR>"),
				dashboard.button("r", "  Recent files", ":Telescope oldfiles<CR>"),
				dashboard.button("g", "  Live grep", ":Telescope live_grep<CR>"),
				dashboard.button("e", "  File explorer", ":Neotree toggle<CR>"),
				dashboard.button("s", "  Restore session", ":lua require('persistence').load()<CR>"),
				dashboard.button("q", "  Quit", ":qa<CR>"),
			}

			dashboard.section.footer.val = function()
				local stats = require("lazy").stats()
				return "⚡ " .. stats.count .. " plugins loaded in " .. math.floor(stats.startuptime) .. "ms"
			end

			for _, section in pairs({ dashboard.section.header, dashboard.section.buttons, dashboard.section.footer }) do
				section.opts = section.opts or {}
				section.opts.hl = section.opts.hl or "Type"
			end

			alpha.setup(dashboard.opts)
		end,
	},

	-- Lightweight session persistence per-project (used by the dashboard button above)
	{
		"folke/persistence.nvim",
		event = "BufReadPre",
		opts = {},
		keys = {
			{ "<leader>qs", function() require("persistence").load() end, desc = "Restore session" },
			{ "<leader>ql", function() require("persistence").load({ last = true }) end, desc = "Restore last session" },
			{ "<leader>qd", function() require("persistence").stop() end, desc = "Don't save session on exit" },
		},
	},
}
