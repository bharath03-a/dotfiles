import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, theme, exec, appHome, checking, window, layout, nextCommand } from "herdr";

const REFRESH_MS = 120000;

const STRINGS = {
  en: {
    days: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    windows: { "5h": "5 hours", week: "Week", month: "Month", gemini: "Gemini", other: "Other", limit: "Limit" },
    span: (m) => (m % 1440 === 0 ? `${m / 1440} days` : m % 60 === 0 ? `${m / 60} hours` : `${m} min`),
    noData: {
      copilot: "Copilot keeps no local usage or quota record",
      antigravity: "Sign in to the Antigravity IDE to see its quota",
      cursor: "Sign in to Cursor to see this month's requests",
    },
    errors: {
      "no-login": "Not signed in",
      expired: "Session expired: refreshes when you open the agent",
      tls: "Couldn't read limits: certificate error",
      network: "Couldn't read limits: offline",
      format: "Couldn't decode the quota record",
      "http-429": "Limit service busy, will retry",
    },
    errorOther: (e) => `Couldn't read limits (${e})`,
    pct: (n) => `${n}%`,
    fresh: "new",
    wasReset: "reset",
    resetsAt: (day, time) => `resets ${day} ${time}`,
    used: (label, p, reset) => `${label}: ${p} used · ${reset}`,
    now: "now",
    minutesAgo: (n) => `${n} min`,
    hoursAgo: (n) => `${n} h`,
    daysAgo: (n) => `${n} d`,
    breakdown: (label, t, n) => `${label}: input ${n(t.input)} · output ${n(t.output)} · cache write ${n(t.cacheWrite)} · cache read ${n(t.cacheRead)} · ${t.requests} requests`,
    today: "Today",
    thisWeek: "This week",
    thisMonth: "This month",
    sevenDays: "7 days",
    requests: (n) => `${n} requests`,
    panes: (n) => `${n} open pane${n === 1 ? "" : "s"}`,
    plan: "Plan",
    costNote: "Cost is estimated at API list prices",
    ideRecord: (a) => `IDE record, ${a} ago`,
    stale: "From the last successful read",
    unreadable: "This agent's usage can't be read",
    noUsage: "No usage data",
    refresh: "Click to refresh",
    loading: "Reading…",
    none: "No agents found",
    nodeMissing: "node not found",
    nodeExit: (c) => `node exit code ${c}`,
  },
  tr: {
    days: ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"],
    windows: { "5h": "5 saat", week: "Hafta", month: "Ay", gemini: "Gemini", other: "Diğer", limit: "Limit" },
    span: (m) => (m % 1440 === 0 ? `${m / 1440} gün` : m % 60 === 0 ? `${m / 60} saat` : `${m} dk`),
    noData: {
      copilot: "Copilot yerelde kullanım ya da kota kaydı tutmuyor",
      antigravity: "Antigravity IDE'de oturum açınca kota görünür",
      cursor: "Cursor'da oturum açınca aylık istek sayısı görünür",
    },
    errors: {
      "no-login": "Giriş yok",
      expired: "Oturum süresi dolmuş: ajanı açınca yenilenir",
      tls: "Limitler okunamadı: sertifika hatası",
      network: "Limitler okunamadı: bağlantı yok",
      format: "Kota kaydı çözülemedi",
      "http-429": "Limit servisi yoğun, sonra denenecek",
    },
    errorOther: (e) => `Limitler okunamadı (${e})`,
    pct: (n) => `%${n}`,
    fresh: "yeni",
    wasReset: "sıfırlandı",
    resetsAt: (day, time) => `${day} ${time}'da sıfırlanır`,
    used: (label, p, reset) => `${label}: ${p} kullanıldı · ${reset}`,
    now: "şimdi",
    minutesAgo: (n) => `${n} dk`,
    hoursAgo: (n) => `${n} sa`,
    daysAgo: (n) => `${n} gün`,
    breakdown: (label, t, n) => `${label}: giriş ${n(t.input)} · çıkış ${n(t.output)} · cache yazma ${n(t.cacheWrite)} · cache okuma ${n(t.cacheRead)} · ${t.requests} istek`,
    today: "Bugün",
    thisWeek: "Bu hafta",
    thisMonth: "Bu ay",
    sevenDays: "7 gün",
    requests: (n) => `${n} istek`,
    panes: (n) => `${n} açık pane`,
    plan: "Plan",
    costNote: "Maliyet API liste fiyatıyla tahmindir",
    ideRecord: (a) => `IDE kaydı, ${a} önce`,
    stale: "Son başarılı okumadan",
    unreadable: "Bu ajanın kullanım verisi okunamıyor",
    noUsage: "Kullanım verisi yok",
    refresh: "Yenilemek için tıkla",
    loading: "Okunuyor…",
    none: "Ajan bulunamadı",
    nodeMissing: "node bulunamadı",
    nodeExit: (c) => `node çıkış kodu ${c}`,
  },
};

