import { View, div, svg, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { agents, appHome, checking, exec, panes, props, run, terminals, theme, home, window } from "herdr";

function icon(p, size, color) {
  if (!p?.icon) return null;
  return p.tint ? svg(p.icon).size(size).flex_none().text_color(color) : image(p.icon).w(size).h(size).flex_none();
}

function folder(cwd) {
  if (!cwd) return "";
  const h = home();
  return cwd === h ? "~" : cwd.startsWith(h + "/") ? "~" + cwd.slice(h.length) : cwd;
}

function programInk(theme, background) {
  const rgb = [1, 3, 5].map(i => parseInt(background.slice(i, i + 2), 16));
  const linear = channel => {
    const srgb = channel / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  const light = 0.2126 * linear(rgb[0]) + 0.7152 * linear(rgb[1]) + 0.0722 * linear(rgb[2]);
  const black = (light + 0.05) / 0.05;
  const white = 1.05 / (light + 0.05);
  const ink = black >= white ? 0 : 255;
  const mix = weight => "#" + rgb.map(channel =>
    Math.round(channel + (ink - channel) * weight).toString(16).padStart(2, "0")
  ).join("");
  const foreground = mix(1);
  return {
    ...theme, foreground, muted: foreground, dim: mix(0.78), hover: mix(0.12),
    accent: foreground, working: foreground, blocked: foreground, done: foreground,
  };
}

export default class Pane extends View {
  init(_props, cx) {
    this.hovered = false;
    this.claudeSubs = {};
    this.scanning = false;
    if (!checking()) {
      this.scanClaudeSubs(cx);
      cx.timer.every(4000, cx => { if (window()?.visible) this.scanClaudeSubs(cx); });
    }
  }

  scanClaudeSubs(cx) {
    if (this.scanning) return;
    this.scanning = true;
    cx.spawn(async cx => {
      try {
        const res = await exec("node", [`${appHome()}/mods/space-folders/claude-subagents.mjs`]);
        if (res.code === 0 && res.stdout) {
          this.claudeSubs = JSON.parse(res.stdout);
          cx.notify();
        }
      } catch {}
      finally { this.scanning = false; }
    });
  }

  button(t, id, icon, command, args) {
    return div()
      .id(id)
      .p(3)
      .rounded(4)
      .text_color(t.dim)
      .hover((s) => s.bg(t.hover).text_color(t.foreground))
      .on_click((_e, cx) => {
        cx.stop_propagation();
        run(command, args);
      })
      .child(svg(`mods/pane/${icon}.svg`).size(14));
  }

  render() {
    const pane = props()?.pane;
    const all = panes();
    const p = all.find(p => p.pane === pane);
    if (!p) return div();
    const base = theme();
    const background = p.program_background;
    const t = background ? programInk(base, background) : base;
    // A program that sets no title leaves the terminal's address ("t16"): that isn't a name.
    const title = p.title && p.title !== p.terminal && !/^t\d+$/.test(p.title) ? p.title : null;
    const name = p.name || ((p.program?.agent || p.program?.shell) && p.program.name) || title || p.program?.name || "terminal";
    const pic = icon(p.program, 14, p.focused ? t.foreground : t.dim);
    const st = p.status;
    const allAgents = agents();
    const agentByAddr = new Map(allAgents.map(a => [a.address, a]));
    const hcChildren = p.terminal
      ? terminals()
          .filter(term => (term.parent || term.labels?.["herdr.parent"]) === p.terminal && term.state === "live")
          .map(term => {
            const ag = agentByAddr.get(term.address);
            const label = ag?.name || term.name || term.program?.name || term.address;
            const status = ag?.status ?? term.status ?? "idle";
            return { address: term.address, label, status, virtual: false };
          })
      : [];
    const isClaude = p.program?.key === "claude" || (p.program?.name ?? "").toLowerCase().includes("claude");
    const projKey = p.cwd ? p.cwd.replace(/[^a-zA-Z0-9]/g, "-") : null;
    const claudeChildren = isClaude && projKey
      ? (this.claudeSubs?.[projKey] ?? []).map(sub => ({
          address: sub.id,
          label: sub.description,
          status: sub.status,
          virtual: true,
        }))
      : [];
    const children = [...hcChildren, ...claudeChildren];

    const childPill = (child, idx, total) => {
      const prefix = idx === total - 1 ? "└─" : "├─";
      const dotColor =
        child.status === "blocked" ? t.blocked
        : child.status === "working" ? t.working
        : child.status === "done" ? t.done
        : t.dim;
      return h_flex()
        .id(`ph-sub-${pane}-${child.address}`)
        .flex_none()
        .h(20)
        .px(6)
        .gap(4)
        .items_center()
        .rounded(5)
        .bg(t.surface)
        .text_size(11)
        .cursor_pointer()
        .hover(s => s.bg(t.hover))
        .tooltip(`${child.label} (${child.status})`)
        .on_click((_e, cx) => {
          cx.stop_propagation();
          if (!child.virtual) run("terminal.peek", { terminal: child.address });
        })
        .child(div().text_color(t.dim).child(prefix))
        .child(div().size(6).rounded(99).bg(dotColor))
        .child(div().max_w(90).truncate().text_color(t.foreground).child(child.label));
    };
    return h_flex()
      .id(`pane-head-${pane}`)
      .size_full()
      .px(14)
      .gap(8)
      .items_center()
      .when(!background, el => el.bg(t.background))
      .text_size(12.5)
      .on_hover((hovered, cx) => { this.hovered = hovered; cx.notify(); })
      .on_click(() => run("pane.focus", { pane }))
      .when(Boolean(pic), (el) => el.child(div().flex_none().opacity(p.focused || background ? 1 : 0.6).child(pic)))
      .child(div().flex_none().truncate().max_w(260).font_medium().text_color(p.focused ? t.foreground : t.muted).child(name))
      .when(p.zoomed, el => el.child(h_flex().id(`ph-zoomed-${pane}`).flex_none().h(20).px(7).gap(5).items_center().rounded(6)
        .bg(t.accent + "24").text_size(11).font_medium().text_color(t.accent).cursor_pointer()
        .hover(s => s.bg(t.accent + "38")).tooltip("Show all panes")
        .on_click((_e, cx) => { cx.stop_propagation(); run("pane.zoom", { pane }); })
        .child(svg("mods/pane/unzoom.svg").size(12))
        .child(`Zoomed · ${all.filter(o => o.tab === p.tab).length} panes`)))
      .child(div().flex_1().truncate().text_color(t.dim).child(p.branch ? `${folder(p.cwd)} · ${p.branch}` : folder(p.cwd)))
      .when(children.length > 0, el =>
        el.child(
          h_flex()
            .items_center()
            .gap(4)
            .flex_none()
            .children(children.slice(0, 3).map((c, i) => childPill(c, i, Math.min(children.length, 3))))
            .when(children.length > 3, sub =>
              sub.child(
                div()
                  .px(5)
                  .h(20)
                  .flex()
                  .items_center()
                  .rounded(5)
                  .bg(t.surface)
                  .text_size(10.5)
                  .text_color(t.dim)
                  .child(`+${children.length - 3}`)
              )
            )
        )
      )
      .when(st === "working", el => el.child(svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900)))
      .when(st === "blocked", el => el.child(div().flex_none().px(6).h(18).flex().items_center().rounded(5).bg(t.blocked + "26").text_size(10.5).font_semibold().text_color(t.blocked).child("Needs you")))
      .when(st === "done", el => el.child(div().size(7).flex_none().rounded(4).bg(t.done)))
      .when(this.hovered, el => el
        .child(this.button(t, `ph-r-${pane}`, "split-right", "pane.split", { direction: "right", pane }))
        .child(this.button(t, `ph-d-${pane}`, "split-down", "pane.split", { direction: "down", pane }))
        .child(this.button(t, `ph-z-${pane}`, p.zoomed ? "unzoom" : "zoom", "pane.zoom", { pane }))
        .child(this.button(t, `ph-x-${pane}`, "close", "pane.close", { pane })));
  }
}
