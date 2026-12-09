import {
  AffectedZone,
  EmergencyScenarioState,
  PlanDiff,
  ReplanTriggerType,
  ResponsePlan,
  SeverityLevel,
  SupplyQuantities,
} from "@/types/emergency";
import { SUPPLY_CATEGORIES } from "./inventory";

export interface ReplanMutationPayload {
  triggerType: ReplanTriggerType;
  targetId?: string;
  reason?: string;
  newZone?: {
    name: string;
    estimatedPopulation: number;
    urgencyIndex: number;
    requiredSupplies: SupplyQuantities;
  };
  newSeverity?: SeverityLevel;
  shortageDelta?: SupplyQuantities;
}

export function applyDisruptionToScenario(
  state: EmergencyScenarioState,
  payload: ReplanMutationPayload
): {
  nextState: EmergencyScenarioState;
  triggerDescription: string;
} {
  const cloned: EmergencyScenarioState = structuredClone(state);
  cloned.incident.status = "replanning";

  switch (payload.triggerType) {
    case "road_blockage": {
      const targetSeg =
        cloned.roadSegments.find((s) => s.id === payload.targetId) ??
        cloned.roadSegments.find((s) => s.status === "open");
      if (!targetSeg) {
        throw new Error("No open road segment found to block.");
      }
      targetSeg.status = "blocked";
      targetSeg.blockReason =
        payload.reason ?? "Bridge abutment submerged by rising floodwaters";
      return {
        nextState: cloned,
        triggerDescription: `Road segment "${targetSeg.name}" blocked: ${targetSeg.blockReason}`,
      };
    }

    case "vehicle_unavailable": {
      const targetVeh =
        cloned.vehicles.find((v) => v.id === payload.targetId) ??
        cloned.vehicles.find((v) => v.status !== "unavailable");
      if (!targetVeh) {
        throw new Error("No active vehicle found to mark unavailable.");
      }
      targetVeh.status = "unavailable";
      return {
        nextState: cloned,
        triggerDescription: `Vehicle "${targetVeh.callsign}" marked unavailable (${payload.reason ?? "mechanical fault in floodwater"})`,
      };
    }

    case "inventory_shortage": {
      const targetWh =
        cloned.warehouses.find((w) => w.id === payload.targetId) ??
        cloned.warehouses[0];
      if (!targetWh) {
        throw new Error("No warehouse found for inventory shortage.");
      }
      const delta = payload.shortageDelta ?? {
        water: Math.floor(targetWh.inventory.water * 0.55),
        food: Math.floor(targetWh.inventory.food * 0.45),
        medical: Math.floor(targetWh.inventory.medical * 0.5),
        rescue: Math.floor(targetWh.inventory.rescue * 0.4),
      };
      for (const cat of SUPPLY_CATEGORIES) {
        targetWh.inventory[cat] = Math.max(
          0,
          targetWh.inventory[cat] - Math.max(0, delta[cat])
        );
      }
      return {
        nextState: cloned,
        triggerDescription: `Supply loss at "${targetWh.name}" (${payload.reason ?? "water seepage damaged ground-level pallets"})`,
      };
    }

    case "new_affected_zone": {
      const id = `zone-emerg-${cloned.zones.length + 1}`;
      const nodeId = `node-jct-adyar`; // attach to closest junction or create new zone node
      const spec = payload.newZone ?? {
        name: "Taramani Tech Corridor Ward",
        estimatedPopulation: 16200,
        urgencyIndex: 89,
        requiredSupplies: {
          water: 2100,
          food: 1600,
          medical: 420,
          rescue: 95,
        },
      };
      const newZoneNodeId = `node-${id}`;
      cloned.nodes.push({
        id: newZoneNodeId,
        label: spec.name,
        kind: "zone",
        coordinates: { lat: 12.989, lng: 80.246 },
      });
      cloned.roadSegments.push({
        id: `seg-omr-${id}`,
        fromNodeId: "node-jct-omr",
        toNodeId: newZoneNodeId,
        name: `${spec.name} Access Link`,
        distanceKm: 3.1,
        baseTravelMinutes: 8,
        status: "open",
        floodRisk: "moderate",
      });
      cloned.roadSegments.push({
        id: `seg-adyar-${id}`,
        fromNodeId: nodeId,
        toNodeId: newZoneNodeId,
        name: `${spec.name} North Connector`,
        distanceKm: 2.9,
        baseTravelMinutes: 8,
        status: "open",
        floodRisk: "high",
      });
      const newZone: AffectedZone = {
        id,
        incidentId: cloned.incident.id,
        name: spec.name,
        nodeId: newZoneNodeId,
        coordinates: { lat: 12.989, lng: 80.246 },
        estimatedPopulation: spec.estimatedPopulation,
        urgencyIndex: spec.urgencyIndex,
        priorityTier: "CRITICAL",
        priorityScore: 0,
        requiredSupplies: spec.requiredSupplies,
        shelterCapacity: 1900,
        occupiedShelter: 1750,
        accessStatus: "restricted",
        notes: payload.reason ?? "New flash-flood breach reported by field sensors.",
      };
      cloned.zones.push(newZone);
      return {
        nextState: cloned,
        triggerDescription: `New affected zone detected: "${spec.name}" (${spec.estimatedPopulation.toLocaleString("en-US")} residents, urgency ${spec.urgencyIndex}/100)`,
      };
    }

    case "severity_escalation": {
      const nextSeverity: SeverityLevel =
        payload.newSeverity ??
        (Math.min(5, cloned.incident.severity + 1) as SeverityLevel);
      cloned.incident.severity = nextSeverity;
      for (const zone of cloned.zones) {
        zone.urgencyIndex = Math.min(100, zone.urgencyIndex + 6);
        zone.requiredSupplies = {
          water: Math.round(zone.requiredSupplies.water * 1.15),
          food: Math.round(zone.requiredSupplies.food * 1.15),
          medical: Math.round(zone.requiredSupplies.medical * 1.2),
          rescue: Math.round(zone.requiredSupplies.rescue * 1.2),
        };
      }
      return {
        nextState: cloned,
        triggerDescription: `Incident severity escalated to Level ${nextSeverity}/5 (${payload.reason ?? "upstream reservoir emergency release"})`,
      };
    }
  }
}

