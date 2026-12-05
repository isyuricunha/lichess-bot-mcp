import test from "node:test";
import assert from "node:assert/strict";
import { Lichess, ndjson } from "../src/lichess.js";
const json = (x) =>
  new Response(JSON.stringify(x), {
    headers: { "content-type": "application/json" },
  });
test("NDJSON handles split UTF-8, keepalives and final record", async () => {
  const bytes = new TextEncoder().encode('{"x":"é"}\n\n{"x":2}');
  const chunks = [bytes.slice(0, 7), bytes.slice(7, 8), bytes.slice(8)];
  const out = [];
  for await (const x of ndjson(chunks)) out.push(x);
  assert.deepEqual(out, [{ x: "é" }, { x: 2 }]);
});
test("normal account fails closed before any mutation", async () => {
  let calls = 0;
  const a = new Lichess("fake", async () => {
    calls++;
    return json({ id: "person" });
  });
  await assert.rejects(a.create({ username: "other" }), /BOT account/);
  assert.equal(calls, 1);
});
test("429 enforces cooldown without another request", async () => {
  let calls = 0;
  const a = new Lichess("fake", async () => {
    calls++;
    return new Response("", { status: 429 });
  });
  await assert.rejects(a.profile(), /429/);
  await assert.rejects(a.profile(), /cooldown/);
  assert.equal(calls, 1);
});
test("POST transport failure is uncertain and never retried", async () => {
  let calls = 0;
  const a = new Lichess("fake", async () => {
    calls++;
    throw Error("secret");
  });
  await assert.rejects(
    a.request("/api/challenge/example", { method: "POST" }),
    /uncertain/,
  );
  assert.equal(calls, 1);
});
test("concurrent tool calls rejected", async () => {
  const a = new Lichess("fake");
  let release;
  const pending = a.run(
    () =>
      new Promise((r) => {
        release = r;
      }),
  );
  await assert.rejects(
    a.run(() => {}),
    /active/,
  );
  release();
  await pending;
  assert.equal(await a.run(() => 42), 42);
});
test("stream move validation and confirmation without live requests", async () => {
  let controller;
  let writes = 0;
  const full = {
    type: "gameFull",
    id: "abcdefgh",
    variant: { key: "standard" },
    initialFen: "startpos",
    white: { id: "bot" },
    black: { id: "other" },
    state: { moves: "", status: "started", wtime: 900000, btime: 900000 },
  };
  const emit = (x) =>
    controller.enqueue(new TextEncoder().encode(JSON.stringify(x) + "\n"));
  const a = new Lichess("fake", async (url, opts) => {
    if (url.endsWith("/api/account")) return json({ id: "bot", title: "BOT" });
    if (url.includes("/stream/"))
      return new Response(
        new ReadableStream({
          start(c) {
            controller = c;
            emit(full);
            opts.signal.addEventListener("abort", () => {
              try {
                c.close();
              } catch {}
            });
          },
        }),
      );
    if (url.endsWith("/move/e2e4")) {
      writes++;
      emit({
        type: "gameState",
        moves: "e2e4",
        status: "started",
        wtime: 899000,
        btime: 900000,
      });
      return json({ ok: true });
    }
    throw Error("unexpected");
  });
  try {
    const p = await a.state("abcdefgh");
    assert.equal(p.ply, 0);
    await assert.rejects(a.move("abcdefgh", "e2e5", 0), /Illegal/);
    await assert.rejects(
      a.move("abcdefgh", "e2e4", 1),
      /received expected_ply=1, current ply=0/,
    );
    assert.equal(writes, 0);
    const result = await a.move("abcdefgh", "e2e4", 0);
    assert.equal(result.confirmed, true);
    assert.equal(result.state.ply, 1);
    assert.equal(writes, 1);
  } finally {
    a.close();
  }
});

test("event stream starts only after verifying BOT identity and closes with client", async () => {
  let aborted = false;
  const calls = [];
  const a = new Lichess("fake", async (url, opts) => {
    calls.push(url);
    if (url.endsWith("/api/account")) return json({ id: "bot", title: "BOT" });
    if (url.endsWith("/api/stream/event"))
      return new Response(
        new ReadableStream({
          start(c) {
            opts.signal.addEventListener("abort", () => {
              aborted = true;
              c.close();
            });
          },
        }),
      );
    throw Error("unexpected");
  });
  try {
    await a.getProfile();
    await a.getProfile();
    assert.equal(
      calls.filter((x) => x.endsWith("/api/stream/event")).length,
      1,
    );
  } finally {
    a.close();
  }
  assert.equal(aborted, true);
});

test("combined move and wait returns opponent reply with only one POST", async () => {
  let c;
  let posts = 0;
  const full = {
    type: "gameFull",
    id: "abcdefgh",
    variant: { key: "standard" },
    initialFen: "startpos",
    white: { id: "bot" },
    black: { id: "other" },
    state: { moves: "", status: "started", wtime: 900000, btime: 900000 },
  };
  const emit = (x) =>
    c.enqueue(new TextEncoder().encode(JSON.stringify(x) + "\n"));
  const a = new Lichess("fake", async (url, opts) => {
    if (url.endsWith("/api/account")) return json({ id: "bot", title: "BOT" });
    if (url.includes("/stream/"))
      return new Response(
        new ReadableStream({
          start(ctrl) {
            c = ctrl;
            emit(full);
            opts.signal.addEventListener("abort", () => c.close());
          },
        }),
      );
    if (url.endsWith("/move/e2e4")) {
      posts++;
      emit({ type: "gameState", moves: "e2e4", status: "started" });
      setTimeout(
        () =>
          emit({ type: "gameState", moves: "e2e4 e7e5", status: "started" }),
        100,
      );
      return json({ ok: true });
    }
    throw Error("unexpected");
  });
  try {
    const r = await a.move("abcdefgh", "e2e4", 0, 2);
    assert.equal(r.confirmed, true);
    assert.equal(r.state.ply, 2);
    assert.equal(r.state.my_turn, true);
    assert.equal(posts, 1);
  } finally {
    a.close();
  }
});

test("read reconnect reconstructs authoritative ply after stream disconnect", async () => {
  let calls = 0;
  const full = {
    type: "gameFull",
    id: "abcdefgh",
    variant: { key: "standard" },
    initialFen: "startpos",
    white: { id: "bot" },
    black: { id: "other" },
    state: { moves: "", status: "started", wtime: 900000, btime: 900000 },
  };
  const a = new Lichess("fake", async (url, opts) => {
    if (url.endsWith("/api/account")) return json({ id: "bot", title: "BOT" });
    if (url.includes("/stream/")) {
      calls++;
      const n = calls;
      return new Response(
        new ReadableStream({
          start(c) {
            c.enqueue(
              new TextEncoder().encode(
                JSON.stringify({
                  ...full,
                  state: { ...full.state, moves: n === 1 ? "" : "e2e4 e7e5" },
                }) + "\n",
              ),
            );
            if (n === 1) c.close();
            else opts.signal.addEventListener("abort", () => c.close());
          },
        }),
      );
    }
    throw Error("unexpected");
  });
  try {
    assert.equal((await a.state("abcdefgh")).ply, 0);
    await new Promise((r) => setTimeout(r, 100));
    const p = await a.state("abcdefgh");
    assert.equal(p.ply, 2);
    assert.equal(p.my_turn, true);
    assert.equal(calls, 2);
  } finally {
    a.close();
  }
});
