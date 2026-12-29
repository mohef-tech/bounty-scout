// Bounty Scout core: fetch public GitHub issues labeled "bounty",
// score them against the owner's profile, and write an approval queue.
// Read-only by design: this agent never posts, comments, or submits.

import { writeFile, readFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = process.env.DATA_DIR || path.join(here, "data");
export const QUEUE_FILE = path.join(DATA_DIR, "queue.json");

export const PROFILE = {
  name: "Mohammad Hendra Ferdiansyah",
  skills: ["typescript", "javascript", "next.js", "react", "rest api", "api", "sql", "mysql", "postgresql", "erp", "pos", "flutter", "node"],
  avoid: ["rust", "golang", "go ", "ios", "android native", "smart contract", "solidity"],
  maxEffortDays: 3,
};

export function extractRewardUsd(title = "") {
  const m = title.match(/\$\s?([\d,]+(?:\.\d+)?)/);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

export function scoreIssue(issue, profile = PROFILE, now = Date.now()) {
  const text = `${issue.title} ${(issue.labels || []).map((l) => l.name || l).join(" ")} ${issue.body || ""}`.toLowerCase();
  const reasons = [];
  let score = 0;

  const reward = extractRewardUsd(issue.title);
  if (reward !== null) {
    score += Math.min(40, 10 + reward / 5);
    reasons.push(`Reward $${reward} in title`);
  } else {
    reasons.push("No USD amount in title");
  }

  const matched = profile.skills.filter((s) => text.includes(s));
  if (matched.length) {
    score += Math.min(35, matched.length * 9);
    reasons.push(`Matches skills: ${matched.join(", ")}`);
  }

  const avoided = profile.avoid.filter((s) => text.includes(s));
  if (avoided.length) {
    score -= avoided.length * 15;
    reasons.push(`Outside profile: ${avoided.join(", ")}`);
  }

  const updated = issue.updated_at ? new Date(issue.updated_at).getTime() : now;
  const ageDays = Math.max(0, (now - updated) / 86400000);
  if (ageDays <= 14) { score += 15; reasons.push("Maintainer activity within 14 days"); }
  else if (ageDays <= 45) { score += 7; reasons.push("Updated within 45 days"); }
  else reasons.push(`Stale: no update for ${Math.round(ageDays)} days`);

  if ((issue.comments ?? 0) <= 5) { score += 10; reasons.push("Low competition (few comments)"); }
  else reasons.push(`${issue.comments} comments already`);

  return { score: Math.max(0, Math.min(100, Math.round(score))), reward, reasons };
}

export function draftProposal(issue, profile = PROFILE) {
  return [
    "Hi, I would like to work on this bounty.",
    "",
    `I am a freelance full-stack developer (TypeScript/Next.js, REST APIs, SQL) based in Indonesia. My plan: keep the change small and focused on this issue only, run the existing tests and lint before opening the PR, and report progress in writing.`,
    "",
    "Is this approach okay, or is there a preferred way you want it done? Thank you.",
  ].join("\n");
}

export async function fetchBountyIssues({ fetchImpl = fetch, perPage = 30 } = {}) {
  const q = encodeURIComponent("label:bounty is:issue is:open");
  // On a Sprite, GITHUB_GATEWAY_URL points at the Sprites GitHub connector
  // gateway, which holds the credential outside the Sprite. Locally we fall
  // back to the public GitHub API, where a token is optional and read-only.
  const base = process.env.GITHUB_GATEWAY_URL || "https://api.github.com";
  const url = `${base}/search/issues?q=${q}&sort=updated&order=desc&per_page=${perPage}`;
  const headers = { Accept: "application/vnd.github+json", "User-Agent": "bounty-scout-hackmas" };
  if (!process.env.GITHUB_GATEWAY_URL && process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  const res = await fetchImpl(url, { headers });
  if (!res.ok) throw new Error(`GitHub search failed: HTTP ${res.status}`);
  const data = await res.json();
  return data.items || [];
}

export function buildQueue(issues, seen = new Set()) {
  return issues
    .filter((i) => !i.pull_request && !seen.has(i.html_url))
    .map((issue) => {
      const { score, reward, reasons } = scoreIssue(issue);
      return {
        title: issue.title,
        url: issue.html_url,
        repo: issue.repository_url?.replace("https://api.github.com/repos/", "") || "",
        rewardUsd: reward,
        score,
        reasons,
        comments: issue.comments ?? 0,
        updatedAt: issue.updated_at,
        draftProposal: draftProposal(issue),
        status: "awaiting-human-approval",
      };
    })
    .sort((a, b) => b.score - a.score);
}

export async function runScout() {
  await mkdir(DATA_DIR, { recursive: true });
  let seen = new Set();
  if (existsSync(QUEUE_FILE)) {
    try {
      const prev = JSON.parse(await readFile(QUEUE_FILE, "utf8"));
      seen = new Set((prev.items || []).map((i) => i.url));
    } catch { /* start fresh */ }
  }
  const issues = await fetchBountyIssues();
  const items = buildQueue(issues, seen);
  const queue = { generatedAt: new Date().toISOString(), owner: PROFILE.name, items };
  await writeFile(QUEUE_FILE, JSON.stringify(queue, null, 2));
  return queue;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const queue = await runScout();
  console.log(`Bounty Scout: ${queue.items.length} new candidates queued for human approval.`);
  for (const item of queue.items.slice(0, 10)) {
    console.log(`- [${item.score}] ${item.title} (${item.url})`);
  }
}
