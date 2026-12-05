# Changelog

## 0.3.1

- Clarify the current-ply contract in tool schemas, documentation and Hermes skill.
- Report supplied and current ply on rejected stale moves; share validation between preview and submission.
- Cover opening off-by-one errors and ensure rejected moves never reach the API.

## 0.3.0

- Add estimated clock countdown and advisory per-turn thinking budget.
- Verify and persist completed game results with optional client-reported model metrics.
- Improve stream reconciliation and add reconnect, clock and result tests.
- Bundle Hermes skill and configure CI-gated GitHub releases.

## 0.2.0

- Add compact chess context, exact candidate-move preview and combined move/wait.
- Prefer 30+20 by default and add regression tests from the first real BOT game.

## 0.1.0

- Initial local stdio MCP server with 12 focused Bot API tools, standard-chess validation, stream synchronization, tests and Hermes integration instructions.
