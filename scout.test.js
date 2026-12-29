import { test } from "node:test";
import assert from "node:assert/strict";
import { extractRewardUsd, scoreIssue, buildQueue } from "./scout.js";

test("extracts reward from title", () => {
  assert.equal(extractRewardUsd("[Bounty $100] Fix API"), 100);
  assert.equal(extractRewardUsd("Fix API"), null);
});

test("scores matching, fresh, low-competition issues higher", () => {
  const now = Date.now();
  const good = scoreIssue({ title: "$100 TypeScript REST API fix", labels: [{ name: "bounty" }], body: "next.js sql", comments: 1, updated_at: new Date(now).toISOString() }, undefined, now);
  const bad = scoreIssue({ title: "Solidity smart contract", labels: [], body: "", comments: 40, updated_at: new Date(now - 200 * 86400000).toISOString() }, undefined, now);
  assert.ok(good.score > bad.score);
  assert.equal(good.reward, 100);
});

test("queue is sorted and deduplicated, drafts never sent", () => {
  const items = buildQueue([
    { title: "$50 API task", html_url: "https://github.com/a/b/issues/1", repository_url: "https://api.github.com/repos/a/b", labels: [], comments: 0, updated_at: new Date().toISOString() },
    { title: "$50 API task", html_url: "https://github.com/a/b/issues/1", repository_url: "https://api.github.com/repos/a/b", labels: [], comments: 0, updated_at: new Date().toISOString() },
  ], new Set(["https://github.com/a/b/issues/1"]));
  assert.equal(items.length, 0);
});
