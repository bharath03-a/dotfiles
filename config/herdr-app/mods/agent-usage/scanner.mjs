import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";

const HOME = os.homedir();
const CACHE_DIR = path.join(HOME, ".cache", "herdr-agent-usage");
const CACHE_FILE = path.join(CACHE_DIR, "cache-v1.json");
const DAY = 86400000;
const LIMITS_TTL = 4.5 * 60000;
const force = process.argv.includes("--force");
const APP_SUPPORT = process.platform === "win32"
  ? process.env.APPDATA || path.join(HOME, "AppData", "Roaming")
  : process.platform === "darwin"
    ? path.join(HOME, "Library", "Application Support")
    : process.env.XDG_CONFIG_HOME || path.join(HOME, ".config");
const LOCAL_DATA = process.platform === "win32"
  ? process.env.LOCALAPPDATA || path.join(HOME, "AppData", "Local")
  : process.platform === "darwin"
    ? path.join(HOME, "Library", "Application Support")
    : process.env.XDG_DATA_HOME || path.join(HOME, ".local", "share");
const vscdb = (app) => path.join(APP_SUPPORT, app, "User", "globalStorage", "state.vscdb");

const PRICES = [
  [/^claude-(fable|mythos)-5-2/, [8, 10, 16, 0.2, 40]],
  [/^claude-(fable|mythos)-5-1/, [10, 12.5, 20, 0.25, 50]],
  [/^claude-(fable|mythos)-5/, [10, 12.5, 20, 1, 50]],
  [/^claude-opus-5-5/, [4, 5, 8, 0.2, 20]],
  [/^claude-opus-(5|4-[5-9])/, [5, 6.25, 10, 0.5, 25]],
  [/^claude-opus-4/, [15, 18.75, 30, 1.5, 75]],
  [/^claude-sonnet-5-5/, [2, 2.5, 4, 0.1, 10]],
  [/^claude-sonnet-5/, [2, 2.5, 4, 0.2, 10]],
  [/^claude-sonnet-4/, [3, 3.75, 6, 0.3, 15]],
  [/^claude-3-7-sonnet|^claude-3-5-sonnet/, [3, 3.75, 6, 0.3, 15]],
  [/^claude-haiku-4-5/, [1, 1.25, 2, 0.1, 5]],
  [/^claude-3-5-haiku/, [0.8, 1, 1.6, 0.08, 4]],
];
const HAIKU_55 = { short: [0.1, 0.125, 0.2, 0.01, 0.5], long: [0.5, 0.625, 1, 0.05, 2.5] };

function claudeCost(model, u, cw5, cw1) {
  const input = u.input_tokens ?? 0;
  const cr = u.cache_read_input_tokens ?? 0;
  let p;
  if (/^claude-haiku-5-5/.test(model)) p = input + cw5 + cw1 + cr > 100000 ? HAIKU_55.long : HAIKU_55.short;
  else p = PRICES.find(([re]) => re.test(model))?.[1];
  if (!p) return null;
  const [pi, p5, p1, pr, po] = p;
  let usd = (input * pi + cw5 * p5 + cw1 * p1 + cr * pr + (u.output_tokens ?? 0) * po) / 1e6;
  if (u.speed === "fast") usd *= 2;
  if (u.inference_geo === "us") usd *= 1.1;
  return usd;
}

const dayKey = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const normCwd = (p) => (p ?? "").replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();

function walk(dir, test, out = []) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, test, out);
    else if (test(e.name)) out.push(p);
  }
  return out;
}

function loadCache() {
  try {
    const c = JSON.parse(fs.readFileSync(CACHE_FILE, "utf8"));
    if (c && c.files) return c;
  } catch {}
  return { files: {}, limits: {} };
}

