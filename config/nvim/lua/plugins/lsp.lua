return {
	-- Mason: LSP/DAP/linter/formatter installer
	{
		"williamboman/mason.nvim",
		cmd = "Mason",
		opts = { ui = { border = "rounded" } },
	},

	{
		"williamboman/mason-lspconfig.nvim",
		dependencies = { "williamboman/mason.nvim" },
		opts = {
			ensure_installed = {
				"pyright", -- Python
				"ruff", -- Python lint/format (fast)
				"ts_ls", -- TypeScript / Next.js
				"tailwindcss", -- Tailwind (Next.js)
				"eslint",
				"jsonls",
				"yamlls",
				"lua_ls",
				"bashls",
				"dockerls",
				"marksman", -- markdown
				"html",
				"cssls",
			},
			automatic_installation = true,
		},
	},

	-- Core LSP config
	{
		"neovim/nvim-lspconfig",
		event = { "BufReadPre", "BufNewFile" },
		dependencies = {
			"williamboman/mason-lspconfig.nvim",
			"hrsh7th/cmp-nvim-lsp",
			"b0o/schemastore.nvim",
		},
		config = function()
			local capabilities = require("cmp_nvim_lsp").default_capabilities()

			-- Diagnostics UI
			vim.diagnostic.config({
				virtual_text = { prefix = "●" },
				severity_sort = true,
				float = { border = "rounded" },
				signs = {
					text = {
						[vim.diagnostic.severity.ERROR] = " ",
						[vim.diagnostic.severity.WARN] = " ",
						[vim.diagnostic.severity.INFO] = " ",
						[vim.diagnostic.severity.HINT] = "󰌵 ",
					},
				},
			})

			-- Keymaps set on LSP attach
			vim.api.nvim_create_autocmd("LspAttach", {
				group = vim.api.nvim_create_augroup("LspKeymaps", { clear = true }),
				callback = function(event)
					local map = function(keys, func, desc)
						vim.keymap.set("n", keys, func, { buffer = event.buf, desc = desc })
					end
					map("gd", vim.lsp.buf.definition, "Goto definition")
					map("gD", vim.lsp.buf.declaration, "Goto declaration")
					map("gr", vim.lsp.buf.references, "Goto references")
					map("gI", vim.lsp.buf.implementation, "Goto implementation")
					map("K", vim.lsp.buf.hover, "Hover docs")
					map("<leader>rn", vim.lsp.buf.rename, "Rename symbol")
					map("<leader>ca", vim.lsp.buf.code_action, "Code action")
					map("<leader>D", vim.lsp.buf.type_definition, "Type definition")
					map("<leader>ds", vim.lsp.buf.document_symbol, "Document symbols")
				end,
			})

			local servers = {
				pyright = {
					settings = {
						python = {
							analysis = {
								typeCheckingMode = "basic",
								autoSearchPaths = true,
								useLibraryCodeForTypes = true,
							},
						},
					},
				},
				ruff = {},
				ts_ls = {
					settings = {
						typescript = { inlayHints = { includeInlayParameterNameHints = "all" } },
					},
				},
				tailwindcss = {},
				eslint = {},
				jsonls = {
					settings = {
						json = {
							schemas = require("schemastore").json.schemas(),
							validate = { enable = true },
						},
					},
				},
				yamlls = {},
				bashls = {},
				dockerls = {},
				marksman = {},
				html = {},
				cssls = {},
				lua_ls = {
					settings = {
						Lua = {
							workspace = { checkThirdParty = false },
							telemetry = { enable = false },
							diagnostics = { globals = { "vim" } },
						},
					},
				},
			}

			vim.lsp.config("*", { capabilities = capabilities })
			for name, cfg in pairs(servers) do
				vim.lsp.config(name, cfg)
			end
			vim.lsp.enable(vim.tbl_keys(servers))
		end,
	},

	-- Rust: rustaceanvim handles LSP + inline DAP config for rust_analyzer
	{
		"mrcjkb/rustaceanvim",
		version = "^5",
		lazy = false,
		ft = { "rust" },
		config = function()
			vim.g.rustaceanvim = {
				server = {
					default_settings = {
						["rust-analyzer"] = {
							cargo = { allFeatures = true },
							checkOnSave = { command = "clippy" },
							inlayHints = { lifetimeElisionHints = { enable = true } },
						},
					},
				},
			}
		end,
	},

	-- Formatting
	{
		"stevearc/conform.nvim",
		event = { "BufWritePre" },
		cmd = { "ConformInfo" },
		keys = {
			{
				"<leader>cf",
				function()
					require("conform").format({ async = true, lsp_fallback = true })
				end,
				desc = "Format buffer",
			},
		},
		opts = {
			formatters_by_ft = {
				python = { "ruff_format" },
				javascript = { "prettier" },
				typescript = { "prettier" },
				typescriptreact = { "prettier" },
				javascriptreact = { "prettier" },
				json = { "prettier" },
				yaml = { "prettier" },
				html = { "prettier" },
				css = { "prettier" },
				markdown = { "prettier" },
				lua = { "stylua" },
				rust = { "rustfmt" },
				sh = { "shfmt" },
			},
			format_on_save = { timeout_ms = 1500, lsp_fallback = true },
		},
	},
}
