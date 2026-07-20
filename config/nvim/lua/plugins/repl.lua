return {
    {
        "Vigemus/iron.nvim",
        cmd = { "IronRepl", "IronRestart", "IronFocus", "IronHide" },
        keys = {
            { "<leader>rs", "<cmd>IronRepl<CR>", desc = "REPL: start/toggle" },
            { "<leader>rr", "<cmd>IronRestart<CR>", desc = "REPL: restart" },
            { "<leader>rf", "<cmd>IronFocus<CR>", desc = "REPL: focus" },
            { "<leader>rh", "<cmd>IronHide<CR>", desc = "REPL: hide" },
            { "<leader>rl", function() require("iron.core").send_line() end, desc = "REPL: send line" },
            { "<leader>rv", function() require("iron.core").visual_send() end, mode = "v", desc = "REPL: send selection" },
        },
        config = function()
            local iron = require("iron.core")
            iron.setup({
                config = {
                    scratch_repl = true,
                    repl_definition = {
                        python = {
                            command = { "ipython", "--no-autoindent" },
                            format = require("iron.fts.common").bracketed_paste_python,
                        },
                    },
                    repl_open_cmd = require("iron.view").split.vertical.botright(80),
                },
                keymaps = {
                    send_motion = "<leader>rc",
                    send_file = "<leader>r%",
                    send_line = "<leader>rl",
                    send_until_cursor = "<leader>ru",
                    send_mark = "<leader>rm",
                    mark_motion = "<leader>rmc",
                    mark_visual = "<leader>rm",
                    remove_mark = "<leader>rd",
                    cr = "<leader>r<cr>",
                    interrupt = "<leader>r<space>",
                    exit = "<leader>rq",
                    clear = "<leader>rx",
                },
            })
        end,
    },
}
