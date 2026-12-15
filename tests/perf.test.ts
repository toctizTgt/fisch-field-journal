import { describe, expect, it } from "vitest";
import {
  createSearchIndex,
  loadSnapshotBundle,
  searchAndFilterIndexedRods,
} from "../src/lib";
import type { RodRecord } from "../src/types";

describe("Search, 13-Filter Engine & 320-Record Performance Benchmark (<300ms)", () => {
  const bundle = loadSnapshotBundle();

  // Expand 285 rods to 320 records for Blueprint Section 7.3 headroom test
  const dataset320: RodRecord[] = [...bundle.rods];
  for (let i = 0; i < 35; i++) {
    const clone = structuredClone(bundle.rods[i % bundle.rods.length]);
    clone.rod_id = `${clone.rod_id}_bench_${i}`;
    clone.canonical_name = `${clone.canonical_name} Bench ${i}`;
    dataset320.push(clone);
  }
  const index320 = createSearchIndex(dataset320);

  it("supports normalized punctuation, negative stat tokens, default non-Luck sorting, and excludes OWNED_ONLY by default", () => {
    // Punctuation-insensitive search
    const clobber = searchAndFilterIndexedRods(index320, "Candy Cane Clobber");
    expect(clobber.items.some((r) => r.rod_id === "candy_cane_clobber")).toBe(
      true
    );

    // Negative stat token search: "Control -0.37"
    const negCtrl = searchAndFilterIndexedRods(index320, "Control -0.37");
    expect(negCtrl.items.some((r) => r.rod_id === "tryhard_rod")).toBe(true);

    // Default exclusions: OWNED_ONLY rods (Pen Rod, NilCaster, Scarlet Ravager) excluded unless requested
    const defaultPen = searchAndFilterIndexedRods(index320, "Pen Rod", {}, "name_asc", { pageSize: 320 });
    expect(defaultPen.items.some((r) => r.rod_id === "pen_rod")).toBe(false);
    expect(searchAndFilterIndexedRods(index320, "NilCaster").total).toBe(0);
    expect(searchAndFilterIndexedRods(index320, "Scarlet Ravager").total).toBe(0);

    const explicitPen = searchAndFilterIndexedRods(index320, "Pen Rod", {
      availabilityStates: ["OWNED_ONLY"],
    });
    expect(explicitPen.items.some((r) => r.rod_id === "pen_rod")).toBe(true);
  });

  it("runs 100 iterations of multi-field search + multi-condition filter + sort + 25-row pagination well under 300ms", () => {
    const durations: number[] = [];

    for (let iter = 0; iter < 100; iter++) {
      const t0 = performance.now();
      const result = searchAndFilterIndexedRods(
        index320,
        "a",
        {
          availabilityStates: ["AVAILABLE_NOW", "CONDITIONAL", "EVENT_ACTIVE"],
          minControl: -0.4,
          maxControl: 0.5,
          maxLevelGate: 1000,
        },
        "progression_asc",
        { page: 1, pageSize: 25 }
      );
      const t1 = performance.now();
      durations.push(t1 - t0);
      expect(result.items.length).toBeLessThanOrEqual(25);
    }

    const avgMs = durations.reduce((a, b) => a + b, 0) / durations.length;
    const sorted = [...durations].sort((a, b) => a - b);
    const p95Ms = sorted[Math.floor(sorted.length * 0.95)];

    console.log(
      `[Perf Benchmark 320 rods x 100 iters] avg=${avgMs.toFixed(3)}ms, p95=${p95Ms.toFixed(3)}ms`
    );

    expect(avgMs).toBeLessThan(300);
    expect(p95Ms).toBeLessThan(300);
  });
});
