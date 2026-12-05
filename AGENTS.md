<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## CrisisSense

- Keep hackathon repository work on the single main branch.
- Use synthetic examples and keep provider credentials in server-only configuration.
- Keep extracted facts traceable to their source. Leave unsupported or missing facts unknown.
- Require compatible location evidence before grouping reports. Plot only operator-confirmed catalog matches.
- Keep resource recommendations advisory. Route suspicious and provisional reports to operator review.
- Run the unit and browser tests when changing intake, grounding, merge decisions, or the review workflow.
