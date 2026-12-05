import { mkdir, writeFile, link, unlink, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

const terminal = new Set([
  "aborted",
  "mate",
  "resign",
  "stalemate",
  "timeout",
  "draw",
  "outoftime",
  "cheat",
  "noStart",
  "unknownFinish",
  "variantEnd",
]);
const safeId = (x) =>
  typeof x === "string" && /^[A-Za-z0-9_-]{1,30}$/.test(x) ? x : null;
const number = (x) => (Number.isFinite(x) && x >= 0 ? x : null);
export function buildResult(g, id, account, metadata = {}) {
  if (
    !/^[A-Za-z0-9]{8}$/.test(id) ||
    g.id !== id ||
    g.variant !== "standard" ||
    !terminal.has(g.status)
  )
    throw Error("Only verified terminal standard games can be recorded");
  const white = safeId(g.players?.white?.user?.id),
    black = safeId(g.players?.black?.user?.id);
  const color =
    white === account ? "white" : black === account ? "black" : null;
  if (!color) throw Error("Account is not a participant");
  const winner = ["white", "black"].includes(g.winner) ? g.winner : null;
  const result = winner
    ? winner === color
      ? "win"
      : "loss"
    : ["draw", "stalemate"].includes(g.status)
      ? "draw"
      : null;
  return {
    schema_version: 1,
    game_id: id,
    opponent: color === "white" ? black : white,
    color,
    rated: g.rated === true,
    initial_seconds: number(g.clock?.initial),
    increment_seconds: number(g.clock?.increment),
    status: g.status,
    winner,
    result,
    plies:
      typeof g.moves === "string"
        ? g.moves.trim().split(/\s+/).filter(Boolean).length
        : null,
    created_at_ms: number(g.createdAt),
    last_move_at_ms: number(g.lastMoveAt),
    model: metadata.model ?? null,
    provider: metadata.provider ?? null,
    reasoning: metadata.reasoning ?? null,
    mixed_model: metadata.mixed_model ?? null,
    illegal_attempts: metadata.illegal_attempts ?? null,
    preview_calls: metadata.preview_calls ?? null,
    move_calls: metadata.move_calls ?? null,
    metadata_source: "client_reported",
    mcp_version: "0.3.0",
  };
}
export async function saveResult(
  record,
  dir = join(homedir(), ".local", "share", "lichess-bot-mcp", "results"),
) {
  if (!/^[A-Za-z0-9]{8}$/.test(record.game_id)) throw Error("Invalid game ID");
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const target = join(dir, record.game_id + ".json");
  const temp = join(dir, "." + randomUUID() + ".tmp");
  try {
    await writeFile(temp, JSON.stringify(record, null, 2) + "\n", {
      flag: "wx",
      mode: 0o600,
    });
    try {
      await link(temp, target);
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
      return {
        saved: false,
        already_recorded: true,
        record: JSON.parse(await readFile(target, "utf8")),
      };
    }
    return { saved: true, record };
  } finally {
    await unlink(temp).catch((e) => {
      if (e.code !== "ENOENT") throw e;
    });
  }
}
