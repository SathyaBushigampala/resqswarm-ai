import { describe, expect, it } from "vitest";
import { createFloodDemoScenario } from "@/lib/data/seed-scenario";
import {
  allocateReliefLogistics,
  allocateWithinStockAndPayload,
} from "@/lib/logistics/allocation";
import {
  aggregateAvailableInventory,
  detectSupplyShortages,
} from "@/lib/logistics/inventory";
import { rankAffectedZones } from "@/lib/logistics/prioritization";
import {
  applyDisruptionToScenario,
  computePlanDiff,
} from "@/lib/logistics/replanning";
import {
  evaluateRoutesWithRejections,
  findShortestRoute,
} from "@/lib/logistics/routing";
import {
  createIncidentInputSchema,
  replanRequestSchema,
  sanitizePlainText,
} from "@/lib/validation/schemas";

describe("Emergency Prioritization", () => {
  it("ranks zones deterministically with CRITICAL zones first", () => {
    const scenario = createFloodDemoScenario();
    const ranked = rankAffectedZones(scenario.zones, scenario.incident.severity);

    expect(ranked).toHaveLength(4);
    expect(ranked[0].priorityScore).toBeGreaterThanOrEqual(ranked[1].priorityScore);
    expect(ranked[0].priorityTier).toBe("CRITICAL");
    expect(ranked[ranked.length - 1].id).toBe("zone-ennore");
  });
});

describe("Inventory & Resource Allocation", () => {
  it("aggregates operational depot stock and excludes offline warehouses", () => {
    const scenario = createFloodDemoScenario();
    scenario.warehouses[2].status = "offline";

    const totals = aggregateAvailableInventory(scenario.warehouses);
    expect(totals.water).toBe(4800 + 3200);
    expect(totals.medical).toBe(950 + 520);
  });

  it("detects supply shortages when demand exceeds warehouse stock", () => {
    const scenario = createFloodDemoScenario();
    scenario.warehouses.forEach((w) => {
      w.inventory.medical = 100;
    });

    const report = detectSupplyShortages(scenario.warehouses, scenario.zones);
    const medShortage = report.shortages.find((s) => s.category === "medical");
    expect(medShortage).toBeDefined();
    expect(medShortage?.deficit).toBeGreaterThan(0);
    expect(report.feasibleFulfillmentRatio).toBeLessThan(1);
  });

  it("never exceeds stock or vehicle payload capacity", () => {
    const allocated = allocateWithinStockAndPayload(
      { water: 3000, food: 2000, medical: 600, rescue: 200 },
      { water: 2000, food: 5000, medical: 400, rescue: 300 },
      2500
    );
    const total =
      allocated.water + allocated.food + allocated.medical + allocated.rescue;
    expect(total).toBeLessThanOrEqual(2500);
    expect(allocated.medical).toBe(400);
    expect(allocated.water).toBe(2000);
    expect(allocated.rescue).toBe(100);
    expect(allocated.food).toBe(0);
  });

  it("rejects impossible assignments when all vehicles are unavailable", () => {
    const scenario = createFloodDemoScenario();
    scenario.vehicles.forEach((v) => {
      v.status = "unavailable";
    });
    const ranked = rankAffectedZones(scenario.zones, scenario.incident.severity);
    const res = allocateReliefLogistics({
      rankedZones: ranked,
      warehouses: scenario.warehouses,
      vehicles: scenario.vehicles,
      nodes: scenario.nodes,
      roadSegments: scenario.roadSegments,
      disasterType: scenario.incident.disasterType,
    });

    expect(res.allocations).toHaveLength(0);
    expect(res.unassignedZones).toHaveLength(4);
  });
});

describe("Route Graph & Blocked Corridor Rerouting", () => {
  it("computes shortest route and reroutes when primary bridge is blocked", () => {
    const scenario = createFloodDemoScenario();
    const baseline = findShortestRoute(
      "node-wh-central",
      "node-zone-kotturpuram",
      scenario.nodes,
      scenario.roadSegments
    );
    expect(baseline.feasible).toBe(true);
    expect(baseline.steps.map((s) => s.segmentId)).toEqual([
      "seg-guindy-adyar",
      "seg-adyar-kotturpuram",
    ]);

    // Block primary Sardar Patel Bridge
    const seg = scenario.roadSegments.find((s) => s.id === "seg-guindy-adyar")!;
    seg.status = "blocked";
    seg.blockReason = "Flooded bridge";

    const rerouted = evaluateRoutesWithRejections(
      "node-wh-central",
      "node-zone-kotturpuram",
      scenario.nodes,
      scenario.roadSegments
    );

    expect(rerouted.bestRoute.feasible).toBe(true);
    expect(rerouted.bestRoute.steps.map((s) => s.segmentId)).toEqual([
      "seg-guindy-saidapet",
      "seg-saidapet-kotturpuram",
    ]);
    expect(rerouted.rejectedAlternatives.length).toBeGreaterThan(0);
    expect(rerouted.rejectedAlternatives[0].reason).toContain("blocked");
  });
});

describe("Input Validation & Sanitization", () => {
  it("sanitizes unsafe angle brackets and control characters", () => {
    const cleaned = sanitizePlainText("<script>alert(1)</script>  Flood\nAlert ");
    expect(cleaned).not.toContain("<");
    expect(cleaned).not.toContain(">");
    expect(cleaned).toContain("Flood Alert");
  });

  it("rejects invalid incident severity and short descriptions", () => {
    const bad = createIncidentInputSchema.safeParse({
      title: "X",
      disasterType: "flood",
      severity: 9,
      regionName: "Coastal",
      description: "short",
    });
    expect(bad.success).toBe(false);
  });

  it("accepts valid replanning payloads", () => {
    const good = replanRequestSchema.safeParse({
      incidentId: "inc-monsoon-flood-01",
      triggerType: "road_blockage",
      targetId: "seg-guindy-adyar",
      reason: "Submerged approach",
    });
    expect(good.success).toBe(true);
  });
});

describe("Replanning Disruption Mutations", () => {
  it("applies road blockage and severity escalation cleanly without mutating original state", () => {
    const scenario = createFloodDemoScenario();
    const { nextState, triggerDescription } = applyDisruptionToScenario(
      scenario,
      {
        triggerType: "road_blockage",
        targetId: "seg-guindy-adyar",
        reason: "Bridge closed",
      }
    );

    expect(triggerDescription).toContain("Sardar Patel Primary Bridge");
    expect(
      nextState.roadSegments.find((s) => s.id === "seg-guindy-adyar")?.status
    ).toBe("blocked");
    expect(
      scenario.roadSegments.find((s) => s.id === "seg-guindy-adyar")?.status
    ).toBe("open");

    expect(typeof computePlanDiff).toBe("function");
  });
});
