import {
  AgentExecutionRecord,
  DecisionExplanation,
  EmergencyScenarioState,
  PlanDiff,
  ReplanTriggerType,
  ResponsePlan,
} from "@/types/emergency";
import { computePlanDiff } from "@/lib/logistics/replanning";
import { geminiExplanationOutputSchema } from "@/lib/validation/schemas";
import { runStructuredGeminiTask } from "./gemini-client";
import {
  runImpactAssessmentAgent,
  runInventoryIntelligenceAgent,
  runReliefPlanningAgent,
  runRouteIntelligenceAgent,
  runSituationIntelligenceAgent,
} from "./specialists";

function buildDeterministicExplanations(params: {
  plan: Omit<ResponsePlan, "explanations" | "agentRecords" | "operationalSummary">;
  planDiff?: PlanDiff;
}): {
  explanations: DecisionExplanation[];
  operationalSummary: string;
} {
  const { plan, planDiff } = params;
  const explanations: DecisionExplanation[] = [];

  const topZone = plan.impact.rankedZones[0];
  if (topZone) {
    explanations.push({
      id: "exp-priority-top",
      category: "priority",
      subject: `Top Priority: ${topZone.zoneName} (${topZone.priorityTier})`,
      summary: `Ranked #1 with priority score ${topZone.priorityScore}/100 based on deterministic urgency, population, and access constraints.`,
      evidence: [topZone.rationale],
    });
  }

  for (const alloc of plan.relief.allocations) {
    explanations.push({
      id: `exp-alloc-${alloc.zoneId}`,
      category: "allocation",
      subject: `${alloc.zoneName} ← ${alloc.warehouseName}`,
      summary: alloc.decisionRationale,
      evidence: [
        `Water: ${alloc.allocatedSupplies.water}, Food: ${alloc.allocatedSupplies.food}, Medical: ${alloc.allocatedSupplies.medical}, Rescue: ${alloc.allocatedSupplies.rescue}`,
        `Route: ${alloc.route.steps.map((s) => s.segmentName).join(" -> ")} (${alloc.route.totalDistanceKm} km, ${alloc.route.totalMinutes} min)`,
      ],
    });

    if (alloc.rejectedAlternatives.length > 0) {
      explanations.push({
        id: `exp-reject-${alloc.zoneId}`,
        category: "rejection",
        subject: `Rejected Alternatives for ${alloc.zoneName}`,
        summary: alloc.rejectedAlternatives[0].reason,
        evidence: alloc.rejectedAlternatives.map((r) => `${r.routeSummary}: ${r.reason}`),
      });
    }
  }

  if (planDiff) {
    explanations.unshift({
      id: "exp-replan-diff",
      category: "replan",
      subject: `Automatic Replan Triggered (${planDiff.triggerType.replace("_", " ")})`,
      summary: planDiff.explanationSummary,
      evidence: [
        planDiff.triggerDescription,
        ...planDiff.routeChanges
          .filter((r) => r.status !== "unchanged")
          .map(
            (r) =>
              `${r.zoneName}: [${r.previousRoute.join(" -> ") || "None"}] (${r.previousMinutes}m) => [${r.newRoute.join(" -> ") || "Blocked"}] (${r.newMinutes}m)`
          ),
      ],
    });
  }

  const operationalSummary =
    `Coordinated ${plan.relief.vehiclesDeployed} relief convoy(s) delivering ${plan.relief.totalUnitsAllocated.toLocaleString("en-US")} units across ${plan.impact.rankedZones.length} affected zone(s) ` +
    `(${plan.impact.criticalZoneCount} CRITICAL). ` +
    `Supply coverage is ${Math.round(plan.inventory.feasibleFulfillmentRatio * 100)}% with ${plan.routing.blockedSegments.length} blocked corridor(s) bypassed.` +
    (planDiff ? ` Replanned due to: ${planDiff.triggerDescription}.` : "");

  return { explanations, operationalSummary };
}

