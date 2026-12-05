# Lichess Bot MCP

A focused, local stdio MCP server for playing standard chess through the official Lichess Bot API. No chess engine, analysis, opening database, browser automation or automatic decision maker. The client chooses every move.

## Requirements

Node.js 24 LTS, npm, and a dedicated Lichess BOT account. Never convert your personal account: BOT conversion is irreversible. Create a token for the bot with `bot:play`, `challenge:read` and `challenge:write`; store it outside the repository. No token is needed for tests.

```sh
npm ci
npm run verify
npm start
```

The server speaks JSON-RPC over stdin/stdout; launch from an MCP client rather than an interactive terminal. No listener or public port is opened.

## Tools

| Tool                                 | Purpose                                            |
| ------------------------------------ | -------------------------------------------------- |
| get_profile                          | BOT account and ratings                            |
| list_online_bots                     | Find bot opponents                                 |
| list_challenges                      | Incoming/outgoing challenges                       |
| create_challenge                     | Casual standard challenge                          |
| accept_challenge / decline_challenge | Handle challenges explicitly                       |
| get_active_games                     | Discover games                                     |
| get_game_state                       | FEN, ASCII board, clock snapshot, legal moves, ply |
| make_move                            | Validate and submit a UCI move at expected ply     |
| wait_for_turn                        | Bounded wait                                       |
| resign_game                          | Explicit resignation                               |
| get_game_history                     | Recent results                                     |

## Play workflow

1. Verify the dedicated BOT profile (also opens the incoming-event stream).
2. Challenge a consenting opponent or accept a supported challenge. Initial testing is casual only; minimum 10 minutes, recommended 15+10 or longer.
3. Get active games; read the selected game state.
4. Choose a legal UCI move using your own reasoning and send its expected ply. Wait for the opponent and repeat. Stop at a terminal status.
5. If a write outcome is uncertain, reconcile with a fresh read. Never blindly repeat a POST.

See [Hermes configuration](docs/hermes.md) and [operational notes](docs/operations.md).

## Verification

`npm run verify` runs syntax checks, unit tests, mocked HTTP/stream integration and a real local MCP stdio handshake. A live authenticated game requires a BOT token; these tests do not claim to verify live Lichess gameplay.

## Upstream references

- [Lichess API](https://lichess.org/api#tag/Bot)
- [API rate limits](https://lichess.org/page/api-tips)
- [Fair play](https://lichess.org/page/fair-play)
- [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk)
- [chess.js](https://github.com/jhlywa/chess.js)
