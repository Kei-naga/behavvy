import { describe, expect, it } from "vitest";
import { createTestWorld } from "../../support/world.js";

describe("Deterministic test harness execution", () => {
  it("produces reproducible timestamps within a run", () => {
    const world = createTestWorld({
      initialTime: "2026-06-15T09:30:00.000Z",
    });

    const firstTimestamp = world.clock.now().toISOString();

    world.clock.advanceMs(5_000);

    const secondTimestamp = world.clock.now().toISOString();

    expect(firstTimestamp).toBe("2026-06-15T09:30:00.000Z");
    expect(secondTimestamp).toBe("2026-06-15T09:30:05.000Z");
  });

  it("does not leak clock state across independent test worlds", () => {
    const polluted = createTestWorld({
      initialTime: "2026-06-15T09:30:00.000Z",
    });
    polluted.clock.advanceMs(120_000);

    const fresh = createTestWorld({
      initialTime: "2026-06-15T09:30:00.000Z",
    });

    expect(fresh.clock.now().toISOString()).toBe("2026-06-15T09:30:00.000Z");
  });
});
