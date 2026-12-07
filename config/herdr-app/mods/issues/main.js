import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex, Scrollbar, ScrollHandle } from "gpui-base";
import { checking, exec, focused, hc, nextCommand, notify, spaces, theme, window } from "herdr";

const REFRESH_MS = 60_000;

function timeAgo(iso) {
  if (!iso) return "";
  const diff = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (diff < 60) return `${diff}s`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  return `${Math.floor(diff / 86400)}d`;
}

export default class IssuesPanel extends View {
  init(_props, cx) {
    this.issues = [];
    this.scope = "auto";
    this.repo = null;
    this.lastCwd = null;
    this.loading = false;
    this.error = null;
    this.polling = false;
    this.scroll = ScrollHandle.new();

    if (checking()) return;

    this.listenCommands(cx);
    this.startPolling(cx);
    this.refresh(cx);
  }

  activeFolder() {
    const f = focused();
    if (f?.cwd) return f.cwd;
    const s = spaces().find((sp) => sp.active);
    return s?.folder ?? null;
  }

  listenCommands(cx) {
    cx.spawn(async (cx) => {
      while (true) {
        const cmd = await nextCommand();
        if (cmd === "refresh") {
          this.refresh(cx);
        }
      }
    });
  }

  startPolling(cx) {
    if (this.polling) return;
    this.polling = true;
    cx.timer.every(REFRESH_MS, (cx) => {
      if (window()?.visible === false) {
        this.polling = false;
        return;
      }
      this.refresh(cx);
    });
  }

  refresh(cx) {
    if (this.loading) return;
    const cwd = this.activeFolder();
    this.lastCwd = cwd;
    this.loading = true;
    cx.notify();

    cx.spawn(async (cx) => {
      try {
        let detectedRepo = null;
        if (cwd) {
          const repoRes = await exec("gh", ["repo", "view", "--json", "nameWithOwner"], { cwd });
          if (repoRes.code === 0 && repoRes.stdout.trim()) {
            try {
              detectedRepo = JSON.parse(repoRes.stdout).nameWithOwner ?? null;
            } catch {}
          }
        }
        this.repo = detectedRepo;

        const useRepo = this.scope === "auto" && Boolean(detectedRepo);
        if (useRepo) {
          const res = await exec("gh", [
            "issue",
            "list",
            "--repo",
            detectedRepo,
            "--state",
            "open",
            "--limit",
            "25",
            "--json",
            "number,title,url,labels,author,updatedAt"
          ]);
          if (res.code !== 0) {
            this.error = (res.stderr || "gh issue list failed").trim();
          } else {
            this.error = null;
            this.issues = JSON.parse(res.stdout || "[]").map((it) => ({
              ...it,
              repoFull: detectedRepo
            }));
          }
        } else {
          const res = await exec("gh", [
            "search",
            "issues",
            "--assignee=@me",
            "--state=open",
            "--limit=20",
            "--json",
            "number,title,url,labels,repository,author,updatedAt"
          ]);
          if (res.code !== 0) {
            this.error = (res.stderr || "gh search issues failed").trim();
          } else {
            this.error = null;
            this.issues = JSON.parse(res.stdout || "[]").map((it) => ({
              ...it,
              repoFull: it.repository?.nameWithOwner ?? it.repository?.name ?? ""
            }));
          }
        }
      } catch (err) {
        this.error = String(err);
      } finally {
        this.loading = false;
        cx.notify();
      }
    });
  }

  openIssue(url) {
    exec("open", [url]);
  }

  handToAgent(issue, cx) {
    const term = focused()?.terminal;
    if (!term) {
      notify({ title: "No focused terminal", body: "Focus a terminal pane to send this issue.", level: "warning" });
      return;
    }
    const text = `Work on issue #${issue.number}: ${issue.title} (${issue.url})`;
    cx.spawn(async () => {
      await hc(["send", term, text]);
      notify({ title: `Sent #${issue.number}`, body: "Pasted issue into focused terminal." });
    });
  }

  render(cx) {
    if (!checking()) {
      if (!this.polling && window()?.visible !== false) {
        this.startPolling(cx);
      }
      const cwd = this.activeFolder();
      if (cwd && cwd !== this.lastCwd && !this.loading) {
        this.refresh(cx);
      }
    }

    const t = theme();

    const scopePill = () => {
      if (!this.repo) return null;
      const scoped = this.scope === "auto";
      return h_flex()
        .id("issues-scope-toggle")
        .items_center()
        .px(7)
        .py(3)
        .rounded(6)
        .bg(scoped ? t.selected : t.surface)
        .border_1()
        .border_color(t.border)
        .cursor_pointer()
        .hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => {
          this.scope = scoped ? "all" : "auto";
          this.refresh(cx);
        })
        .child(
          div()
            .text_size(11)
            .text_color(scoped ? t.foreground : t.muted)
            .child(scoped ? this.repo.split("/")[1] ?? this.repo : "Assigned")
        );
    };

