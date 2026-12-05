import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { position } from "../src/game.js";
import { describeBoard, present, preview } from "../src/context.js";
const full = {
  id: "abcdefgh",
  variant: { key: "standard" },
  initialFen: "startpos",
  white: { id: "bot" },
  black: { id: "other" },
};
const make = (moves) =>
  position(
    full,
    { moves, status: "started", wtime: 600000, btime: 600000 },
    "bot",
  );
const san =
  "e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 O-O Nc3 d6 h3 a6 Re1 b5 Bb3 Nd4 Nxd4 Bxd4 Be3 Bxe3 Rxe3 c5 a4 b4 Nd5 Nxd5 exd5 Qg5 Qd2 Bxh3";
const replay = () => {
  const b = new Chess();
  return san
    .split(" ")
    .map((s) => {
      const m = b.move(s);
      return m.from + m.to + (m.promotion ?? "");
    })
    .join(" ");
};
test("material accounting and piece locations at start", () => {
  const p = present(make(""));
  assert.equal(p.material.my_balance, 0);
  assert.equal(p.material.white, 39);
  assert.ok(p.pieces.white.includes("Qd1"));
  assert.equal(p.legal_moves.length, 20);
  assert.equal(p.board, undefined);
  assert.ok(present(make(""), "full").board);
});
test("real Ella game: Rxh3 opens queen capture Qxd2", () => {
  const p = make(replay());
  const before = present(p);
  assert.equal(before.material.my_balance, -1);
  assert.ok(!before.my_pieces_attacked.some((x) => x.piece === "Qd2"));
  const r = preview(p, "e3h3", p.ply);
  assert.equal(r.san, "Rxh3");
  assert.ok(
    r.opponent_legal_captures.some(
      (x) => x.uci === "g5d2" && x.captured === "Q",
    ),
  );
  assert.ok(
    r.my_pieces_attacked.some(
      (x) =>
        x.piece === "Qd2" &&
        x.attackers.includes("Qg5") &&
        x.defenders.length === 0,
    ),
  );
  assert.equal(p.fen, make(replay()).fen);
});
test("reject invalid or stale previews without altering position", () => {
  const p = make("");
  assert.throws(() => preview(p, "e2e5", 0), /Illegal/);
  assert.throws(
    () => preview(p, "e2e4", 1),
    /received expected_ply=1, current ply=0/,
  );
  assert.throws(() => preview(make("e2e4"), "e7e5", 1), /Not your turn/);
});
test("en passant capture reports actual captured square", () => {
  const p = make("e2e4 a7a6 e4e5 d7d5");
  const r = preview(p, "e5d6", p.ply);
  assert.equal(r.material.my_balance, 1);
  assert.ok(r.pieces.white.includes("Pd6"));
});
test("preview reports en passant opponent reply", () => {
  const p = make("a2a3 e7e5 a3a4 e5e4");
  const r = preview(p, "d2d4", p.ply);
  assert.ok(
    r.opponent_legal_captures.some(
      (x) => x.uci === "e4d3" && x.square === "d4",
    ),
  );
});
test("black perspective material and geometric attacks", () => {
  const b = new Chess("4k3/8/8/8/4q3/8/4R3/4K3 b - - 0 1");
  const x = describeBoard(b, "black");
  assert.equal(x.material.my_balance, 4);
  assert.ok(
    x.my_pieces_attacked.some(
      (a) => a.piece === "Qe4" && a.attackers.includes("Re2"),
    ),
  );
});
test("mate preview has no opponent replies", () => {
  const p = make("e2e4 e7e5 f1c4 b8c6 d1h5 g8f6");
  const r = preview(p, "h5f7", p.ply);
  assert.equal(r.checkmate, true);
  assert.equal(r.opponent_legal_captures.length, 0);
});