let L = STRINGS.en;

function useLanguage(data) {
  let locale = data?.locale;
  if (!locale) {
    try { locale = Intl.DateTimeFormat().resolvedOptions().locale; } catch {}
  }
  L = /^tr([-_.]|$)/i.test(locale ?? "") ? STRINGS.tr : STRINGS.en;
}

function windowLabel(label) {
  if (L.windows[label]) return L.windows[label];
  const m = /^(\d+)m$/.exec(label ?? "");
  return m ? L.span(Number(m[1])) : label ?? "";
}

const SOURCES = {
  claude: { name: "Claude", icon: "icons/claude.svg", match: /^claude/ },
  codex: { name: "Codex", icon: "icons/codex.svg", match: /^codex/ },
  opencode: { name: "OpenCode", icon: "icons/opencode.svg", match: /^opencode/ },
  antigravity: { name: "Antigravity", icon: "icons/antigravity.svg", match: /^(agy|antigravity)/ },
  kimi: { name: "Kimi Code", icon: "icons/kimi.svg", match: /^kimi/ },
  cursor: { name: "Cursor", icon: "icons/cursor.svg", match: /^cursor/ },
  copilot: { name: "Copilot", icon: "icons/copilot.svg", match: /^copilot/ },
};

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;

const sourceOf = (a) => {
  for (const raw of [a.app, a.program?.key]) {
    const key = (raw ?? "").toLowerCase();
    const hit = Object.entries(SOURCES).find(([, s]) => s.match.test(key));
    if (hit) return hit[0];
  }
  return (a.program?.key ?? a.app ?? "agent").toLowerCase();
};

function tokens(n) {
  if (!n) return "0";
  if (n < 1000) return String(n);
  if (n < 1e6) return `${(n / 1e3).toFixed(0)}K`;
  if (n < 1e9) return `${(n / 1e6).toFixed(1)}M`;
  return `${(n / 1e9).toFixed(1)}B`;
}

const usd = (n) => (n >= 100 ? `$${n.toFixed(0)}` : `$${(n ?? 0).toFixed(2)}`);
const pad = (n) => String(n).padStart(2, "0");

function resetShort(ms, now) {
  if (!ms) return "";
  if (ms <= now) return L.fresh;
  const d = new Date(ms);
  if (ms - now < 86400000 && d.getDate() === new Date(now).getDate()) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return L.days[d.getDay()];
}

function resetLong(ms, now) {
  if (!ms) return "";
  if (ms <= now) return L.wasReset;
  const d = new Date(ms);
  return L.resetsAt(L.days[d.getDay()], `${pad(d.getHours())}:${pad(d.getMinutes())}`);
}

function ago(ms, now) {
  const m = Math.round(Math.max(0, now - ms) / 60000);
  if (m < 1) return L.now;
  if (m < 60) return L.minutesAgo(m);
  return m < 2880 ? L.hoursAgo(Math.round(m / 60)) : L.daysAgo(Math.round(m / 1440));
}

const current = (w, now) => ({ ...w, label: windowLabel(w.label), percent: w.resetsAt && w.resetsAt <= now ? 0 : w.percent });

