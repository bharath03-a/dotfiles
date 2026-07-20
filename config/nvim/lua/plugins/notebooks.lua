local function molten_has_kernel()
    local ok, kernels = pcall(vim.fn.MoltenRunningKernels, true)
    return ok and not vim.tbl_isempty(kernels or {})
end

local function molten_ready()
    if not molten_has_kernel() then
        vim.notify("Molten kernel not started. Press <Space> m v first.", vim.log.levels.WARN)
        return false
    end
    return true
end

return {
    {
        "GCBallesteros/jupytext.nvim",
        lazy = false,
        config = function()
            -- Some notebooks omit metadata.kernelspec, which currently makes
            -- jupytext.nvim crash. Default those notebooks to Python/Markdown.
            local utils = require("jupytext.utils")
            utils.get_ipynb_metadata = function(filename)
                filename = vim.fn.resolve(vim.fn.expand(filename))
                if vim.fn.filereadable(filename) == 0 then
                    vim.fn.mkdir(vim.fn.fnamemodify(filename, ":h"), "p")
                    vim.fn.writefile({
                        vim.json.encode({
                            cells = {},
                            metadata = {
                                kernelspec = {
                                    display_name = "Python 3",
                                    language = "python",
                                    name = "python3",
                                },
                                language_info = { name = "python" },
                            },
                            nbformat = 4,
                            nbformat_minor = 5,
                        }),
                    }, filename)
                end

                local ok, decoded = pcall(vim.json.decode, table.concat(vim.fn.readfile(filename), "\n"))
                local metadata = (ok and decoded and decoded.metadata) or {}
                local kernelspec = metadata.kernelspec or {}
                local language_info = metadata.language_info or {}
                local language = kernelspec.language or language_info.name or "python"
                if language == "python3" then
                    language = "python"
                end
                local extensions = { python = "py", julia = "jl", r = "r", R = "r", bash = "sh" }
                return { language = language, extension = extensions[language] or "md" }
            end

            require("jupytext").setup({
                -- Comfortable coding mode: open .ipynb as a Python file with # %% cells.
                -- Markdown cells appear as # %% [markdown]. Saves back to .ipynb.
                style = "percent",
                output_extension = "py",
                force_ft = "python",
            })
        end,
    },

    {
        "3rd/image.nvim",
        build = false,
        event = "VeryLazy",
        opts = {
            backend = "kitty", -- WezTerm supports the Kitty graphics protocol
            processor = "magick_cli",
            integrations = {
                markdown = {
                    enabled = true,
                    clear_in_insert_mode = false,
                    download_remote_images = true,
                    only_render_image_at_cursor = false,
                    floating_windows = false,
                    filetypes = { "markdown", "quarto", "vimwiki" },
                },
            },
            max_width_window_percentage = 90,
            max_height_window_percentage = 50,
            window_overlap_clear_enabled = true,
            hijack_file_patterns = { "*.png", "*.jpg", "*.jpeg", "*.gif", "*.webp", "*.avif" },
        },
    },

    {
        "benlubas/molten-nvim",
        version = "^1.0.0",
        lazy = false, -- remote-plugin commands like :MoltenInit must exist at startup
        build = ":UpdateRemotePlugins",
        dependencies = { "3rd/image.nvim" },
        init = function()
            -- Cleaner notebook UI: keep outputs in a floating window instead of
            -- permanent virtual text between lines, which can feel cluttered/overlap.
            vim.g.molten_auto_init_behavior = "raise"
            vim.g.molten_auto_open_output = false
            vim.g.molten_output_virt_lines = false
            vim.g.molten_output_win_max_height = 15
            vim.g.molten_output_win_max_width = 100
            vim.g.molten_output_win_border = "rounded"
            vim.g.molten_output_win_cover_gutter = false
            vim.g.molten_enter_output_behavior = "open_and_enter"
            vim.g.molten_output_show_more = true
            vim.g.molten_wrap_output = true
            vim.g.molten_virt_text_output = true
            vim.g.molten_virt_text_max_lines = 25
            vim.g.molten_virt_lines_off_by_1 = false
            vim.g.molten_image_provider = "image.nvim"
            vim.g.molten_image_location = "both"
        end,
        keys = {
            {
                "<leader>mi",
                function()
                    if molten_has_kernel() then
                        vim.notify("Molten kernel already started for this buffer", vim.log.levels.INFO)
                    else
                        vim.cmd("MoltenInit")
                    end
                end,
                desc = "Molten: initialize kernel",
            },
            {
                "<leader>mv",
                function()
                    if molten_has_kernel() then
                        vim.notify("Project .venv kernel already started for this buffer", vim.log.levels.INFO)
                    else
                        vim.cmd("MoltenInit gptfromscratch")
                    end
                end,
                desc = "Molten: initialize project .venv kernel",
            },
            {
                "<leader>ml",
                function()
                    if molten_ready() then vim.cmd("MoltenEvaluateLine") end
                end,
                desc = "Molten: run line",
            },
            {
                "<leader>me",
                function()
                    if molten_ready() then vim.cmd("MoltenEvaluateOperator") end
                end,
                desc = "Molten: run motion/operator",
            },
            {
                "<leader>mc",
                function()
                    if not molten_ready() then return end
                    local cursor = vim.api.nvim_win_get_cursor(0)[1]
                    local last = vim.api.nvim_buf_line_count(0)
                    local start_marker = 0
                    for line = cursor, 1, -1 do
                        if vim.api.nvim_buf_get_lines(0, line - 1, line, false)[1]:match("^# %%%%") then
                            start_marker = line
                            break
                        end
                    end

                    local marker = start_marker > 0 and vim.api.nvim_buf_get_lines(0, start_marker - 1, start_marker, false)[1] or ""
                    if marker:match("%[markdown%]") then
                        vim.notify("This is a markdown cell, not Python code", vim.log.levels.WARN)
                        return
                    end

                    local finish = last
                    for line = cursor + 1, last do
                        if vim.api.nvim_buf_get_lines(0, line - 1, line, false)[1]:match("^# %%%%") then
                            finish = line - 1
                            break
                        end
                    end

                    local start = start_marker > 0 and start_marker + 1 or 1
                    if start <= finish then
                        vim.fn.MoltenEvaluateRange(start, finish)
                    end
                end,
                desc = "Molten: run current # %% cell",
            },
            { "<leader>mn", "o# %%<CR>", desc = "Notebook: new Python cell" },
            { "<leader>mm", "o# %% [markdown]<CR>", desc = "Notebook: new Markdown cell" },
            {
                "<leader>ma",
                function()
                    if not molten_ready() then return end
                    local last = vim.api.nvim_buf_line_count(0)
                    local starts = {}
                    for line = 1, last do
                        local text = vim.api.nvim_buf_get_lines(0, line - 1, line, false)[1]
                        if text:match("^# %%%%")== nil then
                            -- not a cell marker
                        elseif not text:match("%[markdown%]") then
                            table.insert(starts, line)
                        end
                    end

                    if #starts == 0 then
                        vim.notify("No Python # %% cells found", vim.log.levels.WARN)
                        return
                    end

                    vim.notify("Running " .. #starts .. " Python cells...", vim.log.levels.INFO)

                    for i, start_marker in ipairs(starts) do
                        local finish = last
                        for line = start_marker + 1, last do
                            if vim.api.nvim_buf_get_lines(0, line - 1, line, false)[1]:match("^# %%%%")== nil then
                                -- keep looking
                            else
                                finish = line - 1
                                break
                            end
                        end
                        local start = start_marker + 1
                        if start <= finish then
                            vim.notify("Running cell " .. i .. "/" .. #starts, vim.log.levels.INFO)
                            vim.fn.MoltenEvaluateRange(start, finish)
                        end
                    end

                    vim.notify("Queued all " .. #starts .. " cells. Use <Space> m k for kernel info or <Space> m s to show output.", vim.log.levels.INFO)
                end,
                desc = "Molten: run all Python # %% cells",
            },
            { "<leader>mr", function() if molten_ready() then vim.cmd("MoltenReevaluateCell") end end, desc = "Molten: rerun last evaluated cell" },
            { "<leader>mk", "<cmd>MoltenInfo<CR>", desc = "Molten: kernel info" },
            { "<leader>mq", "<cmd>MoltenDeinit<CR>", desc = "Molten: stop kernel for buffer" },
            { "<leader>mo", "<cmd>MoltenEnterOutput<CR>", desc = "Molten: enter output" },
            { "<leader>ms", "<cmd>MoltenShowOutput<CR>", desc = "Molten: show output" },
            { "<leader>mh", "<cmd>MoltenHideOutput<CR>", desc = "Molten: hide output" },
            { "<F8>", "<cmd>MoltenEnterOutput<CR>", desc = "Molten: enter output" },
            { "<F7>", "<cmd>MoltenShowOutput<CR>", desc = "Molten: show output" },
            { "<F6>", "<cmd>MoltenHideOutput<CR>", desc = "Molten: hide output" },
            { "<leader>md", "<cmd>MoltenDelete<CR>", desc = "Molten: delete cell output" },
            { "<leader>mb", "<cmd>MoltenOpenInBrowser<CR>", desc = "Molten: open HTML output in browser" },
            {
                "<leader>me",
                function()
                    if molten_ready() then vim.cmd("'<,'>MoltenEvaluateVisual") end
                end,
                mode = "v",
                desc = "Molten: run selection",
            },
        },
    },
}
