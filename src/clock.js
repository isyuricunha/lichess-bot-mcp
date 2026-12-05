// Stream clock samples are not authoritative live countdowns.
const ms = (x) => (Number.isFinite(x) && x >= 0 ? Math.floor(x) : null);
export function clockContext(pos) {
  const age = ms(pos.snapshot_age_ms);
  const sample = ms(pos.clocks_ms?.[pos.color]);
  const increment = ms(pos.increments_ms?.[pos.color]);
  const active = pos.status === "started";
  const ticking = active && pos.my_turn && pos.ply >= 2;
  const remaining =
    sample === null ? null : Math.max(0, sample - (ticking ? (age ?? 0) : 0));
  let pressure = "unknown",
    budget = null;
  if (!active) {
    pressure = "inactive";
  } else if (remaining !== null) {
    pressure =
      remaining <= 15000
        ? "critical"
        : remaining <= 60000
          ? "urgent"
          : remaining <= 180000
            ? "low"
            : "normal";
    if (pos.my_turn) {
      const reserve = Math.min(
        10000,
        Math.max(2000, Math.floor(remaining / 8)),
      );
      budget = Math.floor(
        Math.max(
          0,
          Math.min(
            20000,
            remaining - reserve,
            (remaining - reserve) / 30 + (increment ?? 0) * 0.5,
            pressure === "critical"
              ? 1000
              : pressure === "urgent"
                ? 3000
                : pressure === "low"
                  ? 6000
                  : 20000,
          ),
        ) / 1000,
      );
    }
  }
  return {
    my_remaining_estimated_ms: remaining,
    increment_ms: increment,
    think_budget_seconds: budget,
    pressure,
    clock_running_estimated: ticking,
    estimate_only: true,
    sample_age_ms: age,
  };
}
