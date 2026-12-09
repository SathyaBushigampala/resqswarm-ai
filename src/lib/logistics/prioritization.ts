import {
  AffectedZone,
  PriorityTier,
  SeverityLevel,
} from "@/types/emergency";

export interface PrioritizedZone extends AffectedZone {
  priorityScore: number;
  priorityTier: PriorityTier;
  priorityReasons: string[];
}

export function computeZonePriorityScore(
  zone: AffectedZone,
  incidentSeverity: SeverityLevel
): { score: number; tier: PriorityTier; reasons: string[] } {
  const reasons: string[] = [];

  // Weighted deterministic formula (0 - 100 scale, capped)
  const urgencyComponent = Math.min(45, (zone.urgencyIndex / 100) * 45);
  const severityComponent = (incidentSeverity / 5) * 20;
  const populationNormalized = Math.min(1, zone.estimatedPopulation / 25000);
  const populationComponent = populationNormalized * 20;

  const accessPenalty =
    zone.accessStatus === "cut_off"
      ? 10
      : zone.accessStatus === "restricted"
        ? 6
        : 0;

  const shelterRatio =
    zone.shelterCapacity > 0
      ? Math.min(1, zone.occupiedShelter / zone.shelterCapacity)
      : 0;
  const shelterComponent = shelterRatio * 5;

  const rawScore =
    urgencyComponent +
    severityComponent +
    populationComponent +
    accessPenalty +
    shelterComponent;
  const score = Math.round(Math.min(100, rawScore) * 10) / 10;

  let tier: PriorityTier = "LOW";
  if (score >= 78) tier = "CRITICAL";
  else if (score >= 60) tier = "HIGH";
  else if (score >= 40) tier = "MEDIUM";

  reasons.push(`Urgency index ${zone.urgencyIndex}/100`);
  reasons.push(`Population ${zone.estimatedPopulation.toLocaleString("en-US")}`);
  if (zone.accessStatus !== "accessible") {
    reasons.push(`Access is ${zone.accessStatus.replace("_", " ")}`);
  }
  if (shelterRatio >= 0.85) {
    reasons.push(`Shelter occupancy at ${Math.round(shelterRatio * 100)}%`);
  }

  return { score, tier, reasons };
}

export function rankAffectedZones(
  zones: AffectedZone[],
  incidentSeverity: SeverityLevel
): PrioritizedZone[] {
  return zones
    .map((zone) => {
      const { score, tier, reasons } = computeZonePriorityScore(
        zone,
        incidentSeverity
      );
      return {
        ...zone,
        priorityScore: score,
        priorityTier: tier,
        priorityReasons: reasons,
      };
    })
    .sort((a, b) => {
      if (b.priorityScore !== a.priorityScore) {
        return b.priorityScore - a.priorityScore;
      }
      return b.estimatedPopulation - a.estimatedPopulation;
    });
}
