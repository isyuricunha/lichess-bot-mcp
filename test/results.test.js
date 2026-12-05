import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readdir, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildResult, saveResult } from "../src/results.js";
const game = {
  id: "abcdefgh",
  variant: "standard",
  status: "outoftime",
  winner: "white",
  players: {
    white: { user: { id: "opponent" } },
    black: { user: { id: "bot" } },
  },
  clock: { initial: 900, increment: 10 },
  moves: "e4 e5 Nf3",
  createdAt: 1,
  lastMoveAt: 200,
};
test("timeout result verified, metadata marked client reported", () => {
  const r = buildResult(game, "abcdefgh", "bot", {
    model: "qwen4",
    preview_calls: 0,
  });
  assert.equal(r.result, "loss");
  assert.equal(r.color, "black");
  assert.equal(r.plies, 3);
  assert.equal(r.initial_seconds, 900);
  assert.equal(r.preview_calls, 0);
  assert.equal(r.metadata_source, "client_reported");
});
test("active, wrong owner, wrong game and variant rejected", () => {
  assert.throws(() =>
    buildResult({ ...game, status: "started" }, "abcdefgh", "bot"),
  );
  assert.throws(() => buildResult(game, "abcdefgh", "stranger"));
  assert.throws(() => buildResult(game, "bbbbbbbb", "bot"));
  assert.throws(() =>
    buildResult({ ...game, variant: "atomic" }, "abcdefgh", "bot"),
  );
});
test("atomic idempotent write with mode 0600, no leftover temp files", async () => {
  const dir = await mkdtemp(join(tmpdir(), "lichess-results-"));
  try {
    const r = buildResult(game, "abcdefgh", "bot");
    const pair = await Promise.all([
      saveResult(r, dir),
      saveResult({ ...r, model: "other" }, dir),
    ]);
    assert.equal(pair.filter((x) => x.saved).length, 1);
    assert.deepEqual(await readdir(dir), ["abcdefgh.json"]);
    assert.equal((await stat(join(dir, "abcdefgh.json"))).mode & 0o777, 0o600);
    assert.deepEqual(pair[0].record, pair[1].record);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
