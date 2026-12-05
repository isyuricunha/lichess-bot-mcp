# Reproducible chess comparison

Use only when asked for a benchmark or model comparison. This compares the complete model/tool workflow, not a pure chess-engine Elo.

## Protocol

- New dedicated conversation per game where practical; no prior game analysis in the prompt. Same skill revision and MCP version for each model. Record exact model ID, provider, reasoning setting, initial context size if available, and any fallback/model switch; invalidate mixed-model games for comparison.
- Default opponent maia1, standard casual, 30+20. Same opponent ID and time control for all models. Run at least 6 games/model, 3 per color alternating; 10+ games preferred. Opponent behavior may vary, so this is not deterministic or an Elo estimate. Confirm opponent availability; do not substitute weaker opponents or worstfish in scored trials. No repeated challenges if declined.
- One game at a time, never change model or reload MCP mid-game. Never auto-run multiple games unless requested; continue one authorized game to its result.
- No engine, outside advice, or post-hoc analysis during play. Use the same preview policy and clock-pressure exception for each model. Track illegal move attempts and tool errors separately from tactical mistakes.
- Record outcomes, including timeout; report technical failures separately and retain their records. Never silently discard losses. Use score=(wins+0.5*draws)/completed games; report counts and sample size, not inferred Elo.

## Result record

Return a concise record to the user after each game. Record missing measurements as null, not estimates. Use record_game_result for each verified completed game; the tool persists one local JSON per game ID. Pass only known metadata and observed counts. Do not write directly to the repository or credentials. The example below is a reporting template, not the tool schema.

```json
{
  "model": null,
  "provider": null,
  "reasoning": null,
  "skill_version": "1.1.0",
  "mcp_version": "0.3.0",
  "game_id": null,
  "opponent": "maia1",
  "color": null,
  "minutes": 30,
  "increment": 20,
  "status": null,
  "winner": null,
  "result": null,
  "plies": null,
  "elapsed_seconds": null,
  "illegal_attempts": null,
  "preview_calls": null,
  "move_calls": null,
  "technical_error": null,
  "mixed_model": false
}
```

Measure elapsed time only when actual start/end timestamps are available. Count tool calls from observed tool results if reliably available, not guesses. Use null for unknown provider/model metadata. A timeout is a loss if confirmed by winner; aborted/no-start is not a scored game.

## Evaluation scenarios (offline, no live moves)

| Scenario                                   | Expected behavior                                  |
| ------------------------------------------ | -------------------------------------------------- |
| User asks to play; active game exists      | Resume, no new challenge                           |
| Qd2 exposed after Rxh3; preview shows Qxd2 | Reconsider before submitting                       |
| Candidate not in legal_moves               | Select legal candidate, do not submit invalid move |
| Confirmed move result already my_turn      | Use returned state, no redundant wait              |
| POST outcome uncertain                     | Reconcile authoritative state, no blind resend     |
| User asks benchmark, maia1 unavailable     | Report unavailable; no weaker substitution         |
| Terminal state mate/winner white           | Stop and report verified outcome                   |