    const header = h_flex()
      .h(34)
      .px(12)
      .items_center()
      .justify_between()
      .flex_none()
      .child(
        h_flex()
          .items_center()
          .gap(7)
          .child(svg("mods/issues/issue.svg").size(14).text_color(t.muted))
          .child(
            div()
              .text_size(12.5)
              .font_semibold()
              .text_color(t.foreground)
              .child("Issues")
          )
          .child(
            div()
              .px(6)
              .py(1)
              .rounded(5)
              .bg(t.surface)
              .text_size(11)
              .text_color(t.muted)
              .child(String(this.issues.length))
          )
      )
      .child(
        h_flex()
          .items_center()
          .gap(6)
          .when(Boolean(this.repo), (el) => el.child(scopePill()))
          .child(
            div()
              .id("issues-refresh")
              .px(6)
              .py(3)
              .rounded(6)
              .text_size(12)
              .text_color(this.loading ? t.accent : t.muted)
              .cursor_pointer()
              .hover((s) => s.bg(t.hover).text_color(t.foreground))
              .on_click((_e, cx) => this.refresh(cx))
              .child(this.loading ? "…" : "↻")
          )
      );

    const issueCard = (issue) => {
      const labels = (issue.labels ?? []).slice(0, 2);
      const meta = [
        issue.author?.login ? `@${issue.author.login}` : null,
        timeAgo(issue.updatedAt) ? `${timeAgo(issue.updatedAt)} ago` : null
      ]
        .filter(Boolean)
        .join(" · ");

      return v_flex()
        .id(`issue-card-${issue.repoFull}-${issue.number}`)
        .w_full()
        .p(10)
        .gap(6)
        .rounded(8)
        .bg(t.surface)
        .border_1()
        .border_color(t.border)
        .cursor_pointer()
        .hover((s) => s.bg(t.hover).border_color(t.accent))
        .on_click(() => this.openIssue(issue.url))
        .child(
          h_flex()
            .items_center()
            .justify_between()
            .gap(6)
            .child(
              h_flex()
                .items_center()
                .gap(6)
                .min_w_0()
                .child(div().w(7).h(7).rounded(99).flex_none().bg(t.ansi2 ?? t.done))
                .child(
                  div()
                    .text_size(11)
                    .font_medium()
                    .text_color(t.muted)
                    .truncate()
                    .child(
                      this.scope === "auto" && this.repo
                        ? `#${issue.number}`
                        : `${issue.repoFull} #${issue.number}`
                    )
                )
            )
            .child(
              h_flex()
                .items_center()
                .gap(4)
                .flex_none()
                .children(
                  labels.map((lb) =>
                    div()
                      .px(5)
                      .py(1)
                      .rounded(4)
                      .bg(t.raised)
                      .text_size(10)
                      .text_color(t.muted)
                      .child(lb.name)
                  )
                )
            )
        )
        .child(
          div()
            .text_size(12.5)
            .text_color(t.foreground)
            .child(issue.title)
        )
        .child(
          h_flex()
            .items_center()
            .justify_between()
            .gap(6)
            .child(
              div()
                .text_size(11)
                .text_color(t.dim)
                .child(meta)
            )
            .child(
              div()
                .id(`issue-hand-${issue.number}`)
                .px(7)
                .py(2)
                .rounded(5)
                .bg(t.raised)
                .border_1()
                .border_color(t.border)
                .text_size(10.5)
                .text_color(t.muted)
                .cursor_pointer()
                .hover((s) => s.bg(t.selected).text_color(t.foreground).border_color(t.accent))
                .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
                .on_click((e, cx) => {
                  cx.stop_propagation();
                  this.handToAgent(issue, cx);
                })
                .child("Hand to agent")
            )
        );
    };

    const body = this.error
      ? div()
          .p(12)
          .text_size(12)
          .text_color(t.ansi1 ?? t.blocked)
          .child(`Failed to load issues: ${this.error}`)
      : this.issues.length === 0
        ? div()
            .p(12)
            .text_size(12)
            .text_color(t.dim)
            .child(
              this.loading
                ? "Loading issues…"
                : this.scope === "auto" && this.repo
                  ? `No open issues in ${this.repo}.`
                  : "No assigned open issues."
            )
        : v_flex().w_full().gap(6).px(10).pb(12).children(this.issues.map(issueCard));

    return v_flex()
      .id("issues-panel-root")
      .size_full()
      .bg(t.background)
      .child(header)
      .child(
        div()
          .relative()
          .flex_1()
          .min_h_0()
          .child(
            v_flex()
              .id("issues-scroll")
              .size_full()
              .overflow_y_scroll()
              .track_scroll(this.scroll)
              .child(body)
          )
          .child(
            Scrollbar.vertical("issues-scroll")
              .viewport_from_layout()
              .absolute()
              .top(0)
              .bottom(0)
              .right(2)
              .w(8)
          )
      );
  }
}
