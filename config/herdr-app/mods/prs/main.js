import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex, Scrollbar, ScrollHandle } from "gpui-base";
import { checking, exec, focused, nextCommand, spaces, theme, window } from "herdr";

const REFRESH_MS = 60_000;

function timeAgo(iso) {
  if (!iso) return "";
  const diff = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (diff < 60) return `${diff}s`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  return `${Math.floor(diff / 86400)}d`;
}

function summarizeChecks(rollup) {
  if (!Array.isArray(rollup) || rollup.length === 0) return null;
  let fail = 0;
  let pending = 0;
  let pass = 0;
  for (const c of rollup) {
    const conclusion = (c.conclusion ?? "").toUpperCase();
    const status = (c.status ?? "").toUpperCase();
    if (["FAILURE", "TIMED_OUT", "CANCELLED", "ACTION_REQUIRED"].includes(conclusion)) {
      fail++;
    } else if (status && status !== "COMPLETED") {
      pending++;
    } else if (["SUCCESS", "NEUTRAL", "SKIPPED"].includes(conclusion) || status === "COMPLETED") {
      pass++;
    }
  }
  if (fail > 0) return { state: "fail", label: `${fail} failed` };
  if (pending > 0) return { state: "pending", label: "Pending" };
  if (pass > 0) return { state: "pass", label: "Checks ok" };
  return null;
}

