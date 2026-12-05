# Operational design and limitations

- Profile/challenge reads also open the account event stream to maintain BOT presence while the client runs. The event body is deliberately discarded: explicit REST reads supply challenge/game lists. Reopen on the next profile/challenge read after disconnect; no background acceptance.
- One in-flight tool call per MCP process; one persistent game NDJSON stream, opened on demand. Reconnect on a later state read after disconnect. A streaming connection may coexist with a move POST; non-streaming requests are serialized. Idle watchdog 45 seconds, initial stream timeout 12 seconds, normal request timeout 12 seconds.
- HTTP 429 pauses new API calls for at least 60 seconds. No automatic POST retries. A failed or ambiguous move invalidates the stream; read the current position before deciding again.
- Fixed HTTPS origin and no redirects. Token only in Authorization, never tool inputs/output. Verify BOT title before authenticated operations. Do not expose chat, messages, arbitrary URLs, account conversion, arbitrary API calls or analysis. Treat opponent IDs as data.
- Standard chess from startpos only. Casual challenges initially; no automatic accepts, no engine, no matchmaking, no tournaments. One active game supported operationally. The service cannot think or play without its MCP client. Clock values are snapshots, not locally extrapolated live clocks.
- No database; Lichess is authoritative. A crash or client restart loses local stream state, not remote game history. Discover active games and reopen the game stream. No shared coordination across processes.
- Manual live validation remains required: verify bot identity, create/accept a casual game, play legal moves, observe opponent reply and terminal result, test reconnect. Do not enable rated play until validated and explicitly approved.

- v0.2.0: compact/full views, single-candidate read-only preview and optional wait after confirmed move. Attack maps are geometric, material is not an evaluation; no search or engine. Prefer 30+20.
