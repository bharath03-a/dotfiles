import { View, div, svg } from "gpui-kit";
import { Input, InputState, h_flex, v_flex, Scrollbar, ScrollHandle } from "gpui-base";
import { agents, appHome, checking, exec, hc, nextCommand, notify, run, theme, window } from "herdr";

const REFRESH_MS = 30_000;

export default class InboxPanel extends View {
  init(_props, cx) {
    this.filter = "all";
    this.reviews = [];
    this.bgSubs = [];
    this.snips = {};
    this.loading = false;
    this.polling = false;
    this.scroll = ScrollHandle.new();
    this.replyTarget = null;
    this.replyInput = InputState.new({ placeholder: "Reply to agent… (Enter to send)" });
    this.replyInput.on("submit", (_ev, cx) => this.sendReply(cx));

    if (checking()) return;

    this.listenCommands(cx);
    this.startPolling(cx);
    this.refresh(cx);
  }

  listenCommands(cx) {
    cx.spawn(async (cx) => {
      while (true) {
        const cmd = await nextCommand();
        if (cmd === "refresh") this.refresh(cx);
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

  close() {
    this.replyInput?.release();
  }

  sendReply(cx) {
    const text = this.replyInput?.value()?.trim();
    const target = this.replyTarget || agents().find((a) => a.status === "blocked")?.address;
    if (!text || !target) return;
    this.replyInput.set_value("");
    this.replyInput.blur();
    cx.spawn(async (cx) => {
      const r = await hc(["send", target, text + "\r"]);
      if (r.code === 0) {
        notify({ title: "Sent reply", body: `Delivered to ${target}` });
        this.refresh(cx);
      } else {
        notify({ title: "Reply failed", body: r.stderr || "Could not send", level: "warning" });
      }
    });
  }

  refresh(cx) {
    if (this.loading) return;
    this.loading = true;
    cx.notify();

    cx.spawn(async (cx) => {
      try {
        const blocked = agents().filter((a) => a.status === "blocked");
        const [ghRes, subRes, ...snipRes] = await Promise.all([
          exec("gh", [
            "search",
            "prs",
            "--review-requested=@me",
            "--state=open",
            "--limit=10",
            "--json",
            "number,title,url,repository,author"
          ]),
          exec("node", [`${appHome()}/mods/space-folders/claude-subagents.mjs`]),
          ...blocked.map(async (a) => {
            const r = await hc(["read", a.address, "--lines", "4"]);
            return [a.address, r.code === 0 ? r.stdout.trim() : ""];
          })
        ]);

        if (ghRes.code === 0 && ghRes.stdout.trim()) {
          this.reviews = JSON.parse(ghRes.stdout);
        }

        if (subRes.code === 0 && subRes.stdout.trim()) {
          const map = JSON.parse(subRes.stdout);
          this.bgSubs = Object.entries(map).flatMap(([proj, list]) =>
            list.map((s) => ({ ...s, proj }))
          );
        }

        const nextSnips = {};
        for (const [addr, text] of snipRes) {
          if (text) nextSnips[addr] = text;
        }
        this.snips = nextSnips;
      } catch {
      } finally {
        this.loading = false;
        cx.notify();
      }
    });
  }

  render(cx) {
    if (!checking() && !this.polling && window()?.visible !== false) {
      this.startPolling(cx);
    }

    const t = theme();
    const list = agents();
    const blocked = list.filter((a) => a.status === "blocked");
    const done = list.filter((a) => a.status === "done");
    const working = list.filter((a) => a.status === "working");

    const agentCount = blocked.length + done.length + working.length + this.bgSubs.length;
    const ghCount = this.reviews.length;
    const totalCount = blocked.length + done.length + ghCount;

    const filterTab = (id, label, count) => {
      const active = this.filter === id;
      return h_flex()
        .id(`inbox-filter-${id}`)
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
        .child(div().text_size(11).text_color(t.dim).child(String(count)));
    };

    const tagBadge = (label, color) =>
      div()
        .px(5)
        .py(1)
        .rounded(4)
        .bg(t.raised)
        .text_size(10)
        .font_semibold()
        .text_color(color)
        .child(label);

    const sectionTitle = (text) =>
      div()
        .px(2)
        .pt(4)
        .pb(2)
        .text_size(10.5)
        .font_semibold()
        .text_color(t.dim)
        .child(text);

    const agentCard = (a, tag, color, showSnip) =>
      v_flex()
        .id(`inbox-agent-${a.address}`)
        .w_full()
        .p(10)
        .gap(5)
        .rounded(8)
        .bg(t.surface)
        .border_1()
        .border_color(t.border)
        .cursor_pointer()
        .hover((s) => s.bg(t.hover))
        .on_click(() =>
          run(a.pane ? "pane.focus" : "terminal.peek", a.pane ? { pane: a.pane } : { terminal: a.address })
        )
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
                .child(tagBadge(tag, color))
                .child(
                  div()
                    .text_size(11.5)
                    .font_medium()
                    .text_color(t.foreground)
                    .truncate()
                    .child(`${a.space_name ?? "~"} · ${a.tab_name ?? a.program?.name ?? a.address}`)
                )
            )
            .child(
              h_flex()
                .items_center()
                .gap(4)
                .when(showSnip, (el) =>
                  el.child(
                    div()
                      .id(`inbox-reply-btn-${a.address}`)
                      .px(6)
                      .py(2)
                      .rounded(5)
                      .bg(t.raised)
                      .text_size(10.5)
                      .text_color(t.foreground)
                      .cursor_pointer()
                      .hover((s) => s.bg(t.selected))
                      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
                      .on_click((_e, cx) => {
                        cx.stop_propagation();
                        this.replyTarget = a.address;
                        this.replyInput.focus();
                        cx.notify();
                      })
                      .child("Reply")
                  )
                )
                .child(
                  div()
                    .px(6)
                    .py(2)
                    .rounded(5)
                    .bg(t.raised)
                    .text_size(10.5)
                    .text_color(t.muted)
                    .child(a.pane ? "Focus" : "Peek")
                )
            )
        )
        .when(Boolean(a.title && a.title !== a.address), (el) =>
          el.child(div().text_size(11.5).text_color(t.muted).truncate().child(a.title))
        )
        .when(showSnip && Boolean(this.snips[a.address]), (el) =>
          el.child(
            div()
              .p(6)
              .rounded(6)
              .bg(t.raised)
              .text_size(11)
              .text_color(t.muted)
              .child(this.snips[a.address])
          )
        )
        .when(showSnip && (this.replyTarget === a.address || (!this.replyTarget && blocked[0]?.address === a.address)), (el) =>
          el.child(
            h_flex()
              .gap(6)
              .items_center()
              .pt(2)
              .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
              .on_click((_e, cx) => {
                cx.stop_propagation();
                this.replyTarget = a.address;
              })
              .child(
                div()
                  .flex_1()
                  .px(7)
                  .py(4)
                  .rounded(6)
                  .bg(t.raised)
                  .border_1()
                  .border_color(t.border)
                  .child(Input.new(this.replyInput).w_full().text_size(11.5).text_color(t.foreground))
              )
              .child(
                div()
                  .id(`inbox-send-${a.address}`)
                  .px(8)
                  .py(5)
                  .rounded(6)
                  .bg(t.selected)
                  .text_size(11)
                  .font_medium()
                  .text_color(t.foreground)
                  .cursor_pointer()
                  .hover((s) => s.bg(t.hover))
                  .on_click((_e, cx) => {
                    cx.stop_propagation();
                    this.replyTarget = a.address;
                    this.sendReply(cx);
                  })
                  .child("Send")
              )
          )
        );

    const bgSubCard = (sub) =>
      h_flex()
        .id(`inbox-sub-${sub.id}`)
        .w_full()
        .p(9)
        .gap(8)
        .items_center()
        .justify_between()
        .rounded(8)
        .bg(t.surface)
        .border_1()
        .border_color(t.border)
        .child(
          h_flex()
            .items_center()
            .gap(6)
            .min_w_0()
            .child(tagBadge("SUB", t.working))
            .child(div().text_size(12).text_color(t.foreground).truncate().child(sub.description))
        )
        .child(div().text_size(10.5).text_color(t.dim).flex_none().child(sub.agentType ?? "background"));

    const ghCard = (pr) => {
      const repo = pr.repository?.nameWithOwner ?? pr.repository?.name ?? "";
      return v_flex()
        .id(`inbox-pr-${repo}-${pr.number}`)
        .w_full()
        .p(10)
        .gap(5)
        .rounded(8)
        .bg(t.surface)
        .border_1()
        .border_color(t.border)
        .cursor_pointer()
        .hover((s) => s.bg(t.hover))
        .on_click(() => exec("open", [pr.url]))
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
                .child(tagBadge("PR", t.accent))
                .child(div().text_size(11).text_color(t.muted).truncate().child(`${repo} #${pr.number}`))
            )
            .child(
              div()
                .text_size(10.5)
                .text_color(t.dim)
                .child(pr.author?.login ? `@${pr.author.login}` : "review")
            )
        )
        .child(div().text_size(12).text_color(t.foreground).child(pr.title));
    };

    const showAgents = this.filter === "all" || this.filter === "agents";
    const showGh = this.filter === "all" || this.filter === "github";

    const items = [];
    if (showAgents && blocked.length > 0) {
      items.push(sectionTitle("NEEDS YOU NOW"));
      for (const a of blocked) items.push(agentCard(a, "AGENT", t.blocked, true));
    }
    if (showAgents && done.length > 0) {
      items.push(sectionTitle("READY TO CHECK"));
      for (const a of done) items.push(agentCard(a, "DONE", t.done, false));
    }
    if (showGh && this.reviews.length > 0) {
      items.push(sectionTitle("REVIEW REQUESTED"));
      for (const pr of this.reviews) items.push(ghCard(pr));
    }
    if (showAgents && (working.length > 0 || this.bgSubs.length > 0)) {
      items.push(sectionTitle("RUNNING IN BACKGROUND"));
      for (const a of working) items.push(agentCard(a, "WORK", t.working, false));
      for (const sub of this.bgSubs) items.push(bgSubCard(sub));
    }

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
          .child(svg("mods/inbox/inbox.svg").size(14).text_color(t.muted))
          .child(div().text_size(12.5).font_semibold().text_color(t.foreground).child("Inbox"))
          .child(
            div()
              .px(6)
              .py(1)
              .rounded(5)
              .bg(blocked.length > 0 ? t.blocked + "26" : t.surface)
              .text_size(11)
              .text_color(blocked.length > 0 ? t.blocked : t.muted)
              .child(String(totalCount))
          )
      )
      .child(
        div()
          .id("inbox-refresh")
          .px(6)
          .py(3)
          .rounded(6)
          .text_size(12)
          .text_color(this.loading ? t.accent : t.muted)
          .cursor_pointer()
          .hover((s) => s.bg(t.hover).text_color(t.foreground))
          .on_click((_e, cx) => this.refresh(cx))
          .child(this.loading ? "…" : "↻")
      );

    const filterRow = h_flex()
      .px(10)
      .pb(8)
      .gap(4)
      .flex_none()
      .child(filterTab("all", "All", totalCount))
      .child(filterTab("agents", "Agents", agentCount))
      .child(filterTab("github", "GitHub", ghCount));

    const body =
      items.length === 0
        ? div()
            .p(12)
            .text_size(12)
            .text_color(t.dim)
            .child(this.loading ? "Checking agents and GitHub…" : "All clear. Nothing waiting on you.")
        : v_flex().w_full().gap(6).px(10).pb(12).children(items);

    return v_flex()
      .id("inbox-panel-root")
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
              .id("inbox-scroll")
              .size_full()
              .overflow_y_scroll()
              .track_scroll(this.scroll)
              .child(body)
          )
          .child(
            Scrollbar.vertical("inbox-scroll")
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