export default class PrsPanel extends View {
  init(_props, cx) {
    this.prs = [];
    this.filter = "all";
    this.scope = "auto"; // "auto" | "all"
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
            "pr",
            "list",
            "--repo",
            detectedRepo,
            "--state",
            "open",
            "--limit",
            "25",
            "--json",
            "number,title,url,headRefName,isDraft,reviewDecision,statusCheckRollup,author,updatedAt"
          ]);

          if (res.code !== 0) {
            this.error = (res.stderr || "gh pr list failed").trim();
          } else {
            const list = JSON.parse(res.stdout || "[]");
            this.error = null;
            this.prs = list.map((pr) => ({
              ...pr,
              repoFull: detectedRepo,
              kind: pr.isDraft
                ? "draft"
                : pr.reviewDecision === "REVIEW_REQUIRED"
                  ? "review"
                  : "mine",
              checks: summarizeChecks(pr.statusCheckRollup)
            }));
          }
        } else {
          const [reviewRes, mineRes] = await Promise.all([
            exec("gh", [
              "search",
              "prs",
              "--review-requested=@me",
              "--state=open",
              "--limit=15",
              "--json",
              "number,title,url,isDraft,repository,author,updatedAt"
            ]),
            exec("gh", [
              "search",
              "prs",
              "--author=@me",
              "--state=open",
              "--limit=25",
              "--json",
              "number,title,url,isDraft,repository,author,updatedAt"
            ])
          ]);

          const seen = new Set();
          const combined = [];

          if (reviewRes.code === 0 && reviewRes.stdout.trim()) {
            for (const pr of JSON.parse(reviewRes.stdout)) {
              if (!seen.has(pr.url)) {
                seen.add(pr.url);
                combined.push({
                  ...pr,
                  repoFull: pr.repository?.nameWithOwner ?? pr.repository?.name ?? "",
                  kind: "review",
                  checks: null
                });
              }
            }
          }

          if (mineRes.code === 0 && mineRes.stdout.trim()) {
            for (const pr of JSON.parse(mineRes.stdout)) {
              if (!seen.has(pr.url)) {
                seen.add(pr.url);
                combined.push({
                  ...pr,
                  repoFull: pr.repository?.nameWithOwner ?? pr.repository?.name ?? "",
                  kind: pr.isDraft ? "draft" : "mine",
                  checks: null
                });
              }
            }
          }

          if (mineRes.code !== 0 && reviewRes.code !== 0) {
            this.error = (mineRes.stderr || reviewRes.stderr || "gh search failed").trim();
          } else {
            this.error = null;
            this.prs = combined;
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

  openPr(url) {
    exec("open", [url]);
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

    const filtered = this.prs.filter((pr) => {
      if (this.filter === "review") return pr.kind === "review";
      if (this.filter === "mine") return pr.kind !== "review";
      return true;
    });

    const reviewCount = this.prs.filter((p) => p.kind === "review").length;
    const mineCount = this.prs.filter((p) => p.kind !== "review").length;

    const filterTab = (id, label, count) => {
      const active = this.filter === id;
      return h_flex()
        .id(`prs-filter-${id}`)
        .items_center()
        .gap(5)
        .px(8)
        .py(3)
        .rounded(6)
        .cursor_pointer()
        .when(active, (el) => el.bg(t.selected))
        .hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => {
          this.filter = id;
          cx.notify();
        })
        .child(
          div()
            .text_size(11.5)
            .font_medium()
            .text_color(active ? t.foreground : t.muted)
            .child(label)
        )
        .child(
          div()
            .text_size(11)
            .text_color(t.dim)
            .child(String(count))
        );
    };

    const scopePill = () => {
      if (!this.repo) return null;
      const scoped = this.scope === "auto";
      return h_flex()
        .id("prs-scope-toggle")
        .items_center()
        .gap(4)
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
            .child(scoped ? this.repo.split("/")[1] ?? this.repo : "All repos")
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
          .child(svg("mods/prs/pr.svg").size(14).text_color(t.muted))
          .child(
            div()
              .text_size(12.5)
              .font_semibold()
              .text_color(t.foreground)
              .child("Pull Requests")
          )
          .child(
            div()
              .px(6)
              .py(1)
              .rounded(5)
              .bg(t.surface)
              .text_size(11)
              .text_color(t.muted)
              .child(String(this.prs.length))
          )
      )
      .child(
        h_flex()
          .items_center()
          .gap(6)
          .when(Boolean(this.repo), (el) => el.child(scopePill()))
          .child(
            div()
              .id("prs-refresh")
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

    const filterRow = h_flex()
      .px(10)
      .pb(8)
      .gap(4)
      .flex_none()
      .child(filterTab("all", "All", this.prs.length))
      .child(filterTab("mine", "Mine", mineCount))
      .child(filterTab("review", "Review", reviewCount));

    const prCard = (pr) => {
      const dotColor =
        pr.kind === "review"
          ? t.ansi3 ?? t.accent
          : pr.kind === "draft"
            ? t.dim
            : t.ansi2 ?? t.done;

      const badgeLabel =
        pr.kind === "review" ? "Review" : pr.kind === "draft" ? "Draft" : "Open";

      const checkColor =
        pr.checks?.state === "fail"
          ? t.ansi1 ?? t.blocked
          : pr.checks?.state === "pending"
            ? t.ansi3 ?? t.working
            : t.ansi2 ?? t.done;

      const metaParts = [
        pr.author?.login ? `@${pr.author.login}` : null,
        pr.headRefName ? pr.headRefName : null,
        timeAgo(pr.updatedAt) ? `${timeAgo(pr.updatedAt)} ago` : null
      ].filter(Boolean);

      return v_flex()
        .id(`pr-card-${pr.repoFull}-${pr.number}`)
        .w_full()
        .p(10)
        .gap(5)
        .rounded(8)
        .bg(t.surface)
        .border_1()
        .border_color(t.border)
        .cursor_pointer()
        .hover((s) => s.bg(t.hover).border_color(t.accent))
        .on_click(() => this.openPr(pr.url))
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
                .child(div().w(7).h(7).rounded(99).flex_none().bg(dotColor))
                .child(
                  div()
                    .text_size(11)
                    .font_medium()
                    .text_color(t.muted)
                    .truncate()
                    .child(
                      this.scope === "auto" && this.repo
                        ? `#${pr.number}`
                        : `${pr.repoFull} #${pr.number}`
                    )
                )
            )
            .child(
              h_flex()
                .items_center()
                .gap(4)
                .flex_none()
                .when(Boolean(pr.checks), (el) =>
                  el.child(
                    div()
                      .px(5)
                      .py(1)
                      .rounded(4)
                      .bg(t.raised)
                      .text_size(10)
                      .text_color(checkColor)
                      .child(pr.checks.label)
                  )
                )
                .child(
                  div()
                    .px(5)
                    .py(1)
                    .rounded(4)
                    .bg(t.raised)
                    .text_size(10)
                    .text_color(pr.kind === "review" ? t.ansi3 ?? t.accent : t.dim)
                    .child(badgeLabel)
                )
            )
        )
        .child(
          div()
            .text_size(12.5)
            .text_color(t.foreground)
            .child(pr.title)
        )
        .when(metaParts.length > 0, (el) =>
          el.child(
            div()
              .text_size(11)
              .text_color(t.dim)
              .truncate()
              .child(metaParts.join(" · "))
          )
        );
    };

    const body = this.error
      ? div()
          .p(12)
          .text_size(12)
          .text_color(t.ansi1 ?? t.blocked)
          .child(`Failed to load PRs: ${this.error}`)
      : filtered.length === 0
        ? div()
            .p(12)
            .text_size(12)
            .text_color(t.dim)
            .child(
              this.loading
                ? "Loading pull requests…"
                : this.scope === "auto" && this.repo
                  ? `No open PRs in ${this.repo}.`
                  : "No matching pull requests."
            )
        : v_flex().w_full().gap(6).px(10).pb(12).children(filtered.map(prCard));

    return v_flex()
      .id("prs-panel-root")
      .size_full()
      .bg(t.background)
      .child(header)
      .child(filterRow)
      .child(
        div()
          .relative()
          .flex_1()
          .min_h_0()
          .child(
            v_flex()
              .id("prs-scroll")
              .size_full()
              .overflow_y_scroll()
              .track_scroll(this.scroll)
              .child(body)
          )
          .child(
            Scrollbar.vertical("prs-scroll")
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
