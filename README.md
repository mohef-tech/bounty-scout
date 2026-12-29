# Bounty Scout

A personal agent built for Fly.io Hack-mas. It lives on a Sprite, scans public
GitHub issues labeled `bounty`, scores them against the owner's profile
(TypeScript/Next.js, REST APIs, SQL, ERP/POS), and drafts proposals into a
human approval queue.

**The agent never submits anything itself.** No comments, no PRs, no posts.
The human reviews the queue and decides. Agents can earn their keep without
holding the keys or the wallet.

## Run

```sh
npm test
npm run scout   # writes data/queue.json
npm start       # approval queue UI on :8080
```

Zero dependencies, Node >= 18. On a Sprite, GitHub access goes through the
Sprites GitHub connector gateway, so credentials never enter the Sprite.
Locally it works unauthenticated against the public GitHub search API
(`GITHUB_TOKEN` optional, read-only).

## How scoring works

Transparent rules, no black box: USD reward in the title, skill matches,
out-of-profile penalties, maintainer recency, and competition (comment count).
Every queue item lists its reasons and a draft proposal marked "not sent".
