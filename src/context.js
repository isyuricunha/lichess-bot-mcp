import { Chess } from "chess.js";
import { clockContext } from "./clock.js";

const names = { p: "P", n: "N", b: "B", r: "R", q: "Q", k: "K" };
const values = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const label = (p) => names[p.type] + p.square;
const side = (c) => (c === "w" ? "white" : "black");
const other = (c) => (c === "w" ? "b" : "w");
const uci = (m) => m.from + m.to + (m.promotion ?? "");

export function describeBoard(board, color) {
  const pieces = board.board().flat().filter(Boolean);
  const grouped = { white: [], black: [] };
  const material = { white: 0, black: 0 };
  for (const p of pieces) {
    grouped[side(p.color)].push(label(p));
    material[side(p.color)] += values[p.type];
  }
  const mine = color === "white" ? "w" : "b";
  const attacked = pieces
    .filter((p) => p.color === mine)
    .flatMap((p) => {
      const attackers = board.attackers(p.square, other(mine));
      if (!attackers.length) return [];
      const tagged = (s) => label({ ...board.get(s), square: s });
      return [
        {
          piece: label(p),
          attackers: attackers.map(tagged),
          defenders: board.attackers(p.square, mine).map(tagged),
        },
      ];
    });
  return {
    pieces: grouped,
    material: {
      ...material,
      my_balance: material[color] - material[side(other(mine))],
    },
    my_pieces_attacked: attacked,
    side_to_move_in_check: board.isCheck(),
  };
}

export function present(pos, detail = "compact") {
  const { moves, board, ...rest } = pos;
  const context = {
    ...describeBoard(new Chess(pos.fen), pos.color),
    timing: clockContext(pos),
  };
  if (detail === "full") return { ...pos, ...context };
  return { ...rest, recent_moves: moves.slice(-4), ...context };
}

export function preview(pos, move, ply) {
  if (!pos.my_turn || pos.status !== "started")
    throw Error("Not your turn or game is not started");
  if (pos.ply !== ply) throw Error("Stale position; read game state again");
  if (!pos.legal_moves.some((m) => m.uci === move)) throw Error("Illegal move");
  const board = new Chess(pos.fen);
  const played = board.move({
    from: move.slice(0, 2),
    to: move.slice(2, 4),
    ...(move[4] ? { promotion: move[4] } : {}),
  });
  const replies = board.moves({ verbose: true });
  return {
    game_id: pos.game_id,
    expected_ply: ply,
    timing: clockContext(pos),
    move: uci(played),
    san: played.san,
    fen: board.fen(),
    ...describeBoard(board, pos.color),
    opponent_in_check: board.isCheck(),
    checkmate: board.isCheckmate(),
    stalemate: board.isStalemate(),
    opponent_legal_captures: replies
      .filter((m) => m.captured)
      .map((m) => ({
        uci: uci(m),
        san: m.san,
        captured: names[m.captured],
        square: m.flags.includes("e") ? m.to[0] + m.from[1] : m.to,
      })),
    opponent_legal_checks: replies
      .filter((m) => /[+#]$/.test(m.san))
      .map((m) => ({ uci: uci(m), san: m.san })),
    note: "One proposed move only; geometric attacks may include pinned pieces, legal replies are exact. No engine, scoring or recommended moves.",
  };
}
