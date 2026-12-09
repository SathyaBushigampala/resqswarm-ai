import {
  AgentExecutionRecord,
  AffectedZone,
  ComputedRoute,
  EmergencyIncident,
  ImpactAssessmentOutput,
  InventoryIntelligenceOutput,
  RejectedRouteOption,
  ReliefPlanningOutput,
  RoadNode,
  RoadSegment,
  RouteIntelligenceOutput,
  SituationIntelligenceOutput,
  Vehicle,
  Warehouse,
} from "@/types/emergency";
import { allocateReliefLogistics } from "@/lib/logistics/allocation";
import { detectSupplyShortages, SUPPLY_CATEGORIES } from "@/lib/logistics/inventory";
import { PrioritizedZone, rankAffectedZones } from "@/lib/logistics/prioritization";
import { evaluateRoutesWithRejections } from "@/lib/logistics/routing";
import { geminiSituationOutputSchema } from "@/lib/validation/schemas";
import { runStructuredGeminiTask } from "./gemini-client";

export interface AgentResult<T> {
  output: T;
  record: AgentExecutionRecord;
}

function buildDeterministicSituation(
  incident: EmergencyIncident
): SituationIntelligenceOutput {
  const hazardByType: Record<EmergencyIncident["disasterType"], string[]> = {
    flood: [
      "Low-lying arterial road submersion and bridge approach washouts",
      "Contaminated drinking water supplies requiring bottled/potable dispatch",
      "Substation power outages impacting shelter cold-chain medical units",
    ],
    earthquake: [
      "Structural collapse along older bridge approaches and masonry wards",
      "Gas/utility line ruptures requiring immediate rescue equipment",
      "Aftershock instability on primary highway overpasses",
    ],
    cyclone: [
      "Storm-surge inundation across coastal creeks and low-elevation shelters",
      "Downed power/telecom corridors isolating outlying depots",
      "High-wind debris blocking secondary arterial routes",
    ],
    wildfire: [
      "Rapidly shifting smoke and thermal fronts closing downwind corridors",
      "Respiratory medical surge at staging shelters",
      "Water tanker staging pressure on perimeter hydrants",
    ],
    landslide: [
      "Slope failure severing valley access corridors",
      "Cut-off settlements requiring high-clearance or alternate ridge routes",
      "Secondary rainfall saturation risk",
    ],
    industrial: [
      "Hazardous plume exclusion perimeter around primary transport nodes",
      "Specialized medical decontamination kit surge",
      "Mandatory upwind routing constraints for relief convoys",
    ],
  };

  return {
    normalizedDisasterType: incident.disasterType,
    severity: incident.severity,
    operationalSummary: `Level ${incident.severity}/5 ${incident.disasterType.toUpperCase()} incident in ${incident.regionName}: ${incident.description}`,
    keyHazards: hazardByType[incident.disasterType],
    immediateDirectives: [
      "Prioritize CRITICAL-tier zones with high population density and restricted access.",
      "Dispatch life-saving medical and potable water units ahead of bulk food rations.",
      "Continuously monitor flood-risk bridges and pre-stage bypass corridors.",
    ],
    aiSource: "deterministic",
  };
}

// Agent A — Situation Intelligence
export async function runSituationIntelligenceAgent(
  incident: EmergencyIncident
): Promise<AgentResult<SituationIntelligenceOutput>> {
  const started = Date.now();
  const startedAt = new Date(started).toISOString();
  const warnings: string[] = [];

  const geminiResult = await runStructuredGeminiTask({
    namespace: "situation-intelligence",
    cachePayload: {
      id: incident.id,
      type: incident.disasterType,
      severity: incident.severity,
      description: incident.description,
      regionName: incident.regionName,
    },
    prompt: [
      "You are the Situation Intelligence Agent in ResQSwarm AI.",
      "Analyze this emergency incident report and produce a concise, factual operational brief.",
      "Do NOT invent inventory numbers, road names, or vehicle IDs.",
      `Title: ${incident.title}`,
      `Disaster Type: ${incident.disasterType}`,
      `Severity: ${incident.severity}/5`,
      `Region: ${incident.regionName}`,
      `Description: ${incident.description}`,
    ].join("\n"),
    jsonSchema: {
      type: "object",
      properties: {
        operationalSummary: { type: "string" },
        keyHazards: { type: "array", items: { type: "string" } },
        immediateDirectives: { type: "array", items: { type: "string" } },
      },
      required: ["operationalSummary", "keyHazards", "immediateDirectives"],
    },
    zodSchema: geminiSituationOutputSchema,
  });

  const base = buildDeterministicSituation(incident);
  let output: SituationIntelligenceOutput = base;
  let usedGemini = false;
  let modelUsed = "deterministic-rules-v1";

  if (geminiResult.ok) {
    usedGemini = true;
    modelUsed = geminiResult.model;
    output = {
      normalizedDisasterType: incident.disasterType,
      severity: incident.severity,
      operationalSummary: geminiResult.data.operationalSummary,
      keyHazards: geminiResult.data.keyHazards,
      immediateDirectives: geminiResult.data.immediateDirectives,
      aiSource: "gemini",
    };
  } else {
    warnings.push(geminiResult.error);
  }

  const completed = Date.now();
  return {
    output,
    record: {
      agentId: "situation-intelligence",
      agentName: "Agent A — Situation Intelligence",
      order: 1,
      status: usedGemini ? "completed" : "fallback",
      startedAt,
      completedAt: new Date(completed).toISOString(),
      durationMs: Math.max(1, completed - started),
      usedGemini,
      modelUsed,
      validationPassed: true,
      summary: `Parsed Level ${incident.severity}/5 ${incident.disasterType} context with ${output.keyHazards.length} identified hazards.`,
      structuredOutput: output,
      warnings,
    },
  };
}

