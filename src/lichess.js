import { position, validateMove } from "./game.js";
import { saveResult, buildResult } from "./results.js";
const BASE = "https://lichess.org";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const safeId = (x) =>
  typeof x === "string" && /^[A-Za-z0-9_-]{1,30}$/.test(x) ? x : null;
const id8 = (x) =>
  typeof x === "string" && /^[A-Za-z0-9]{8}$/.test(x) ? x : null;
export class ApiError extends Error {}
export async function* ndjson(body) {
  let buf = "";
  const decoder = new TextDecoder("utf-8", { fatal: true });
  for await (const chunk of body) {
    buf += decoder.decode(chunk, { stream: true });
    let idx;
    while ((idx = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (line.length > 262144) throw new ApiError("Oversize NDJSON record");
      if (line) yield JSON.parse(line);
    }
    if (buf.length > 262144) throw new ApiError("Oversize NDJSON record");
  }
  buf += decoder.decode();
  if (buf.trim()) yield JSON.parse(buf);
}
export class Lichess {
  #token;
  #fetch;
  #profile;
  #cooldown = 0;
  #stream;
  #events;
  #busy = false;
  constructor(token, fetcher = fetch) {
    this.#token = token;
    this.#fetch = fetcher;
  }
  async run(fn) {
    if (this.#busy)
      throw new ApiError(
        "Another tool call is active; retry after it finishes",
      );
    this.#busy = true;
    try {
      return await fn();
    } finally {
      this.#busy = false;
    }
  }
  async request(
    path,
    {
      method = "GET",
      form,
      signal = AbortSignal.timeout(12000),
      accept = "application/json",
    } = {},
  ) {
    if (!this.#token || !/^[A-Za-z0-9_]+$/.test(this.#token))
      throw new ApiError("Configure LICHESS_TOKEN for a dedicated BOT account");
    if (Date.now() < this.#cooldown)
      throw new ApiError("Rate limited; retry after cooldown");
    let res;
    try {
      res = await this.#fetch(BASE + path, {
        method,
        signal,
        redirect: "error",
        headers: {
          Authorization: "Bearer " + this.#token,
          "User-Agent": "lichess-bot-mcp/0.3.0",
          Accept: accept,
        },
        ...(form ? { body: new URLSearchParams(form) } : {}),
      });
    } catch {
      throw new ApiError(
        method === "POST"
          ? "POST outcome uncertain; reconcile server state before any retry"
          : "Network error or timeout",
      );
    }
    if (!res.ok) {
      if (res.status === 429)
        this.#cooldown =
          Date.now() +
          Math.max(60000, Number(res.headers.get("retry-after")) * 1000 || 0);
      await res.body?.cancel().catch(() => {});
      throw new ApiError(
        "Lichess HTTP " +
          res.status +
          (res.status === 429
            ? "; wait at least 60 seconds"
            : method === "POST" && res.status >= 500
              ? "; POST outcome uncertain; reconcile before retry"
              : ""),
      );
    }
    return res;
  }
  async json(path, opts) {
    const r = await this.request(path, opts);
    try {
      return await r.json();
    } catch {
      throw new ApiError(
        opts?.method === "POST"
          ? "POST outcome uncertain; reconcile before retry"
          : "Invalid API response",
      );
    }
  }
  async profile() {
    if (!this.#profile) {
      const p = await this.json("/api/account");
      if (p.title !== "BOT" || !safeId(p.id))
        throw new ApiError("Refusing access: dedicated BOT account required");
      this.#profile = { id: p.id, title: "BOT" };
    }
    return this.#profile;
  }
  async getProfile() {
    await this.profile();
    await this.connectEvents();
    const p = await this.json("/api/account");
    return {
      id: p.id,
      title: p.title,
      ratings: Object.fromEntries(
        Object.entries(p.perfs ?? {})
          .filter(([k]) =>
            ["bullet", "blitz", "rapid", "classical"].includes(k),
          )
          .map(([k, v]) => [k, { rating: v.rating, games: v.games }]),
      ),
    };
  }
  async listBots(limit) {
    await this.profile();
    const r = await this.request("/api/bot/online?nb=" + limit, {
      accept: "application/x-ndjson",
    });
    const out = [];
    for await (const p of ndjson(r.body)) {
      if (safeId(p.id))
        out.push({
          id: p.id,
          rapid: p.perfs?.rapid?.rating,
          classical: p.perfs?.classical?.rating,
        });
      if (out.length >= limit) break;
    }
    return out;
  }
  async challenges() {
    await this.profile();
    await this.connectEvents();
    const r = await this.json("/api/challenge");
    const map = (x) => ({
      id: id8(x.id),
      opponent: safeId(x.challenger?.id),
      destination: safeId(x.destUser?.id),
      rated: x.rated,
      variant: x.variant?.key === "standard" ? "standard" : "unsupported",
      limit: x.timeControl?.limit,
      increment: x.timeControl?.increment,
    });
    return {
      incoming: (r.in ?? []).map(map).filter((x) => x.id),
      outgoing: (r.out ?? []).map(map).filter((x) => x.id),
    };
  }
  async active() {
    await this.profile();
    const r = await this.json("/api/account/playing");
    return (r.nowPlaying ?? [])
      .filter((x) => id8(x.gameId))
      .map((x) => ({
        game_id: x.gameId,
        opponent: safeId(x.opponent?.id),
        color: x.color === "white" ? "white" : "black",
        my_turn: x.isMyTurn,
        rated: x.rated,
        variant: x.variant?.key === "standard" ? "standard" : "unsupported",
      }));
  }
  async create({ username, minutes, increment, rated, color }) {
    await this.profile();
    if ((await this.active()).length)
      throw new ApiError("Finish the active game first");
    if ((await this.challenges()).outgoing.length)
      throw new ApiError("An outgoing challenge already exists");
    const r = await this.json("/api/challenge/" + username, {
      method: "POST",
      form: {
        "clock.limit": String(minutes * 60),
        "clock.increment": String(increment),
        rated: String(rated),
        color,
        variant: "standard",
      },
    });
    return { challenge_id: id8(r.challenge?.id ?? r.id), submitted: true };
  }
  async challengeAction(id, action) {
    await this.profile();
    if (action === "accept") {
      if ((await this.active()).length)
        throw new ApiError("Finish the active game first");
      const c = (await this.challenges()).incoming.find((x) => x.id === id);
      if (
        !c ||
        c.variant !== "standard" ||
        !Number.isFinite(c.limit) ||
        c.limit < 600 ||
        c.rated !== false
      )
        throw new ApiError(
          "Only casual standard challenges of at least 10 minutes are accepted",
        );
    }
    await this.json("/api/challenge/" + id + "/" + action, { method: "POST" });
    return { ok: true };
  }
  closeGame() {
    this.#stream?.controller.abort();
    this.#stream = undefined;
  }
  close() {
    this.closeGame();
    this.#events?.controller.abort();
    this.#events = undefined;
  }
  async connectEvents() {
    if (this.#events?.live) return;
    const controller = new AbortController();
    const ev = { controller, live: false };
    this.#events = ev;
    let watchdog = setTimeout(() => controller.abort(), 12000);
    try {
      const r = await this.request("/api/stream/event", {
        signal: controller.signal,
        accept: "application/x-ndjson",
      });
      ev.live = true;
      clearTimeout(watchdog);
      watchdog = setTimeout(() => controller.abort(), 45000);
      void (async () => {
        try {
          for await (const chunk of r.body) {
            clearTimeout(watchdog);
            watchdog = setTimeout(() => controller.abort(), 45000);
            void chunk;
          }
        } catch {
        } finally {
          clearTimeout(watchdog);
          ev.live = false;
        }
      })();
    } catch (e) {
      clearTimeout(watchdog);
      controller.abort();
      throw e;
    }
  }
  async #connect(id) {
    const account = (await this.profile()).id;
    this.closeGame();
    const controller = new AbortController();
    const stream = {
      id,
      controller,
      live: true,
      updated: 0,
      pos: null,
      full: null,
      error: null,
    };
    this.#stream = stream;
    const timer = setTimeout(() => controller.abort(), 12000);
    void (async () => {
      let watchdog;
      try {
        const r = await this.request("/api/bot/game/stream/" + id, {
          signal: controller.signal,
          accept: "application/x-ndjson",
        });
        const body = r.body;
        async function* watched() {
          for await (const chunk of body) {
            clearTimeout(watchdog);
            watchdog = setTimeout(() => controller.abort(), 45000);
            yield chunk;
          }
        }
        watchdog = setTimeout(() => controller.abort(), 45000);
        for await (const e of ndjson(watched())) {
          if (e.type === "gameFull") {
            if (e.id !== id) throw Error("Game mismatch");
            stream.full = e;
            stream.pos = position(e, e.state, account);
          } else if (e.type === "gameState" && stream.full) {
            const next = position(stream.full, e, account);
            if (
              next.ply < stream.pos.ply ||
              next.moves.slice(0, stream.pos.ply).join(" ") !==
                stream.pos.moves.join(" ")
            )
              throw Error("Regressive game stream");
            if (
              next.ply === stream.pos.ply &&
              next.status === stream.pos.status &&
              JSON.stringify(next.clocks_ms) ===
                JSON.stringify(stream.pos.clocks_ms)
            )
              continue;
            stream.pos = next;
          } else continue;
          stream.updated = performance.now();
          clearTimeout(timer);
        }
      } catch (e) {
        stream.error =
          e instanceof ApiError
            ? e.message
            : "Game stream disconnected or invalid";
      } finally {
        clearTimeout(timer);
        clearTimeout(watchdog);
        stream.live = false;
      }
    })();
    const deadline = Date.now() + 12500;
    while (!stream.pos && stream.live && Date.now() < deadline) await sleep(50);
    if (!stream.pos) {
      controller.abort();
      throw new ApiError(stream.error ?? "Game stream unavailable");
    }
    return stream;
  }
  async state(id) {
    let s = this.#stream;
    if (
      !s ||
      s.id !== id ||
      (!s.live && (!s.pos || ["started", "created"].includes(s.pos.status)))
    )
      s = await this.#connect(id);
    if (!s.pos) throw new ApiError("Game state unavailable");
    return {
      ...s.pos,
      stream_live: s.live,
      snapshot_age_ms: Math.max(0, Math.floor(performance.now() - s.updated)),
    };
  }
  async wait(id, seconds) {
    const deadline = Date.now() + seconds * 1000;
    let p = await this.state(id);
    while (
      !p.my_turn &&
      ["started", "created"].includes(p.status) &&
      Date.now() < deadline
    ) {
      await sleep(250);
      p = await this.state(id);
    }
    return p;
  }
  async move(id, move, ply, waitSeconds = 0) {
    const p = await this.state(id);
    if (!p.stream_live) throw new ApiError("Game stream disconnected");
    validateMove(p, move, ply);
    try {
      await this.json("/api/bot/game/" + id + "/move/" + move, {
        method: "POST",
      });
    } catch (e) {
      this.closeGame();
      throw e;
    }
    const deadline = Date.now() + 4000;
    while (
      this.#stream?.live &&
      this.#stream.pos.ply === ply &&
      Date.now() < deadline
    )
      await sleep(50);
    if (this.#stream?.pos?.moves[ply] === move) {
      try {
        return {
          confirmed: true,
          state:
            waitSeconds > 0
              ? await this.wait(id, waitSeconds)
              : await this.state(id),
        };
      } catch {
        return {
          confirmed: true,
          notice:
            "Move confirmed, but next state unavailable. Read game state before another move.",
        };
      }
    }
    this.closeGame();
    return {
      confirmed: false,
      notice:
        "POST accepted; stream not yet reconciled. Read game state before any further move.",
    };
  }
  async resign(id) {
    const p = await this.state(id);
    if (!p.stream_live || p.status !== "started")
      throw new ApiError("Game not active");
    await this.json("/api/bot/game/" + id + "/resign", { method: "POST" });
    return { ok: true };
  }
  async recordResult(id, metadata) {
    const account = (await this.profile()).id;
    const game = await this.json(
      "/game/export/" + id + "?clocks=false&evals=false&opening=false",
    );
    return saveResult(buildResult(game, id, account, metadata));
  }
  async history(limit) {
    const p = await this.profile();
    const r = await this.request(
      "/api/games/user/" +
        p.id +
        "?max=" +
        limit +
        "&ongoing=false&clocks=false&evals=false&opening=false",
      { accept: "application/x-ndjson" },
    );
    const out = [];
    for await (const g of ndjson(r.body)) {
      if (id8(g.id))
        out.push({
          id: g.id,
          status: g.status,
          winner: g.winner ?? null,
          rated: g.rated,
          white: safeId(g.players?.white?.user?.id),
          black: safeId(g.players?.black?.user?.id),
        });
      if (out.length >= limit) break;
    }
    return out;
  }
}
