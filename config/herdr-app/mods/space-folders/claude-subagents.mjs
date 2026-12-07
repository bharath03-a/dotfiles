import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const projectsDir = path.join(os.homedir(), ".claude", "projects");
const cutoffMs = Date.now() - 3 * 60 * 60 * 1000;
const out = {};

if (fs.existsSync(projectsDir)) {
  for (const proj of fs.readdirSync(projectsDir)) {
    const projPath = path.join(projectsDir, proj);
    let stat;
    try { stat = fs.statSync(projPath); } catch { continue; }
    if (!stat.isDirectory() || stat.mtimeMs < cutoffMs) continue;

    for (const sess of fs.readdirSync(projPath)) {
      const subDir = path.join(projPath, sess, "subagents");
      let subStat;
      try { subStat = fs.statSync(subDir); } catch { continue; }
      if (!subStat.isDirectory() || subStat.mtimeMs < cutoffMs) continue;

      for (const file of fs.readdirSync(subDir)) {
        if (!file.endsWith(".meta.json")) continue;
        const full = path.join(subDir, file);
        try {
          const fst = fs.statSync(full);
          if (fst.mtimeMs < cutoffMs) continue;
          const meta = JSON.parse(fs.readFileSync(full, "utf8"));
          if (meta.finished === true) continue;

          const jsonl = full.replace(/\.meta\.json$/, ".jsonl");
          let lastMtime = fst.mtimeMs;
          try { lastMtime = Math.max(lastMtime, fs.statSync(jsonl).mtimeMs); } catch {}

          const item = {
            id: file.replace(/\.meta\.json$/, ""),
            description: meta.description || meta.agentType || "Subagent",
            agentType: meta.agentType || "subagent",
            model: meta.pickedEffortModel || meta.model || null,
            status: "working",
            mtimeMs: lastMtime,
          };
          (out[proj] ||= []).push(item);
        } catch {}
      }
    }
  }
}

for (const key of Object.keys(out)) {
  out[key].sort((a, b) => b.mtimeMs - a.mtimeMs);
  out[key] = out[key].slice(0, 6);
}

process.stdout.write(JSON.stringify(out));