export function computePlanDiff(params: {
  previousPlan: ResponsePlan;
  revisedPlan: ResponsePlan;
  triggerType: ReplanTriggerType;
  triggerDescription: string;
}): PlanDiff {
  const { previousPlan, revisedPlan, triggerType, triggerDescription } = params;

  const prevByZone = new Map(
    previousPlan.relief.allocations.map((a) => [a.zoneId, a])
  );
  const nextByZone = new Map(
    revisedPlan.relief.allocations.map((a) => [a.zoneId, a])
  );

  const allZoneIds = new Set([...prevByZone.keys(), ...nextByZone.keys()]);
  const affectedAllocationIds: string[] = [];
  const routeChanges: PlanDiff["routeChanges"] = [];
  const allocationChanges: PlanDiff["allocationChanges"] = [];

  for (const zoneId of allZoneIds) {
    const prev = prevByZone.get(zoneId);
    const next = nextByZone.get(zoneId);

    const prevRoute = prev
      ? prev.route.steps.map((s) => s.segmentName)
      : [];
    const nextRoute = next
      ? next.route.steps.map((s) => s.segmentName)
      : [];

    const prevSig = prevRoute.join("|");
    const nextSig = nextRoute.join("|");
    const zoneName = next?.zoneName ?? prev?.zoneName ?? zoneId;

    let routeStatus: PlanDiff["routeChanges"][number]["status"] = "unchanged";
    if (!prev && next) {
      routeStatus = "new_assignment";
    } else if (prev && !next) {
      routeStatus = "blocked";
    } else if (prevSig !== nextSig || prev?.warehouseId !== next?.warehouseId) {
      routeStatus = "rerouted";
    }

    if (routeStatus !== "unchanged") {
      affectedAllocationIds.push(next?.id ?? prev?.id ?? zoneId);
    }

    routeChanges.push({
      zoneId,
      zoneName,
      previousRoute: prevRoute,
      newRoute: nextRoute,
      previousMinutes: prev?.route.totalMinutes ?? 0,
      newMinutes: next?.route.totalMinutes ?? 0,
      status: routeStatus,
    });

    const prevUnits = prev?.totalUnits ?? 0;
    const newUnits = next?.totalUnits ?? 0;

    if (
      prevUnits !== newUnits ||
      prev?.warehouseName !== next?.warehouseName ||
      routeStatus !== "unchanged"
    ) {
      allocationChanges.push({
        zoneId,
        zoneName,
        previousUnits: prevUnits,
        newUnits,
        previousWarehouse: prev?.warehouseName ?? "Unassigned",
        newWarehouse: next?.warehouseName ?? "Unassigned",
        deltaUnits: newUnits - prevUnits,
      });
    }
  }

  const reroutedCount = routeChanges.filter(
    (r) => r.status === "rerouted"
  ).length;
  const blockedCount = routeChanges.filter((r) => r.status === "blocked").length;

  const explanationSummary =
    `Automatic replanning resolved "${triggerDescription}". ` +
    `${reroutedCount} delivery route(s) recalculated, ${blockedCount} zone(s) awaiting alternate capacity, ` +
    `total allocated relief units: ${revisedPlan.relief.totalUnitsAllocated.toLocaleString("en-US")}.`;

  return {
    triggerType,
    triggerDescription,
    timestamp: new Date().toISOString(),
    affectedAllocationIds,
    routeChanges,
    allocationChanges,
    reasonForChange: triggerDescription,
    explanationSummary,
  };
}
