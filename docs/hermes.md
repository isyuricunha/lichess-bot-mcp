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
