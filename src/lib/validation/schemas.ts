import { z } from "zod";

export const disasterTypeSchema = z.enum([
  "flood",
  "earthquake",
  "cyclone",
  "wildfire",
  "landslide",
  "industrial",
]);

export const severityLevelSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
]);

export const supplyQuantitiesSchema = z.object({
  water: z.number().finite().min(0).max(1_000_000),
  food: z.number().finite().min(0).max(1_000_000),
  medical: z.number().finite().min(0).max(1_000_000),
  rescue: z.number().finite().min(0).max(1_000_000),
});

export const geoPointSchema = z.object({
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
});

export function sanitizePlainText(input: string, maxLen = 400): string {
  return input
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

export const createIncidentInputSchema = z.object({
  title: z
    .string()
    .min(3, "Incident title must be at least 3 characters")
    .max(120, "Incident title must be at most 120 characters")
    .transform((v) => sanitizePlainText(v, 120)),
  disasterType: disasterTypeSchema,
  severity: z.coerce
    .number()
    .int()
    .min(1)
    .max(5)
    .transform((v) => v as 1 | 2 | 3 | 4 | 5),
  regionName: z
    .string()
    .min(2)
    .max(100)
    .transform((v) => sanitizePlainText(v, 100)),
  description: z
    .string()
    .min(10, "Description must be at least 10 characters")
    .max(1000)
    .transform((v) => sanitizePlainText(v, 1000)),
  zoneName: z
    .string()
    .min(2)
    .max(80)
    .transform((v) => sanitizePlainText(v, 80))
    .optional(),
  estimatedPopulation: z.coerce.number().int().min(50).max(5_000_000).optional(),
  requiredSupplies: supplyQuantitiesSchema.optional(),
});

export const replanRequestSchema = z.object({
  incidentId: z.string().min(1).max(80),
  triggerType: z.enum([
    "road_blockage",
    "vehicle_unavailable",
    "inventory_shortage",
    "new_affected_zone",
    "severity_escalation",
  ]),
  targetId: z.string().min(1).max(80).optional(),
  reason: z
    .string()
    .min(3)
    .max(300)
    .transform((v) => sanitizePlainText(v, 300))
    .optional(),
  newZone: z
    .object({
      name: z.string().min(2).max(80).transform((v) => sanitizePlainText(v, 80)),
      estimatedPopulation: z.coerce.number().int().min(100).max(1_000_000),
      urgencyIndex: z.coerce.number().int().min(1).max(100),
      requiredSupplies: supplyQuantitiesSchema,
    })
    .optional(),
  newSeverity: z.coerce
    .number()
    .int()
    .min(1)
    .max(5)
    .transform((v) => v as 1 | 2 | 3 | 4 | 5)
    .optional(),
  shortageDelta: supplyQuantitiesSchema.optional(),
});

export const runSwarmSchema = z.object({
  incidentId: z.string().min(1).max(80).optional(),
  scenario: z.any().optional(),
});

export const geminiSituationOutputSchema = z.object({
  operationalSummary: z.string().min(10).max(600),
  keyHazards: z.array(z.string().min(3).max(160)).min(1).max(5),
  immediateDirectives: z.array(z.string().min(3).max(180)).min(1).max(5),
});

export const geminiExplanationOutputSchema = z.object({
  executiveSummary: z.string().min(10).max(700),
  replanNarrative: z.string().min(10).max(500).optional(),
});