function saveCache(c) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const tmp = `${CACHE_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(c));
  fs.renameSync(tmp, CACHE_FILE);
}

function addBucket(buckets, ms, cwd, model, v) {
  const key = `${dayKey(ms)}\t${normCwd(cwd)}\t${model ?? "?"}\t${cwd ?? ""}`;
  const b = (buckets[key] ??= [0, 0, 0, 0, 0, 0, 0, 0]);
  for (let i = 0; i < v.length; i++) b[i] += v[i];
}

function readFrom(file, offset, size) {
  const fd = fs.openSync(file, "r");
  try {
    const buf = Buffer.alloc(size - offset);
    fs.readSync(fd, buf, 0, buf.length, offset);
    return buf;
  } finally { fs.closeSync(fd); }
}

function scanClaudeFile(file, stat, prev, cutoff) {
  const fresh = !prev || stat.size < prev.offset || prev.v !== 2;
  const entry = fresh ? { v: 2, offset: 0, ids: [], buckets: {} } : prev;
  if (stat.size === entry.offset) return entry;
  const buf = readFrom(file, entry.offset, stat.size);
  const end = buf.lastIndexOf(10);
  if (end < 0) return entry;
  const ids = new Set(entry.ids);
  for (const line of buf.subarray(0, end).toString("utf8").split("\n")) {
    if (!line.includes('"usage"')) continue;
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    const m = e.message;
    if (!m || m.role !== "assistant" || !m.usage || m.model === "<synthetic>") continue;
    const ms = Date.parse(e.timestamp);
    if (!Number.isFinite(ms)) continue;
    const key = `${m.id ?? ""}:${e.requestId ?? ""}`;
    if (ids.has(key)) continue;
    ids.add(key);
    if (ms < cutoff) continue;
    const u = m.usage;
    const cwTotal = u.cache_creation_input_tokens ?? 0;
    const cw1 = u.cache_creation?.ephemeral_1h_input_tokens ?? 0;
    const cw5 = Math.max(0, cwTotal - cw1);
    const cost = claudeCost(m.model ?? "", u, cw5, cw1);
    addBucket(entry.buckets, ms, e.cwd, m.model, [
      u.input_tokens ?? 0, u.output_tokens ?? 0, cw5 + cw1, u.cache_read_input_tokens ?? 0, cost ?? 0, 1, cost == null ? 1 : 0,
    ]);
  }
  entry.offset += end + 1;
  entry.ids = [...ids];
  return entry;
}

function scanCodexFile(file, stat, cutoff) {
  const entry = { v: 2, offset: stat.size, buckets: {}, limits: null };
  let text;
  try {
    const raw = fs.readFileSync(file);
    text = file.endsWith(".zst") ? zlib.zstdDecompressSync(raw).toString("utf8") : raw.toString("utf8");
  } catch { return entry; }
  let cwd = null, model = null, prevTotal = -1;
  for (const line of text.split("\n")) {
    if (!line) continue;
    if (line.includes('"turn_context"')) {
      try {
        const p = JSON.parse(line).payload;
        cwd = p?.cwd ?? cwd;
        model = p?.model ?? model;
      } catch {}
      continue;
    }
    if (!line.includes('"token_count"')) continue;
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    const p = e.payload;
    if (p?.type !== "token_count") continue;
    const ms = Date.parse(e.timestamp);
    const rl = p.rate_limits;
    if (rl && (rl.primary || rl.secondary) && (!entry.limits || ms >= entry.limits.at)) entry.limits = { at: ms, plan: rl.plan_type ?? null, primary: rl.primary, secondary: rl.secondary };
    const info = p.info;
    if (!info?.last_token_usage) continue;
    const total = info.total_token_usage?.total_tokens ?? -2;
    if (total === prevTotal) continue;
    prevTotal = total;
    if (!Number.isFinite(ms) || ms < cutoff) continue;
    const u = info.last_token_usage;
    const cached = u.cached_input_tokens ?? 0;
    addBucket(entry.buckets, ms, cwd, model, [
      Math.max(0, (u.input_tokens ?? 0) - cached), u.output_tokens ?? 0, u.cache_write_input_tokens ?? 0, cached, 0, 1, 0,
    ]);
  }
  return entry;
}

function scanAgent(cache, prefix, files, cutoff, scan) {
  const seen = new Set();
  for (const file of files) {
    let stat;
    try { stat = fs.statSync(file); } catch { continue; }
    if (stat.mtimeMs < cutoff) continue;
    const id = `${prefix}:${file}`;
    seen.add(id);
    const prev = cache.files[id];
    if (prev && prev.v === 2 && prev.size === stat.size && prev.mtimeMs === stat.mtimeMs) continue;
    const next = scan(file, stat, prev, cutoff);
    next.size = stat.size;
    next.mtimeMs = stat.mtimeMs;
    cache.files[id] = next;
  }
  for (const id of Object.keys(cache.files)) if (id.startsWith(`${prefix}:`) && !seen.has(id)) delete cache.files[id];
  return [...seen].map((id) => cache.files[id]);
}

const emptyTotals = () => ({ input: 0, output: 0, cacheWrite: 0, cacheRead: 0, total: 0, cost: 0, requests: 0, unpriced: 0 });
function add(t, b) {
  t.input += b[0]; t.output += b[1]; t.cacheWrite += b[2]; t.cacheRead += b[3];
  t.total += b[0] + b[1] + b[2] + b[3]; t.cost += b[4]; t.requests += b[5]; t.unpriced += b[6];
}

function aggregate(entries, days) {
  const today = days.at(-1);
  const inWeek = new Set(days);
  const out = { today: emptyTotals(), week: emptyTotals(), daily: Object.fromEntries(days.map((d) => [d, emptyTotals()])), projects: {}, models: {} };
  for (const e of entries) {
    for (const [key, b] of Object.entries(e.buckets ?? {})) {
      const [day, cwdKey, model, cwd] = key.split("\t");
      if (!inWeek.has(day)) continue;
      add(out.week, b);
      add(out.daily[day], b);
      const proj = (out.projects[cwdKey] ??= { cwd, today: emptyTotals(), week: emptyTotals() });
      add(proj.week, b);
      add((out.models[model] ??= emptyTotals()), b);
      if (day === today) { add(out.today, b); add(proj.today, b); }
    }
  }
  out.daily = days.map((d) => ({ day: d, ...out.daily[d] }));
  return out;
}

const netError = (err) => (err?.cause?.code === "SELF_SIGNED_CERT_IN_CHAIN" ? "tls" : "network");
const exists = (...parts) => fs.existsSync(path.join(HOME, ...parts));
const minutesLabel = (m) => (m == null ? null : m === 300 ? "5h" : m === 10080 ? "week" : `${m}m`);
const systemLocale = () => {
  let intl = "";
  try { intl = Intl.DateTimeFormat().resolvedOptions().locale; } catch {}
  const env = process.env.LC_ALL || process.env.LC_MESSAGES || process.env.LANG || "";
  return process.platform === "win32" ? intl || env : env.replace(/^(C|POSIX)(..*)?$/, "") || intl;
};
const toMs = (x) => {
  if (x == null || x === "") return null;
  if (typeof x === "number" || /^\d+$/.test(x)) { const n = Number(x); return n < 1e12 ? n * 1000 : n; }
  return Date.parse(x) || null;
};

async function cachedLimits(cache, name, fetcher) {
  const cached = cache.limits[name];
  if (!force && cached && "bars" in cached && Date.now() - cached.fetchedAt < LIMITS_TTL) return cached;
  const result = { fetchedAt: Date.now(), plan: null, error: null, bars: null, ...(await fetcher()) };
  if (result.error && cached?.bars && result.error !== "no-login") {
    result.bars = cached.bars;
    result.stale = true;
  }
  cache.limits[name] = result;
  return result;
}

async function claudeLimits() {
  let creds;
  try { creds = JSON.parse(fs.readFileSync(path.join(HOME, ".claude", ".credentials.json"), "utf8")).claudeAiOauth; } catch {}
  const plan = creds?.subscriptionType ?? null;
  if (!creds?.accessToken) return { plan, error: "no-login" };
  if (creds.expiresAt && creds.expiresAt < Date.now()) return { plan, error: "expired" };
  try {
    const r = await fetch("https://api.anthropic.com/api/oauth/usage", {
      headers: { Authorization: `Bearer ${creds.accessToken}`, "anthropic-beta": "oauth-2025-04-20" },
      signal: AbortSignal.timeout(10000),
    });
    if (r.status === 401) return { plan, error: "expired" };
    if (!r.ok) return { plan, error: `http-${r.status}` };
    const j = await r.json();
    const win = (label, w) => (w && typeof w.utilization === "number" ? { label, percent: w.utilization, resetsAt: Date.parse(w.resets_at) || null } : null);
    return { plan, bars: [win("5h", j.five_hour), win("week", j.seven_day)].filter(Boolean) };
  } catch (err) {
    return { plan, error: netError(err) };
  }
}

function codexLimits(entries) {
  let best = null;
  for (const e of entries) if (e.limits && (!best || e.limits.at > best.at)) best = e.limits;
  if (!best) return null;
  const win = (fallback, w) => {
    if (!w || typeof w.used_percent !== "number") return null;
    const resetsAt = w.resets_at ? w.resets_at * 1000 : w.resets_in_seconds != null ? best.at + w.resets_in_seconds * 1000 : null;
    return { label: minutesLabel(w.window_minutes) ?? fallback, percent: w.used_percent, resetsAt };
  };
  return { plan: best.plan, observedAt: best.at, bars: [win("5h", best.primary), win("week", best.secondary)].filter(Boolean) };
}

let sqlite;
async function openDb(file) {
  if (sqlite === undefined) {
    process.removeAllListeners("warning");
    try { sqlite = await import("node:sqlite"); } catch { sqlite = null; }
  }
  if (!sqlite || !fs.existsSync(file)) return null;
  try { return new sqlite.DatabaseSync(file, { readOnly: true }); } catch { return null; }
}

async function opencodeUsage(cutoff) {
  const file = path.join(process.env.XDG_DATA_HOME || path.join(HOME, ".local", "share"), "opencode", "opencode.db");
  const entry = { buckets: {} };
  const db = await openDb(file);
  if (!db) return { available: fs.existsSync(file), entries: [entry] };
  try {
    const rows = db.prepare("select time_created t, data from message where time_created >= ? and json_extract(data, '$.role') = 'assistant'").all(cutoff);
    for (const { t, data } of rows) {
      let m;
      try { m = JSON.parse(data); } catch { continue; }
      const tk = m.tokens ?? {};
      const total = (tk.input ?? 0) + (tk.output ?? 0) + (tk.reasoning ?? 0) + (tk.cache?.read ?? 0) + (tk.cache?.write ?? 0);
      if (!total && !m.cost) continue;
      addBucket(entry.buckets, m.time?.created ?? t, m.path?.cwd, m.modelID, [
        tk.input ?? 0, (tk.output ?? 0) + (tk.reasoning ?? 0), tk.cache?.write ?? 0, tk.cache?.read ?? 0, m.cost ?? 0, 1, 0,
      ]);
    }
  } catch {} finally { db.close(); }
  return { available: true, entries: [entry] };
}

function varint(b, i) {
  let r = 0, s = 1;
  for (;;) {
    if (i >= b.length) throw new Error("eof");
    const x = b[i++];
    r += (x & 0x7f) * s;
    if (!(x & 0x80)) return [r, i];
    s *= 128;
  }
}

function pbFields(b) {
  const out = [];
  let i = 0;
  while (i < b.length) {
    let tag, v;
    [tag, i] = varint(b, i);
    const f = Math.floor(tag / 8), w = tag & 7;
    if (w === 0) { [v, i] = varint(b, i); out.push([f, v]); }
    else if (w === 1) { out.push([f, b.subarray(i, i + 8)]); i += 8; }
    else if (w === 5) { out.push([f, b.readFloatLE(i)]); i += 4; }
    else if (w === 2) { let l; [l, i] = varint(b, i); out.push([f, b.subarray(i, i + l)]); i += l; }
    else throw new Error("wire");
  }
  return out;
}
const pbGet = (b, f) => pbFields(b).find(([k]) => k === f)?.[1];
const pbAll = (b, f) => pbFields(b).filter(([k]) => k === f).map(([, v]) => v);

async function antigravityUsage() {
  const available = exists(".gemini", "antigravity") || exists(".gemini", "antigravity-ide");
  const file = ["Antigravity IDE", "Antigravity"].map(vscdb).find((f) => fs.existsSync(f));
  if (!file) return { available, limits: null };
  const db = await openDb(file);
  if (!db) return { available: true, limits: null };
  try {
    const raw = db.prepare("select value from ItemTable where key = 'antigravityUnifiedStateSync.userStatus'").get()?.value;
    if (!raw) return { available: true, limits: { error: "no-login" } };
    const outer = Buffer.from(String(raw).trim(), "base64");
    const status = Buffer.from(pbGet(pbGet(pbGet(outer, 1), 2), 1).toString("utf8"), "base64");
    const tier = pbGet(status, 36);
    const plan = tier ? String(pbGet(tier, 2) ?? pbGet(tier, 1) ?? "") || null : null;
    const groups = new Map();
    for (const model of pbAll(pbGet(status, 33) ?? Buffer.alloc(0), 1)) {
      const label = String(pbGet(model, 1) ?? "");
      const quota = pbGet(model, 15);
      if (!label || !quota) continue;
      const fraction = pbGet(quota, 1);
      if (typeof fraction !== "number") continue;
      const reset = pbGet(quota, 2);
      const resetsAt = reset ? (pbGet(reset, 1) ?? 0) * 1000 || null : null;
      const group = /^gemini/i.test(label) ? "gemini" : "other";
      const g = groups.get(group);
      if (!g || fraction < g.fraction) groups.set(group, { fraction, resetsAt });
    }
    const bars = [...groups].map(([label, g]) => ({ label, percent: (1 - g.fraction) * 100, resetsAt: g.resetsAt }));
    return { available: true, limits: { plan, bars, observedAt: fs.statSync(file).mtimeMs, snapshot: true } };
  } catch {
    return { available: true, limits: { error: "format" } };
  } finally { db.close(); }
}

async function kimiLimits() {
  const home = process.env.KIMI_CODE_HOME || path.join(HOME, ".kimi-code");
  let creds;
  try { creds = JSON.parse(fs.readFileSync(path.join(home, "credentials", "kimi-code.json"), "utf8")); } catch {}
  if (!creds?.access_token) return { error: "no-login" };
  if (creds.expires_at && creds.expires_at * 1000 < Date.now()) return { error: "expired" };
  try {
    const r = await fetch("https://api.kimi.com/coding/v1/usages", {
      headers: { Authorization: `Bearer ${creds.access_token}` },
      signal: AbortSignal.timeout(10000),
    });
    if (r.status === 401) return { error: "expired" };
    if (!r.ok) return { error: `http-${r.status}` };
    const j = await r.json();
    const num = (x) => (x == null || x === "" ? null : Number(x));
    const win = (label, d) => {
      const limit = num(d?.limit);
      const remaining = num(d?.remaining);
      const used = num(d?.used) ?? (limit != null && remaining != null ? limit - remaining : null);
      if (!limit || used == null) return null;
      return { label, percent: (used / limit) * 100, resetsAt: toMs(d.resetTime ?? d.reset_time ?? d.resetAt ?? d.reset_at) };
    };
    const unit = { MINUTE: 1, HOUR: 60, DAY: 1440 };
    const bars = (j.limits ?? []).map((l) => {
      const w = l.window ?? {};
      const mult = Object.entries(unit).find(([k]) => String(w.timeUnit ?? "").toUpperCase().includes(k))?.[1];
      return win(minutesLabel(w.duration != null && mult ? w.duration * mult : null) ?? "limit", l.detail ?? l);
    });
    bars.push(win("week", j.usage));
    return { bars: bars.filter(Boolean) };
  } catch (err) {
    return { error: netError(err) };
  }
}

async function cursorLimits(month) {
  const db = await openDb(vscdb("Cursor"));
  if (!db) return { error: "no-login" };
  let token, plan;
  try {
    const get = (k) => db.prepare("select value from ItemTable where key = ?").get(k)?.value;
    token = get("cursorAuth/accessToken");
    plan = get("cursorAuth/stripeMembershipType") ?? null;
  } finally { db.close(); }
  if (!token) return { plan, error: "no-login" };
  token = String(token);
  try {
    const exp = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8")).exp;
    if (exp && exp * 1000 < Date.now()) return { plan, error: "expired" };
  } catch {}
  try {
    const r = await fetch("https://api2.cursor.sh/auth/usage", { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10000) });
    if (r.status === 401) return { plan, error: "expired" };
    if (!r.ok) return { plan, error: `http-${r.status}` };
    const j = await r.json();
    const start = Date.parse(j.startOfMonth) || null;
    const resetsAt = start ? new Date(start).setMonth(new Date(start).getMonth() + 1) : null;
    let requests = 0;
    const bars = [];
    for (const [model, u] of Object.entries(j)) {
      if (!u || typeof u !== "object") continue;
      requests += u.numRequests ?? 0;
      if (u.maxRequestUsage) bars.push({ label: "month", percent: ((u.numRequests ?? 0) / u.maxRequestUsage) * 100, resetsAt, model });
    }
    month.requests = requests;
    month.since = start;
    return { plan, bars };
  } catch (err) {
    return { plan, error: netError(err) };
  }
}

const readJson = (...parts) => {
  try { return JSON.parse(fs.readFileSync(path.join(...parts), "utf8")); } catch { return null; }
};

async function vscdbHas(dir, keys) {
  const db = await openDb(vscdb(dir));
  if (!db) return false;
  try {
    return keys.some((k) => String(db.prepare("select value from ItemTable where key = ?").get(k)?.value ?? "").length > 2);
  } catch { return false; } finally { db.close(); }
}

async function logins() {
  const claude = readJson(HOME, ".claude", ".credentials.json")?.claudeAiOauth;
  const codex = readJson(process.env.CODEX_HOME || path.join(HOME, ".codex"), "auth.json");
  const opencode = readJson(process.env.XDG_DATA_HOME || path.join(HOME, ".local", "share"), "opencode", "auth.json");
  const kimi = readJson(process.env.KIMI_CODE_HOME || path.join(HOME, ".kimi-code"), "credentials", "kimi-code.json");
  const copilot = readJson(HOME, ".copilot", "config.json");
  const [antigravity, cursor] = await Promise.all([
    Promise.all([vscdbHas("Antigravity IDE", ["antigravityUnifiedStateSync.oauthToken", "antigravityUnifiedStateSync.userStatus"]), vscdbHas("Antigravity", ["antigravityUnifiedStateSync.oauthToken"])]).then((r) => r.some(Boolean)),
    vscdbHas("Cursor", ["cursorAuth/accessToken", "cursorAuth/refreshToken"]),
  ]);
  return {
    claude: Boolean(claude?.accessToken || claude?.refreshToken),
    codex: Boolean(codex?.tokens?.refresh_token || codex?.tokens?.access_token || codex?.OPENAI_API_KEY),
    opencode: Boolean(opencode && Object.keys(opencode).length),
    antigravity,
    kimi: Boolean(kimi?.refresh_token || kimi?.access_token),
    cursor,
    copilot: Boolean(copilot?.logged_in_users?.length || copilot?.last_logged_in_user),
  };
}

function herdrSeen() {
  const j = readJson(LOCAL_DATA, "herdr-core", "default", "terminals.json");
  const names = new Set();
  for (const t of Object.values(j?.terminals ?? {})) {
    for (const s of [t.app, t.foreground?.name, t.argv?.[0], t.foreground?.argv?.[0]]) {
      if (typeof s === "string" && s) names.add(path.basename(s.replace(/\\/g, "/")).replace(/\.(exe|cmd|ps1|bat)$/i, "").toLowerCase());
    }
  }
  return [...names];
}

async function main() {
  const now = Date.now();
  const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 7 }, (_, i) => dayKey(midnight.getTime() - (6 - i) * DAY + 3600000));
  const cutoff = midnight.getTime() - 6 * DAY - 3600000;
  const cache = loadCache();

  const claudeRoot = path.join(HOME, ".claude", "projects");
  const claudeFiles = walk(claudeRoot, (n) => n.endsWith(".jsonl"));
  const claudeEntries = scanAgent(cache, "claude", claudeFiles, cutoff, scanClaudeFile);

  const codexHome = process.env.CODEX_HOME || path.join(HOME, ".codex");
  const codexFiles = walk(path.join(codexHome, "sessions"), (n) => n.endsWith(".jsonl") || n.endsWith(".jsonl.zst"));
  const codexEntries = scanAgent(cache, "codex", codexFiles, cutoff, (f, s, _p, c) => scanCodexFile(f, s, c));

  const cursorInstalled = exists(".cursor") || fs.existsSync(path.join(APP_SUPPORT, "Cursor"));
  const kimiInstalled = exists(".kimi-code") || exists(".kimi");
  const month = {};
  const [loggedIn, opencode, antigravity, claudeL, kimiL, cursorL] = await Promise.all([
    logins(),
    opencodeUsage(cutoff),
    antigravityUsage(),
    cachedLimits(cache, "claude", claudeLimits),
    kimiInstalled ? cachedLimits(cache, "kimi", kimiLimits) : null,
    cursorInstalled ? cachedLimits(cache, "cursor", () => cursorLimits(month)) : null,
  ]);
  if (cursorL && month.requests == null && cache.limits.cursor?.month) Object.assign(month, cache.limits.cursor.month);
  if (cursorL && month.requests != null) cursorL.month = month;

  const none = (available, limits = null) => ({ available, unit: null, ...aggregate([], days), limits });
  const agents = {
    claude: { available: fs.existsSync(claudeRoot), unit: "usd", ...aggregate(claudeEntries, days), limits: claudeL },
    codex: { available: fs.existsSync(codexHome), unit: "tokens", ...aggregate(codexEntries, days), limits: codexLimits(codexEntries) },
    opencode: { available: opencode.available, unit: "usd", ...aggregate(opencode.entries, days), limits: null },
    antigravity: none(antigravity.available, antigravity.limits),
    kimi: none(kimiInstalled, kimiL),
    cursor: { ...none(cursorInstalled, cursorL), unit: cursorL?.month ? "requests" : null, month: cursorL?.month ?? null },
    copilot: none(exists(".copilot")),
  };

  for (const [key, a] of Object.entries(agents)) a.loggedIn = Boolean(loggedIn[key]);

  try { saveCache(cache); } catch {}
  process.stdout.write(JSON.stringify({ at: now, days, locale: systemLocale(), agents, herdrSeen: herdrSeen() }));
}

main().catch((err) => {
  process.stdout.write(JSON.stringify({ error: String(err?.stack ?? err) }));
  process.exitCode = 1;
});
