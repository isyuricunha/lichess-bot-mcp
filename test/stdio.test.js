import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
test(
  "real stdio MCP handshake, tools/list and missing-token error",
  { timeout: 15000 },
  async () => {
    const child = spawn(process.execPath, ["src/index.js"], {
      env: { ...process.env, LICHESS_TOKEN: "" },
      stdio: ["pipe", "pipe", "pipe"],
    });
    const lines = createInterface({ input: child.stdout });
    const pending = new Map();
    let n = 0;
    lines.on("line", (line) => {
      const m = JSON.parse(line);
      if (pending.has(m.id)) {
        pending.get(m.id)(m);
        pending.delete(m.id);
      }
    });
    const call = (method, params = {}) =>
      new Promise((resolve) => {
        const id = ++n;
        pending.set(id, resolve);
        child.stdin.write(
          JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n",
        );
      });
    try {
      const init = await call("initialize", {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "test", version: "1.0.0" },
      });
      assert.equal(init.result.serverInfo.name, "lichess-bot-mcp");
      child.stdin.write(
        JSON.stringify({
          jsonrpc: "2.0",
          method: "notifications/initialized",
        }) + "\n",
      );
      const list = await call("tools/list");
      assert.equal(list.result.tools.length, 14);
      for (const name of ["make_move", "preview_move"]) {
        const tool = list.result.tools.find((t) => t.name === name);
        assert.match(
          tool.inputSchema.properties.expected_ply.description,
          /Do not increment/,
        );
        assert.match(tool.description, /unchanged/);
      }
      const res = await call("tools/call", {
        name: "get_profile",
        arguments: {},
      });
      assert.equal(res.result.isError, true);
      assert.match(res.result.content[0].text, /LICHESS_TOKEN/);
    } finally {
      child.stdin.end();
      child.kill();
      lines.close();
    }
  },
);