// Agent B — Impact Assessment
export function runImpactAssessmentAgent(
  incident: EmergencyIncident,
  zones: AffectedZone[]
): AgentResult<{
  output: ImpactAssessmentOutput;
  rankedZones: PrioritizedZone[];
}> {
  const started = Date.now();
  const startedAt = new Date(started).toISOString();

  const rankedZones = rankAffectedZones(zones, incident.severity);
  const totalAffectedPopulation = rankedZones.reduce(
    (sum, z) => sum + z.estimatedPopulation,
    0
  );
  const criticalZoneCount = rankedZones.filter(
    (z) => z.priorityTier === "CRITICAL"
  ).length;

  const output: ImpactAssessmentOutput = {
    rankedZones: rankedZones.map((z) => ({
      zoneId: z.id,
      zoneName: z.name,
      estimatedPopulation: z.estimatedPopulation,
      priorityScore: z.priorityScore,
      priorityTier: z.priorityTier,
      rationale: z.priorityReasons.join("; "),
    })),
    totalAffectedPopulation,
    criticalZoneCount,
  };

  const completed = Date.now();
  return {
    output: { output, rankedZones },
    record: {
      agentId: "impact-assessment",
      agentName: "Agent B — Impact Assessment",
      order: 2,
      status: "completed",
      startedAt,
      completedAt: new Date(completed).toISOString(),
      durationMs: Math.max(1, completed - started),
      usedGemini: false,
      modelUsed: "deterministic-scoring-v1",
      validationPassed: true,
      summary: `Ranked ${rankedZones.length} zones (${criticalZoneCount} CRITICAL, ${totalAffectedPopulation.toLocaleString("en-US")} total affected).`,
      structuredOutput: output,
      warnings: [],
    },
  };
}

// Agent C — Inventory Intelligence
export function runInventoryIntelligenceAgent(
  warehouses: Warehouse[],
  rankedZones: PrioritizedZone[]
): AgentResult<InventoryIntelligenceOutput> {
  const started = Date.now();
  const startedAt = new Date(started).toISOString();

  const { available, required, shortages, feasibleFulfillmentRatio } =
    detectSupplyShortages(warehouses, rankedZones);

  const recommendations: string[] = [];
  if (shortages.length === 0) {
    recommendations.push(
      "Aggregate depot stock covers 100% of current zone demand; prioritize payload-balanced dispatch."
    );
  } else {
    for (const s of shortages) {
      recommendations.push(
        `Deficit of ${s.deficit.toLocaleString("en-US")} ${s.category} units (${s.totalAvailable.toLocaleString("en-US")} available vs ${s.totalRequired.toLocaleString("en-US")} required) — ration toward CRITICAL-tier zones first.`
      );
    }
  }

  for (const cat of SUPPLY_CATEGORIES) {
    if (available[cat] > 0 && required[cat] > 0 && available[cat] < required[cat]) {
      recommendations.push(
        `Request emergency mutual-aid replenishment for ${cat} (+${(required[cat] - available[cat]).toLocaleString("en-US")} units).`
      );
    }
  }

  const output: InventoryIntelligenceOutput = {
    availableTotals: available,
    requiredTotals: required,
    shortages,
    feasibleFulfillmentRatio,
    recommendations,
  };

  const completed = Date.now();
  return {
    output,
    record: {
      agentId: "inventory-intelligence",
      agentName: "Agent C — Inventory Intelligence",
      order: 3,
      status: "completed",
      startedAt,
      completedAt: new Date(completed).toISOString(),
      durationMs: Math.max(1, completed - started),
      usedGemini: false,
      modelUsed: "deterministic-ledger-v1",
      validationPassed: true,
      summary:
        shortages.length === 0
          ? "All supply categories within available stock capacity."
          : `Detected ${shortages.length} supply category shortage(s); fulfillment ratio ${Math.round(feasibleFulfillmentRatio * 100)}%.`,
      structuredOutput: output,
      warnings: shortages.map(
        (s) => `${s.category.toUpperCase()} deficit: ${s.deficit} units`
      ),
    },
  };
}

