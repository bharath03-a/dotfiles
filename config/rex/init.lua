-- tmux (~/.tmux.conf), prefix ctrl+s
rex.bind("ctrl+s>ctrl+s", "pane.send_key", { key = "ctrl+s" })
rex.bind("ctrl+s>r", "client.config.reload")
rex.bind("ctrl+s>\\", "pane.split", { direction = "right" })
rex.bind("ctrl+s>-", "pane.split", { direction = "down" })
rex.bind("ctrl+s>c", "client.tab.new")
rex.bind("ctrl+s>shift+h", "pane.resize", { amount = 5, direction = "left" })
rex.bind("ctrl+s>shift+j", "pane.resize", { amount = 5, direction = "down" })
rex.bind("ctrl+s>shift+k", "pane.resize", { amount = 5, direction = "up" })
rex.bind("ctrl+s>shift+l", "pane.resize", { amount = 5, direction = "right" })
rex.bind("ctrl+s>z", "pane.zoom")
rex.bind("ctrl+s>h", "pane.focus", { direction = "left" })
rex.bind("ctrl+s>j", "pane.focus", { direction = "down" })
rex.bind("ctrl+s>k", "pane.focus", { direction = "up" })
rex.bind("ctrl+s>l", "pane.focus", { direction = "right" })

-- tmux bind -r: repeat mode
rex.mode("repeat", { exclusive = true })
rex.bind("ctrl+s>ctrl+r", "client.mode.enter", { name = "repeat" })
rex.bind("repeat/enter", "client.mode.exit")
rex.bind("repeat/escape", "client.mode.exit")
rex.bind("repeat/shift+h", "pane.resize", { amount = 5, direction = "left" })
rex.bind("repeat/shift+j", "pane.resize", { amount = 5, direction = "down" })
rex.bind("repeat/shift+k", "pane.resize", { amount = 5, direction = "up" })
rex.bind("repeat/shift+l", "pane.resize", { amount = 5, direction = "right" })

-- WezTerm (~/.config/wezterm/wezterm.lua), leader ctrl+a
rex.bind("ctrl+a>shift+\\", "pane.split", { direction = "right" })
rex.bind("ctrl+a>-", "pane.split", { direction = "down" })
rex.bind("ctrl+a>h", "pane.focus", { direction = "left" })
rex.bind("ctrl+a>j", "pane.focus", { direction = "down" })
rex.bind("ctrl+a>k", "pane.focus", { direction = "up" })
rex.bind("ctrl+a>l", "pane.focus", { direction = "right" })
rex.bind("ctrl+a>z", "pane.zoom")
rex.bind("ctrl+a>c", "client.tab.new")
rex.bind("ctrl+a>ctrl+a", "pane.send_key", { key = "ctrl+a" })

-- Workspace dashboards (PRs, Issues, Agent Usage, Git Changes)
local scripts = os.getenv("HOME") .. "/.config/rex/scripts"

rex.action({
  name = "workspace_prs",
  title = "Open Pull Requests",
  run = function()
    rex.exec.start({ "rex", "split", "--split=right", "--ratio=35", "--", scripts .. "/prs.sh" })
  end,
})

rex.action({
  name = "workspace_issues",
  title = "Open Issues",
  run = function()
    rex.exec.start({ "rex", "split", "--split=right", "--ratio=35", "--", scripts .. "/issues.sh" })
  end,
})

rex.action({
  name = "workspace_usage",
  title = "Agent Usage",
  run = function()
    rex.exec.start({ "rex", "split", "--split=right", "--ratio=35", "--", scripts .. "/usage.sh" })
  end,
})

rex.action({
  name = "workspace_changes",
  title = "Git Changes",
  run = function()
    rex.exec.start({ "rex", "split", "--split=right", "--ratio=40", "--", "sh", "-c", "git status -sb; echo; git diff --stat; read -n 1" })
  end,
})

rex.bind("ctrl+s>p", "workspace_prs")
rex.bind("ctrl+s>i", "workspace_issues")
rex.bind("ctrl+s>u", "workspace_usage")
rex.bind("ctrl+s>g", "workspace_changes")