// Agent F — Coordination Orchestrator
export async function runCoordinationOrchestrator(
  scenario: EmergencyScenarioState,
  replanContext?: {
    previousPlan: ResponsePlan;
    triggerType: ReplanTriggerType;
    triggerDescription: string;
  }
): Promise<ResponsePlan> {
  const orchStart = Date.now();
  const orchStartIso = new Date(orchStart).toISOString();
  const agentRecords: AgentExecutionRecord[] = [];
  const warnings: string[] = [];

  // 1. Agent A — Situation Intelligence
  const situationRes = await runSituationIntelligenceAgent(scenario.incident);
  agentRecords.push(situationRes.record);

  // 2. Agent B — Impact Assessment
  const impactRes = runImpactAssessmentAgent(scenario.incident, scenario.zones);
  agentRecords.push(impactRes.record);
  const { output: impactOutput, rankedZones } = impactRes.output;

  // 3. Agent C — Inventory Intelligence
  const inventoryRes = runInventoryIntelligenceAgent(
    scenario.warehouses,
    rankedZones
  );
  agentRecords.push(inventoryRes.record);

  // 4. Agent D — Route Intelligence
  const routeRes = runRouteIntelligenceAgent({
    warehouses: scenario.warehouses,
    rankedZones,
    nodes: scenario.nodes,
    roadSegments: scenario.roadSegments,
  });
  agentRecords.push(routeRes.record);

  // 5. Agent E — Relief Planning
  const reliefRes = runReliefPlanningAgent({
    incident: scenario.incident,
    rankedZones,
    warehouses: scenario.warehouses,
    vehicles: scenario.vehicles,
    nodes: scenario.nodes,
    roadSegments: scenario.roadSegments,
  });
  agentRecords.push(reliefRes.record);

  const version = (scenario.currentPlan?.version ?? 0) + 1;
  const planId = `plan-${scenario.incident.id}-v${version}`;

  const draftPlan: Omit<
    ResponsePlan,
    "explanations" | "agentRecords" | "operationalSummary"
  > = {
    id: planId,
    incidentId: scenario.incident.id,
    version,
    createdAt: new Date().toISOString(),
    situation: situationRes.output,
    impact: impactOutput,
    inventory: inventoryRes.output,
    routing: routeRes.output,
    relief: reliefRes.output,
  };

  let planDiff: PlanDiff | undefined;
  if (replanContext) {
    const tempRevised: ResponsePlan = {
      ...draftPlan,
      explanations: [],
      agentRecords: [],
      operationalSummary: "",
    };
    planDiff = computePlanDiff({
      previousPlan: replanContext.previousPlan,
      revisedPlan: tempRevised,
      triggerType: replanContext.triggerType,
      triggerDescription: replanContext.triggerDescription,
    });
  }

  const deterministicNarrative = buildDeterministicExplanations({
    plan: draftPlan,
    planDiff,
  });

  // Optionally enrich executive summary with Gemini (strictly grounded in calculated metrics; never overrides numbers)
  let finalSummary = deterministicNarrative.operationalSummary;
  let usedGeminiOrch = false;
  let orchModel = "deterministic-orchestrator-v1";

  const geminiOrch = await runStructuredGeminiTask({
    namespace: "coordination-orchestrator",
    cachePayload: {
      planId,
      totalUnits: reliefRes.output.totalUnitsAllocated,
      vehicles: reliefRes.output.vehiclesDeployed,
      blocked: routeRes.output.blockedSegments.map((b) => b.id),
      trigger: replanContext?.triggerDescription ?? "initial",
    },
    prompt: [
      "You are the Coordination Orchestrator Agent in ResQSwarm AI.",
      "Summarize the verified logistics plan below in clear operator-ready language.",
      "STRICT RULE: Only cite the exact numbers, zone names, warehouses, and routes provided below. Never invent quantities.",
      `Verified Summary: ${deterministicNarrative.operationalSummary}`,
      `Allocations: ${reliefRes.output.allocations.map((a) => `${a.vehicleCallsign} from ${a.warehouseName} to ${a.zoneName} (${a.totalUnits} units, ${a.route.totalMinutes} min)`).join("; ")}`,
      replanContext
        ? `Replan Trigger: ${replanContext.triggerDescription}`
        : "Initial Operational Plan",
    ].join("\n"),
    jsonSchema: {
      type: "object",
      properties: {
        executiveSummary: { type: "string" },
        replanNarrative: { type: "string" },
      },
      required: ["executiveSummary"],
    },
    zodSchema: geminiExplanationOutputSchema,
  });

  if (geminiOrch.ok) {
    usedGeminiOrch = true;
    orchModel = geminiOrch.model;
    finalSummary = geminiOrch.data.executiveSummary;
    if (planDiff && geminiOrch.data.replanNarrative) {
      planDiff.explanationSummary = geminiOrch.data.replanNarrative;
    }
  } else {
    warnings.push(geminiOrch.error);
  }

  const orchEnd = Date.now();
  const orchestratorRecord: AgentExecutionRecord = {
    agentId: "coordination-orchestrator",
    agentName: "Agent F — Coordination Orchestrator",
    order: 6,
    status: usedGeminiOrch ? "completed" : "fallback",
    startedAt: orchStartIso,
    completedAt: new Date(orchEnd).toISOString(),
    durationMs: Math.max(1, orchEnd - orchStart),
    usedGemini: usedGeminiOrch,
    modelUsed: orchModel,
    validationPassed: true,
    summary: `Synthesized Plan v${version}: ${reliefRes.output.allocations.length} active dispatches, ${deterministicNarrative.explanations.length} explainable decisions.`,
    structuredOutput: {
      planId,
      version,
      explanationsCount: deterministicNarrative.explanations.length,
      hasPlanDiff: Boolean(planDiff),
    },
    warnings,
  };

  agentRecords.push(orchestratorRecord);

  return {
    ...draftPlan,
    explanations: deterministicNarrative.explanations,
    agentRecords,
    operationalSummary: finalSummary,
    planDiff,
  };
}