// Agent D — Route Intelligence
export function runRouteIntelligenceAgent(params: {
  warehouses: Warehouse[];
  rankedZones: PrioritizedZone[];
  nodes: RoadNode[];
  roadSegments: RoadSegment[];
}): AgentResult<RouteIntelligenceOutput> {
  const started = Date.now();
  const startedAt = new Date(started).toISOString();

  const warehouseToZoneRoutes: Record<string, ComputedRoute> = {};
  const rejectedOptions: RejectedRouteOption[] = [];
  let feasibleRoutesCount = 0;

  for (const wh of params.warehouses) {
    if (wh.status === "offline") continue;
    for (const zone of params.rankedZones) {
      const { bestRoute, rejectedAlternatives } = evaluateRoutesWithRejections(
        wh.nodeId,
        zone.nodeId,
        params.nodes,
        params.roadSegments
      );
      warehouseToZoneRoutes[`${wh.id}:${zone.id}`] = bestRoute;
      if (bestRoute.feasible) feasibleRoutesCount++;
      rejectedOptions.push(...rejectedAlternatives);
    }
  }

  const blockedSegments = params.roadSegments
    .filter((s) => s.status === "blocked")
    .map((s) => ({
      id: s.id,
      name: s.name,
      reason: s.blockReason ?? "Blocked corridor",
    }));

  const output: RouteIntelligenceOutput = {
    feasibleRoutesCount,
    blockedSegments,
    warehouseToZoneRoutes,
    rejectedOptions,
  };

  const completed = Date.now();
  return {
    output,
    record: {
      agentId: "route-intelligence",
      agentName: "Agent D — Route Intelligence",
      order: 4,
      status: "completed",
      startedAt,
      completedAt: new Date(completed).toISOString(),
      durationMs: Math.max(1, completed - started),
      usedGemini: false,
      modelUsed: "dijkstra-graph-v1",
      validationPassed: true,
      summary: `Evaluated ${feasibleRoutesCount} feasible warehouse-to-zone paths; ${blockedSegments.length} blocked corridor(s) avoided.`,
      structuredOutput: {
        feasibleRoutesCount,
        blockedSegments,
        rejectedOptionsCount: rejectedOptions.length,
      },
      warnings: blockedSegments.map(
        (b) => `Blocked: ${b.name} (${b.reason})`
      ),
    },
  };
}

// Agent E — Relief Planning
export function runReliefPlanningAgent(params: {
  incident: EmergencyIncident;
  rankedZones: PrioritizedZone[];
  warehouses: Warehouse[];
  vehicles: Vehicle[];
  nodes: RoadNode[];
  roadSegments: RoadSegment[];
}): AgentResult<ReliefPlanningOutput> {
  const started = Date.now();
  const startedAt = new Date(started).toISOString();

  const plan = allocateReliefLogistics({
    rankedZones: params.rankedZones,
    warehouses: params.warehouses,
    vehicles: params.vehicles,
    nodes: params.nodes,
    roadSegments: params.roadSegments,
    disasterType: params.incident.disasterType,
  });

  const output: ReliefPlanningOutput = {
    allocations: plan.allocations,
    unassignedZones: plan.unassignedZones,
    totalUnitsAllocated: plan.totalUnitsAllocated,
    vehiclesDeployed: plan.vehiclesDeployed,
  };

  const completed = Date.now();
  return {
    output,
    record: {
      agentId: "relief-planning",
      agentName: "Agent E — Relief Planning",
      order: 5,
      status: "completed",
      startedAt,
      completedAt: new Date(completed).toISOString(),
      durationMs: Math.max(1, completed - started),
      usedGemini: false,
      modelUsed: "deterministic-allocator-v1",
      validationPassed: true,
      summary: `Allocated ${output.totalUnitsAllocated.toLocaleString("en-US")} relief units across ${output.vehiclesDeployed} vehicle(s); ${output.unassignedZones.length} unassigned zone(s).`,
      structuredOutput: {
        allocationsCount: output.allocations.length,
        totalUnitsAllocated: output.totalUnitsAllocated,
        vehiclesDeployed: output.vehiclesDeployed,
        unassignedZones: output.unassignedZones,
      },
      warnings: output.unassignedZones.map(
        (u) => `Unassigned ${u.zoneName}: ${u.reason}`
      ),
    },
  };
}