const breakdown = (label, t) => L.breakdown(label, t, tokens);

function icon(program, fallback, size, color) {
  const path = program?.icon ?? fallback;
  if (!path) return null;
  return program?.tint ? svg(path).size(size).flex_none().text_color(color) : image(path).w(size).h(size).flex_none();
}

export default class AgentUsage extends View {
  init(_props, cx) {
    this.loading = false;
    this.error = null;
    try { this.data = JSON.parse(localStorage.getItem("last") ?? "null"); } catch { this.data = null; }
    if (checking()) return;
    this.refresh(cx, false);
    cx.timer.every(REFRESH_MS, (cx) => {
      if (window()?.visible === false) return;
      this.refresh(cx, false);
    });
    cx.timer.every(60000, (cx) => cx.notify());
    cx.spawn(async (cx) => {
      for (;;) {
        if ((await nextCommand()) === "refresh") this.refresh(cx, true);
      }
    });
  }

  refresh(cx, force) {
    if (this.loading) return;
    this.loading = true;
    cx.notify();
    cx.spawn(async (cx) => {
      const script = `${appHome()}/mods/agent-usage/scanner.mjs`;
      const extra = force ? ["--force"] : [];
      try {
        let r = await exec("node", ["--use-system-ca", script, ...extra], { timeout: 120000 });
        if (r.code !== 0 && /use-system-ca/.test(r.stderr)) r = await exec("node", [script, ...extra], { timeout: 120000 });
        const parsed = JSON.parse(r.stdout || "null");
        if (!parsed) throw new Error(r.stderr.trim().split("\n")[0] || L.nodeExit(r.code));
        if (parsed.error) throw new Error(parsed.error.split("\n")[0]);
        this.data = parsed;
        this.error = null;
        localStorage.setItem("last", r.stdout);
      } catch (err) {
        const msg = String(err?.message ?? err);
        this.error = /not found|cannot find|No such file/i.test(msg) ? L.nodeMissing : msg;
      }
      this.loading = false;
      cx.notify();
    });
  }

