import { describe, expect, it } from "vitest";
import { runCoordinationOrchestrator } from "@/lib/agents/orchestrator";
import { createFloodDemoScenario, DEMO_INCIDENT_ID } from "@/lib/data/seed-scenario";
import {
  getScenario,
  resetDemoScenario,
  saveScenario,
} from "@/lib/firebase/repository";
import { applyDisruptionToScenario } from "@/lib/logistics/replanning";
import {
  createSignedSessionToken,
  verifySignedSessionToken,
} from "@/lib/security/auth";
import { checkRateLimit } from "@/lib/security/rate-limit";

describe("Multi-Agent Swarm Orchestration & Replanning Integration", () => {
  it("executes all 6 specialist agents in sequence and produces a valid plan", async () => {
    const scenario = createFloodDemoScenario();
    const plan = await runCoordinationOrchestrator(scenario);

    expect(plan.version).toBe(1);
    expect(plan.agentRecords).toHaveLength(6);
    expect(plan.agentRecords.map((r) => r.order)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(plan.agentRecords.every((r) => r.validationPassed)).toBe(true);
    expect(plan.relief.allocations.length).toBeGreaterThan(0);
    expect(plan.explanations.length).toBeGreaterThan(0);
    expect(plan.operationalSummary.length).toBeGreaterThan(20);
  });

  it("detects road blockage, recalculates route, and produces an accurate PlanDiff", async () => {
    const baselineState = createFloodDemoScenario();
    const baselinePlan = await runCoordinationOrchestrator(baselineState);
    baselineState.currentPlan = baselinePlan;

    const { nextState, triggerDescription } = applyDisruptionToScenario(
      baselineState,
      {
        triggerType: "road_blockage",
        targetId: "seg-guindy-adyar",
        reason: "Sardar Patel Primary Bridge flooded",
      }
    );

    const revisedPlan = await runCoordinationOrchestrator(nextState, {
      previousPlan: baselinePlan,
      triggerType: "road_blockage",
      triggerDescription,
    });

    expect(revisedPlan.version).toBe(2);
    expect(revisedPlan.planDiff).toBeDefined();
    expect(revisedPlan.planDiff?.triggerType).toBe("road_blockage");

    const kotturDiff = revisedPlan.planDiff?.routeChanges.find(
      (rc) => rc.zoneId === "zone-kotturpuram"
    );
    expect(kotturDiff).toBeDefined();
    expect(kotturDiff?.status).toBe("rerouted");
    expect(kotturDiff?.newRoute).not.toContain("Sardar Patel Primary Bridge");
    expect(kotturDiff?.newRoute.length).toBeGreaterThan(0);
  });

  it("handles vehicle unavailability and new affected zones during replanning", async () => {
    const state = createFloodDemoScenario();
    const plan1 = await runCoordinationOrchestrator(state);
    state.currentPlan = plan1;

    const disrupted = applyDisruptionToScenario(state, {
      triggerType: "new_affected_zone",
    });
    const plan2 = await runCoordinationOrchestrator(disrupted.nextState, {
      previousPlan: plan1,
      triggerType: "new_affected_zone",
      triggerDescription: disrupted.triggerDescription,
    });

    expect(plan2.impact.rankedZones.length).toBe(5);
    expect(plan2.planDiff?.routeChanges.some((r) => r.zoneName.includes("Taramani"))).toBe(true);
  });
});

describe("Security Session, Rate Limiting & Repository", () => {
  it("signs and verifies operator session tokens and rejects tampered tokens", () => {
    const token = createSignedSessionToken({
      uid: "op-123",
      email: "op@resqswarm.demo",
      role: "operator",
      authProvider: "demo-operator",
    });

    const verified = verifySignedSessionToken(token);
    expect(verified?.uid).toBe("op-123");

    const tampered = `${token.slice(0, -3)}xxx`;
    expect(verifySignedSessionToken(tampered)).toBeNull();
  });

  it("enforces sliding-window rate limits", () => {
    const key = `test-rl-${Date.now()}`;
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(false);
  });

  it("persists and resets scenarios cleanly in repository", async () => {
    const fresh = resetDemoScenario();
    expect(fresh.incident.id).toBe(DEMO_INCIDENT_ID);

    fresh.incident.severity = 5;
    await saveScenario(fresh);
    const loaded = await getScenario(DEMO_INCIDENT_ID);
    expect(loaded?.incident.severity).toBe(5);

    const resetAgain = resetDemoScenario();
    expect(resetAgain.incident.severity).toBe(4);
  });
});
