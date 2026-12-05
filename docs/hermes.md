# Hermes integration

Not installed automatically. After approval, add a local stdio server to the Hermes configuration on the host running Hermes. Use the actual absolute node executable and repository path (do not rely on a shell or nvm being loaded).

```yaml
mcp_servers:
  lichess:
    command: /absolute/path/to/node
    args:
      - /absolute/path/to/lichess-bot-mcp/src/index.js
    env:
      LICHESS_TOKEN: "${LICHESS_TOKEN}"
```

Keep the token in Hermes's protected environment or supported secret source, never in YAML or Git. If Hermes runs on another host, deploy the repository there or explicitly approve a remote transport; this repository does not expose HTTP.

Validate with the Hermes MCP tools listing and a read-only get_profile call before accepting a casual game. One active operator/process per BOT account; do not run concurrent independent agents with the same token.

Reference: https://hermes-agent.nousresearch.com/docs/reference/mcp-config-reference

## Optional skill

From the repository root, copy the bundled `skills/lichess/` directory into the active Hermes profile's `skills/` directory, after checking that an existing skill will not be overwritten. Verify with:

```sh
hermes skills list --source local --enabled-only
hermes mcp test lichess
```

Start a new session or load the skill explicitly with `/lichess`. Reload MCP only between games. Use a dedicated chess session and a model reasoning setting that can respect the clock; the skill cannot change inference settings or preempt an ongoing model call.
