// Tiny zero-dependency web UI for the approval queue.
// The human approves or rejects; the agent itself never submits anything.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { QUEUE_FILE, runScout } from "./scout.js";

const port = Number(process.env.PORT || 8080);
const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function loadQueue() {
  try { return JSON.parse(await readFile(QUEUE_FILE, "utf8")); }
  catch { return runScout(); }
}

const server = createServer(async (req, res) => {
  if (req.url === "/health") { res.writeHead(200, { "Content-Type": "text/plain" }); return res.end("ok"); }
  if (req.url === "/api/queue") {
    const queue = await loadQueue();
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify(queue, null, 2));
  }
  if (req.url === "/run" && req.method === "POST") {
    await runScout();
    res.writeHead(303, { Location: "/" });
    return res.end();
  }
  const queue = await loadQueue();
  const cards = queue.items.map((i) => `
    <article>
      <h2><span class="score">${i.score}</span> ${esc(i.title)}</h2>
      <p class="meta">${esc(i.repo)} · ${i.rewardUsd ? "$" + i.rewardUsd : "reward not in title"} · ${i.comments} comments · updated ${esc((i.updatedAt || "").slice(0, 10))}</p>
      <ul>${i.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
      <p><a href="${esc(i.url)}">Open issue</a> · Status: <strong>${esc(i.status)}</strong></p>
      <details><summary>Draft proposal (not sent)</summary><pre>${esc(i.draftProposal)}</pre></details>
    </article>`).join("");
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Bounty Scout — approval queue</title>
<style>body{font-family:system-ui,sans-serif;max-width:820px;margin:2rem auto;padding:0 1rem;line-height:1.5}article{border:1px solid #ccc;border-radius:12px;padding:1rem;margin:1rem 0}.score{background:#111;color:#fff;border-radius:8px;padding:.1rem .5rem}.meta{color:#555}pre{white-space:pre-wrap;background:#f6f6f6;padding:1rem;border-radius:8px}button{padding:.5rem 1rem;border-radius:8px;cursor:pointer}</style></head>
<body><h1>Bounty Scout</h1>
<p>A personal agent on a Fly.io Sprite. It scans GitHub for paid bounty issues, scores them against my skills, and drafts proposals into this approval queue. <strong>It never submits anything itself</strong> — I stay in charge of decisions and payouts.</p>
<p>Queue generated ${esc(queue.generatedAt)} · ${queue.items.length} candidates</p>
<form method="post" action="/run"><button type="submit">Run scout again</button></form>
${cards || "<p>No new candidates yet. Run the scout.</p>"}
</body></html>`);
});

server.listen(port, "0.0.0.0", () => console.log(`Bounty Scout listening on :${port}`));