  stored(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback; } catch { return fallback; }
  }

  isOpen(key) {
    return this.stored("open", ["claude"]).includes(key);
  }

  toggle(key, cx) {
    const open = new Set(this.stored("open", ["claude"]));
    if (open.has(key)) open.delete(key);
    else open.add(key);
    localStorage.setItem("open", JSON.stringify([...open]));
    cx.notify();
  }

  remember(keys) {
    const seen = new Set(this.stored("seen", []));
    const before = seen.size;
    for (const k of keys) seen.add(k);
    if (seen.size !== before) localStorage.setItem("seen", JSON.stringify([...seen]));
    return seen;
  }

  groups() {
    const groups = new Map();
    for (const a of agents()) {
      if (a.address.includes("/")) continue;
      const key = sourceOf(a);
      const g = groups.get(key) ?? { key, program: a.program, count: 0 };
      g.count++;
      groups.set(key, g);
    }
    const fromTerminals = (this.data?.herdrSeen ?? [])
      .map((name) => Object.entries(SOURCES).find(([, s]) => s.match.test(name))?.[0])
      .filter(Boolean);
    const seen = this.remember([...[...groups.keys()].filter((k) => SOURCES[k]), ...fromTerminals]);
    for (const [key, src] of Object.entries(this.data?.agents ?? {})) {
      if (!groups.has(key) && (src.loggedIn || seen.has(key))) groups.set(key, { key, program: null, count: 0 });
    }
    const order = Object.keys(SOURCES);
    const rank = (g) => (order.includes(g.key) ? order.indexOf(g.key) : order.length);
    const pinned = (g) => (g.key === "claude" ? 0 : 1);
    return [...groups.values()].sort((a, b) => pinned(a) - pinned(b) || (b.count > 0) - (a.count > 0) || rank(a) - rank(b));
  }

  bar(t, id, raw, now, note) {
    const w = current(raw, now);
    const pct = Math.max(0, Math.min(100, w.percent));
    const color = pct >= 80 ? t.blocked : pct >= 50 ? t.ansi3 : t.accent;
    return v_flex()
      .id(id)
      .gap(4)
      .tooltip(`${L.used(w.label, L.pct(pct.toFixed(0)), resetLong(w.resetsAt, now))}${note ? `\n${note}` : ""}`)
      .child(h_flex()
        .h(16)
        .gap(6)
        .items_center()
        .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim).child(w.label))
        .child(div().flex_none().text_size(10.5).text_color(t.dim).child(resetShort(w.resetsAt, now)))
        .child(div().w(34).flex_none().text_right().text_size(11.5).font_medium().text_color(pct >= 80 ? t.blocked : t.foreground).child(L.pct(pct.toFixed(0)))))
      .child(div().w_full().h(5).rounded(3).bg(t.border).overflow_hidden()
        .child(div().h_full().w(`${pct}%`).rounded(3).bg(color)));
  }

  amount(src, x) {
    return src.unit === "usd" && (x.cost > 0 || !x.total) ? usd(x.cost) : tokens(x.total);
  }

  peek(t, src, now) {
    const text = (s, c = t.dim) => div().flex_none().px(7).h(18).flex().items_center().rounded(9).bg(t.hover).text_size(11).text_color(c).child(s);
    if (!src) return null;
    const bars = (src.limits?.bars ?? []).map((w) => current(w, now));
    if (bars.length) {
      const top = Math.max(...bars.map((w) => w.percent));
      return text(L.pct(Math.round(top)), top >= 80 ? t.blocked : t.foreground);
    }
    if (src.unit === "usd" || src.unit === "tokens") return text(this.amount(src, src.week));
    if (src.unit === "requests" && src.month) return text(L.requests(src.month.requests));
    return src.limits?.error ? text("–") : null;
  }

  tip(g, src) {
    const lines = [];
    if (g.count) lines.push(L.panes(g.count));
    if (src?.limits?.plan) lines.push(`${L.plan}: ${src.limits.plan}`);
    if (src?.unit === "usd" || src?.unit === "tokens") {
      lines.push(breakdown(L.today, src.today), breakdown(L.sevenDays, src.week));
      if (g.key === "claude") lines.push(L.costNote);
    }
    return lines.join("\n");
  }

  details(t, g, src, now) {
    const line = (s, c = t.dim) => div().min_h(16).truncate().text_size(11).text_color(c).child(s);
    const stat = (label, value) => v_flex().flex_1().min_w(0).gap(1)
      .child(div().text_size(10.5).text_color(t.dim).child(label))
      .child(div().truncate().text_size(13).font_medium().text_color(t.foreground).child(value));
    const out = [];
    if (!src) return [line(L.unreadable)];
    const bars = src.limits?.bars ?? [];
    const err = src.limits?.error;
    if (src.unit === "usd" || src.unit === "tokens") out.push(h_flex().gap(8).child(stat(L.today, this.amount(src, src.today))).child(stat(L.thisWeek, this.amount(src, src.week))));
    if (src.unit === "requests" && src.month) out.push(h_flex().child(stat(L.thisMonth, L.requests(src.month.requests))));
    if (src.limits?.snapshot && src.limits.observedAt) out.push(line(L.ideRecord(ago(src.limits.observedAt, now))));
    const note = src.limits?.stale ? L.stale : src.limits?.snapshot ? L.ideRecord(ago(src.limits.observedAt, now)) : null;
    out.push(...bars.map((w, i) => this.bar(t, `b-${g.key}-${i}`, w, now, note)));
    if (err && !bars.length) out.push(line(L.errors[err] ?? L.errorOther(err)).id(`err-${g.key}`).tooltip(L.errors[err] ?? err));
    if (!out.length) out.push(line(L.noData[g.key] ?? L.noUsage).id(`nodata-${g.key}`).tooltip(L.noData[g.key] ?? L.noUsage));
    return out;
  }

  section(t, g, now) {
    const meta = SOURCES[g.key] ?? { name: g.program?.name ?? g.key, icon: "icons/agent.svg" };
    const src = this.data?.agents?.[g.key];
    const open = this.isOpen(g.key);
    const pic = icon(g.program, meta.icon, 15, t.foreground);
    const tip = this.tip(g, src);
    const peek = open ? null : this.peek(t, src, now);
    return v_flex()
      .flex_none()
      .rounded(8)
      .border(1)
      .border_color(open ? t.border : t.hover)
      .bg(open ? t.raised : t.chrome)
      .overflow_hidden()
      .child(h_flex()
        .id(`head-${g.key}`)
        .h(34)
        .px(10)
        .gap(8)
        .items_center()
        .cursor_pointer()
        .hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => this.toggle(g.key, cx))
        .when(Boolean(tip), (el) => el.tooltip(tip))
        .when(Boolean(pic), (el) => el.child(pic))
        .child(div().flex_1().min_w(0).truncate().text_size(12.5).font_medium().text_color(t.foreground).child(meta.name))
        .when(g.count > 0, (el) => el.child(div().flex_none().size(6).rounded(3).bg(t.accent)))
        .when(Boolean(peek), (el) => el.child(peek))
        .child(svg(`mods/workspace-chrome/chevron-${open ? "down" : "right"}.svg`).size(13).flex_none().text_color(open ? t.foreground : t.dim)))
      .when(open, (el) => el.child(v_flex()
        .px(10)
        .pt(8)
        .pb(10)
        .gap(9)
        .border_t(1)
        .border_color(t.border)
        .children(this.details(t, g, src, now))));
  }

  rail(t, groups) {
    const now = Date.now();
    useLanguage(this.data);
    const g = groups.find((x) => this.data?.agents?.[x.key]?.limits?.bars?.length);
    const bars = (g ? this.data.agents[g.key].limits.bars : []).slice(0, 2).map((w) => current(w, now));
    const name = g ? SOURCES[g.key]?.name ?? g.key : "";
    const cell = (id, x) => div().id(id).text_size(10.5).text_color(x.percent >= 80 ? t.blocked : t.muted).tooltip(`${name} · ${x.label}`).child(L.pct(Math.round(x.percent)));
    return v_flex().size_full().bg(t.chrome).border_t(1).border_color(t.border).items_center().pt(8).gap(4)
      .children(bars.length ? bars.map((x, i) => cell(`rail-${i}`, x)) : [div().text_size(10.5).text_color(t.muted).child("–")]);
  }

  render(_cx) {
    useLanguage(this.data);
    const t = theme();
    const now = Date.now();
    const groups = this.groups();
    if (narrow()) return this.rail(t, groups);
    const status = this.loading
      ? svg("mods/workspace-chrome/spinner.svg").size(12).text_color(t.dim).spin(900)
      : div().text_size(10.5).child(this.data?.at ? ago(this.data.at, now) : "");
    return v_flex()
      .size_full()
      .min_h(0)
      .bg(t.chrome)
      .border_t(1)
      .border_color(t.border)
      .px(12)
      .pt(12)
      .gap(8)
      .child(h_flex()
        .id("usage-head")
        .h(18)
        .px(4)
        .gap(6)
        .items_center()
        .text_color(t.dim)
        .cursor_pointer()
        .hover((s) => s.text_color(t.foreground))
        .tooltip(L.refresh)
        .on_click((_e, cx) => this.refresh(cx, true))
        .child(div().flex_1().text_size(12).font_medium().child("Usage"))
        .child(status))
      .when(Boolean(this.error), (el) => el.child(div().px(4).truncate().text_size(10.5).text_color(t.blocked).tooltip(this.error).child(this.error)))
      .when(groups.length === 0 && !this.error, (el) => el.child(div().px(4).text_size(10.5).text_color(t.dim).child(this.loading ? L.loading : L.none)))
      .child(v_flex()
        .id("usage-list")
        .flex_1()
        .min_h(0)
        .gap(6)
        .pb(12)
        .overflow_y_scrollbar()
        .children(groups.map((g) => this.section(t, g, now))));
  }
}
