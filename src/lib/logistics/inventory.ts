import {
  AffectedZone,
  ShortageReport,
  SupplyCategory,
  SupplyQuantities,
  Warehouse,
} from "@/types/emergency";

export const SUPPLY_CATEGORIES: SupplyCategory[] = [
  "water",
  "food",
  "medical",
  "rescue",
];

export function emptySupplyQuantities(): SupplyQuantities {
  return { water: 0, food: 0, medical: 0, rescue: 0 };
}

export function sumSupplyUnits(q: SupplyQuantities): number {
  return q.water + q.food + q.medical + q.rescue;
}

export function aggregateAvailableInventory(
  warehouses: Warehouse[]
): SupplyQuantities {
  const totals = emptySupplyQuantities();
  for (const wh of warehouses) {
    if (wh.status === "offline") continue;
    for (const cat of SUPPLY_CATEGORIES) {
      totals[cat] += Math.max(0, Math.floor(wh.inventory[cat]));
    }
  }
  return totals;
}

export function aggregateRequiredSupplies(
  zones: AffectedZone[]
): SupplyQuantities {
  const totals = emptySupplyQuantities();
  for (const zone of zones) {
    for (const cat of SUPPLY_CATEGORIES) {
      totals[cat] += Math.max(0, Math.floor(zone.requiredSupplies[cat]));
    }
  }
  return totals;
}

export function detectSupplyShortages(
  warehouses: Warehouse[],
  zones: AffectedZone[]
): {
  available: SupplyQuantities;
  required: SupplyQuantities;
  shortages: ShortageReport[];
  feasibleFulfillmentRatio: number;
} {
  const available = aggregateAvailableInventory(warehouses);
  const required = aggregateRequiredSupplies(zones);
  const shortages: ShortageReport[] = [];

  for (const cat of SUPPLY_CATEGORIES) {
    if (required[cat] > available[cat]) {
      shortages.push({
        category: cat,
        totalRequired: required[cat],
        totalAvailable: available[cat],
        deficit: required[cat] - available[cat],
        affectedZoneIds: zones
          .filter((z) => z.requiredSupplies[cat] > 0)
          .map((z) => z.id),
      });
    }
  }

  const totalReq = sumSupplyUnits(required);
  const totalCovered = SUPPLY_CATEGORIES.reduce(
    (sum, cat) => sum + Math.min(available[cat], required[cat]),
    0
  );
  const feasibleFulfillmentRatio =
    totalReq === 0 ? 1 : Math.round((totalCovered / totalReq) * 1000) / 1000;

  return {
    available,
    required,
    shortages,
    feasibleFulfillmentRatio,
  };
}
