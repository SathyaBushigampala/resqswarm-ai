import {
  ComputedRoute,
  DisasterType,
  RejectedRouteOption,
  ReliefAllocation,
  RoadNode,
  RoadSegment,
  SupplyQuantities,
  Vehicle,
  Warehouse,
} from "@/types/emergency";
import {
  emptySupplyQuantities,
  SUPPLY_CATEGORIES,
  sumSupplyUnits,
} from "./inventory";
import { PrioritizedZone } from "./prioritization";
import { evaluateRoutesWithRejections } from "./routing";

export interface AllocationPlanResult {
  allocations: ReliefAllocation[];
  unassignedZones: Array<{ zoneId: string; zoneName: string; reason: string }>;
  remainingInventoryByWarehouse: Record<string, SupplyQuantities>;
  totalUnitsAllocated: number;
  vehiclesDeployed: number;
}

export function allocateReliefLogistics(params: {
  rankedZones: PrioritizedZone[];
  warehouses: Warehouse[];
  vehicles: Vehicle[];
  nodes: RoadNode[];
  roadSegments: RoadSegment[];
  disasterType: DisasterType;
}): AllocationPlanResult {
  const { rankedZones, warehouses, vehicles, nodes, roadSegments, disasterType } =
    params;

  // Deep-clone mutable working stock and vehicle availability so we never mutate caller state
  const stockByWarehouse: Record<string, SupplyQuantities> = {};
  for (const wh of warehouses) {
    stockByWarehouse[wh.id] =
      wh.status === "offline"
        ? emptySupplyQuantities()
        : {
            water: Math.max(0, Math.floor(wh.inventory.water)),
            food: Math.max(0, Math.floor(wh.inventory.food)),
            medical: Math.max(0, Math.floor(wh.inventory.medical)),
            rescue: Math.max(0, Math.floor(wh.inventory.rescue)),
          };
  }

  const availableVehicles = new Set(
    vehicles
      .filter(
        (v) =>
          v.status !== "unavailable" &&
          v.maxPayloadUnits > 0 &&
          v.supportedDisasterModes.includes(disasterType)
      )
      .map((v) => v.id)
  );

  const allocations: ReliefAllocation[] = [];
  const unassignedZones: Array<{
    zoneId: string;
    zoneName: string;
    reason: string;
  }> = [];

  for (const zone of rankedZones) {
    const candidateOptions: Array<{
      warehouse: Warehouse;
      vehicle: Vehicle;
      route: ComputedRoute;
      rejected: RejectedRouteOption[];
      allocated: SupplyQuantities;
      allocatedTotal: number;
      score: number;
    }> = [];

    const zoneRejectedReasons: RejectedRouteOption[] = [];

    for (const wh of warehouses) {
      if (wh.status === "offline") continue;
      const whStock = stockByWarehouse[wh.id];
      if (sumSupplyUnits(whStock) === 0) continue;

      const whVehicles = vehicles.filter(
        (v) => v.warehouseId === wh.id && availableVehicles.has(v.id)
      );
      if (whVehicles.length === 0) continue;

      const { bestRoute, rejectedAlternatives } = evaluateRoutesWithRejections(
        wh.nodeId,
        zone.nodeId,
        nodes,
        roadSegments
      );
      zoneRejectedReasons.push(...rejectedAlternatives);

      if (!bestRoute.feasible) {
        zoneRejectedReasons.push({
          routeSummary: `${wh.name} -> ${zone.name}`,
          segmentIds: [],
          reason:
            bestRoute.rejectionReason ??
            `No passable route from ${wh.name} to ${zone.name}.`,
        });
        continue;
      }

      // Pick best vehicle at this warehouse (largest payload capacity that fits demand)
      const sortedVehicles = [...whVehicles].sort(
        (a, b) => b.maxPayloadUnits - a.maxPayloadUnits
      );
      const chosenVehicle = sortedVehicles[0];

      // Compute deterministic allocation respecting BOTH warehouse stock AND vehicle payload
      const allocated = allocateWithinStockAndPayload(
        zone.requiredSupplies,
        whStock,
        chosenVehicle.maxPayloadUnits
      );
      const allocatedTotal = sumSupplyUnits(allocated);
      if (allocatedTotal === 0) continue;

      // Score option: higher fulfillment & shorter ETA win
      const demandTotal = Math.max(1, sumSupplyUnits(zone.requiredSupplies));
      const fulfillmentRatio = allocatedTotal / demandTotal;
      const score = fulfillmentRatio * 100 - bestRoute.totalMinutes * 0.8;

      candidateOptions.push({
        warehouse: wh,
        vehicle: chosenVehicle,
        route: bestRoute,
        rejected: rejectedAlternatives,
        allocated,
        allocatedTotal,
        score,
      });
    }

    if (candidateOptions.length === 0) {
      const reason =
        zoneRejectedReasons.length > 0
          ? zoneRejectedReasons[0].reason
          : "No operational warehouse with available vehicle and inventory can reach this zone.";
      unassignedZones.push({
        zoneId: zone.id,
        zoneName: zone.name,
        reason,
      });
      continue;
    }

    candidateOptions.sort((a, b) => b.score - a.score);
    const best = candidateOptions[0];

    // Add rejected warehouse options as explainability records
    for (let i = 1; i < candidateOptions.length; i++) {
      const alt = candidateOptions[i];
      best.rejected.push({
        routeSummary: `${alt.warehouse.name} via ${alt.route.steps.map((s) => s.segmentName).join(" -> ")}`,
        segmentIds: alt.route.steps.map((s) => s.segmentId),
        reason: `Suboptimal alternative (${alt.route.totalMinutes} min, ${alt.allocatedTotal} units vs ${best.route.totalMinutes} min, ${best.allocatedTotal} units from ${best.warehouse.name}).`,
      });
    }

    // Deduct stock and mark vehicle dispatched
    const whStock = stockByWarehouse[best.warehouse.id];
    for (const cat of SUPPLY_CATEGORIES) {
      whStock[cat] -= best.allocated[cat];
    }
    availableVehicles.delete(best.vehicle.id);

    const unmetDemand: SupplyQuantities = {
      water: Math.max(0, zone.requiredSupplies.water - best.allocated.water),
      food: Math.max(0, zone.requiredSupplies.food - best.allocated.food),
      medical: Math.max(
        0,
        zone.requiredSupplies.medical - best.allocated.medical
      ),
      rescue: Math.max(0, zone.requiredSupplies.rescue - best.allocated.rescue),
    };

    const hasReroute = best.rejected.some((r) =>
      r.reason.startsWith("Rejected:")
    );

    allocations.push({
      id: `alloc-${zone.id}`,
      zoneId: zone.id,
      zoneName: zone.name,
      warehouseId: best.warehouse.id,
      warehouseName: best.warehouse.name,
      vehicleId: best.vehicle.id,
      vehicleCallsign: best.vehicle.callsign,
      allocatedSupplies: best.allocated,
      totalUnits: best.allocatedTotal,
      unmetDemand,
      route: best.route,
      rejectedAlternatives: best.rejected,
      deliveryStatus: hasReroute ? "rerouted" : "scheduled",
      decisionRationale: `Dispatched ${best.vehicle.callsign} from ${best.warehouse.name} (${best.route.totalDistanceKm} km, ~${best.route.totalMinutes} min) carrying ${best.allocatedTotal} relief units for ${zone.priorityTier} priority zone (score ${zone.priorityScore}).`,
    });
  }

  return {
    allocations,
    unassignedZones,
    remainingInventoryByWarehouse: stockByWarehouse,
    totalUnitsAllocated: allocations.reduce((s, a) => s + a.totalUnits, 0),
    vehiclesDeployed: allocations.length,
  };
}

/**
 * Allocates supplies deterministically in life-safety priority order:
 * medical -> water -> food -> rescue, strictly bounded by warehouse stock and vehicle payload.
 */
export function allocateWithinStockAndPayload(
  demand: SupplyQuantities,
  stock: SupplyQuantities,
  maxPayloadUnits: number
): SupplyQuantities {
  const allocated = emptySupplyQuantities();
  let remainingCapacity = Math.max(0, Math.floor(maxPayloadUnits));

  const priorityOrder: Array<keyof SupplyQuantities> = [
    "medical",
    "water",
    "rescue",
    "food",
  ];

  for (const cat of priorityOrder) {
    if (remainingCapacity <= 0) break;
    const needed = Math.max(0, Math.floor(demand[cat]));
    const available = Math.max(0, Math.floor(stock[cat]));
    const grant = Math.min(needed, available, remainingCapacity);
    allocated[cat] = grant;
    remainingCapacity -= grant;
  }

  return allocated;
}
