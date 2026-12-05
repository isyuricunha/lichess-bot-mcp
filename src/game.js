import { Chess } from "chess.js";

export const uci = (m) => m.from + m.to + (m.promotion ?? "");
export function position(full, state, account) {
  if (full.variant?.key !== "standard" || full.initialFen !== "startpos")
    throw Error("Only standard chess from startpos is supported");
  const color =
    full.white?.id === account
      ? "white"
      : full.black?.id === account
        ? "black"
        : null;
  if (!color) throw Error("Account is not a participant");
  if (typeof state.moves !== "string" || typeof state.status !== "string")
    throw Error("Invalid game state");
  const moves = state.moves.trim().split(/\s+/).filter(Boolean);
  const board = new Chess();
  for (const m of moves) {
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m))
      throw Error("Invalid server move");
    board.move({
      from: m.slice(0, 2),
      to: m.slice(2, 4),
      ...(m[4] ? { promotion: m[4] } : {}),
    });
  }
  const turn = board.turn() === "w" ? "white" : "black";
  const active = state.status === "started" || state.status === "created";
  return {
    game_id: full.id,
    color,
    turn,
    ply: moves.length,
    moves,
    fen: board.fen(),
    board: board.ascii(),
    status: state.status,
    winner: ["white", "black"].includes(state.winner) ? state.winner : null,
    clocks_ms: { white: state.wtime, black: state.btime },
    increments_ms: {
      white: state.winc ?? full.clock?.increment ?? null,
      black: state.binc ?? full.clock?.increment ?? null,
    },
    my_turn: active && color === turn,
    legal_moves:
      active && color === turn
        ? board
            .moves({ verbose: true })
            .map((m) => ({ uci: uci(m), san: m.san }))
        : [],
  };
}
export class StalePositionError extends Error {
  constructor(received, current) {
    super(
      `Stale position: received expected_ply=${received}, current ply=${current}. Read the latest game state and copy its ply exactly; do not add 1.`,
    );
    this.name = "StalePositionError";
  }
}
export function validateMove(pos, move, ply) {
  if (!pos.my_turn || pos.status !== "started")
    throw Error("Not your turn or game is not started");
  if (pos.ply !== ply) throw new StalePositionError(ply, pos.ply);
  if (!pos.legal_moves.some((m) => m.uci === move)) throw Error("Illegal move");
}
