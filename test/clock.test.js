import test from "node:test";
import assert from "node:assert/strict";
import { clockContext } from "../src/clock.js";
const p = {
  status: "started",
  color: "black",
  ply: 49,
  my_turn: true,
  clocks_ms: { black: 36850, white: 1134230 },
  increments_ms: { black: 10000 },
  snapshot_age_ms: 20000,
};
test("real timeout fixture: 36.85 seconds minus 20 seconds, urgent budget", () => {
  const c = clockContext(p);
  assert.equal(c.my_remaining_estimated_ms, 16850);
  assert.equal(c.pressure, "urgent");
  assert.ok(c.think_budget_seconds <= 3);
});
test("elapsed time clamps to zero", () => {
  const c = clockContext({ ...p, snapshot_age_ms: 50000 });
  assert.equal(c.my_remaining_estimated_ms, 0);
  assert.equal(c.think_budget_seconds, 0);
  assert.equal(c.pressure, "critical");
});
test("opponent turn and terminal snapshots do not count down", () => {
  assert.equal(
    clockContext({ ...p, my_turn: false }).my_remaining_estimated_ms,
    36850,
  );
  assert.equal(
    clockContext({ ...p, status: "outoftime" }).think_budget_seconds,
    null,
  );
});
test("initial turn and unknown clocks are explicit", () => {
  assert.equal(clockContext({ ...p, ply: 1 }).clock_running_estimated, false);
  assert.equal(
    clockContext({ ...p, clocks_ms: {} }).think_budget_seconds,
    null,
  );
});
test("budget capped and increment considered", () => {
  const c = clockContext({
    ...p,
    clocks_ms: { black: 1800000 },
    snapshot_age_ms: 0,
    increments_ms: { black: 20000 },
  });
  assert.equal(c.think_budget_seconds, 20);
});
