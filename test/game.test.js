import test from "node:test";
import assert from "node:assert/strict";
import { position, validateMove, StalePositionError } from "../src/game.js";
const full = {
  id: "abcdefgh",
  variant: { key: "standard" },
  initialFen: "startpos",
  white: { id: "bot" },
  black: { id: "other" },
};
const state = (moves = "") => ({
  moves,
  status: "started",
  wtime: 900000,
  btime: 900000,
});
test("initial board and turn, legal move validation", () => {
  const p = position(full, state(), "bot");
  assert.equal(p.legal_moves.length, 20);
  assert.equal(p.ply, 0);
  validateMove(p, "e2e4", 0);
  assert.throws(() => validateMove(p, "e2e5", 0), /Illegal/);
  assert.throws(() => validateMove(p, "e2e4", 1), /Stale/);
});
test("expected ply is the existing half-move count, not the next move", () => {
  const p = position(full, state("e2e4"), "other");
  assert.equal(p.ply, 1);
  validateMove(p, "e7e5", 1);
  for (const received of [0, 2]) {
    assert.throws(() => validateMove(p, "e7e5", received), {
      name: "StalePositionError",
      message: new RegExp(`received expected_ply=${received}, current ply=1`),
    });
  }
  assert.throws(
    () => validateMove(position(full, state(), "bot"), "e2e4", 1),
    StalePositionError,
  );
});
test("opponent turn and replay", () => {
  const p = position(full, state("e2e4"), "bot");
  assert.equal(p.turn, "black");
  assert.equal(p.my_turn, false);
  assert.equal(p.legal_moves.length, 0);
  assert.throws(() => validateMove(p, "e7e5", 1));
});
test("reject unsupported variants, positions, accounts and corrupt history", () => {
  assert.throws(() =>
    position({ ...full, variant: { key: "atomic" } }, state(), "bot"),
  );
  assert.throws(() =>
    position({ ...full, initialFen: "other" }, state(), "bot"),
  );
  assert.throws(() => position(full, state(), "stranger"));
  assert.throws(() => position(full, state("e2e5"), "bot"));
});
test("terminal game has no legal moves", () => {
  const p = position(
    full,
    { ...state("f2f3 e7e5 g2g4 d8h4"), status: "mate", winner: "black" },
    "bot",
  );
  assert.equal(p.winner, "black");
  assert.equal(p.my_turn, false);
});
