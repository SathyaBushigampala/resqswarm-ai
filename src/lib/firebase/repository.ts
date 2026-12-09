import {
  EmergencyIncident,
  EmergencyScenarioState,
  ResponsePlan,
} from "@/types/emergency";
import {
  createFloodDemoScenario,
  DEMO_INCIDENT_ID,
} from "@/lib/data/seed-scenario";
import { getAdminFirestore } from "./server";

// Deterministic server-side scenario store (pre-populated with hackathon flood demo)
const scenarioStore = new Map<string, EmergencyScenarioState>();

function ensureInitialized() {
  if (!scenarioStore.has(DEMO_INCIDENT_ID)) {
    scenarioStore.set(DEMO_INCIDENT_ID, createFloodDemoScenario());
  }
}

export function listScenarios(): EmergencyIncident[] {
  ensureInitialized();
  return Array.from(scenarioStore.values()).map((s) => s.incident);
}

export async function getScenario(
  incidentId = DEMO_INCIDENT_ID
): Promise<EmergencyScenarioState | null> {
  ensureInitialized();
  const local = scenarioStore.get(incidentId);
  if (local) return structuredClone(local);

  const db = getAdminFirestore();
  if (db) {
    const snap = await db.collection("incidents").doc(incidentId).get();
    if (snap.exists) {
      const data = snap.data() as { scenario?: EmergencyScenarioState } | undefined;
      if (data?.scenario) {
        scenarioStore.set(incidentId, data.scenario);
        return structuredClone(data.scenario);
      }
    }
  }
  return null;
}

export async function saveScenario(
  state: EmergencyScenarioState,
  ownerId?: string
): Promise<void> {
  ensureInitialized();
  const copy = structuredClone(state);
  if (ownerId && !copy.incident.ownerId) {
    copy.incident.ownerId = ownerId;
  }
  scenarioStore.set(copy.incident.id, copy);

  const db = getAdminFirestore();
  if (!db) return;

  const batch = db.batch();
  const incidentRef = db.collection("incidents").doc(copy.incident.id);
  batch.set(incidentRef, {
    ...copy.incident,
    ownerId: copy.incident.ownerId ?? "system",
    updatedAt: new Date().toISOString(),
  });

  for (const zone of copy.zones) {
    batch.set(db.collection("affectedZones").doc(zone.id), {
      ...zone,
      ownerId: copy.incident.ownerId ?? "system",
    });
  }

  for (const wh of copy.warehouses) {
    batch.set(db.collection("warehouses").doc(wh.id), {
      ...wh,
      incidentId: copy.incident.id,
      ownerId: copy.incident.ownerId ?? "system",
    });
  }

  for (const veh of copy.vehicles) {
    batch.set(db.collection("vehicles").doc(veh.id), {
      ...veh,
      incidentId: copy.incident.id,
      ownerId: copy.incident.ownerId ?? "system",
    });
  }

  if (copy.currentPlan) {
    await persistResponsePlan(copy.currentPlan, copy.incident.ownerId ?? "system");
  }

  await batch.commit();
}

export async function persistResponsePlan(
  plan: ResponsePlan,
  ownerId = "system"
): Promise<void> {
  const db = getAdminFirestore();
  if (!db) return;

  const batch = db.batch();
  batch.set(db.collection("responsePlans").doc(plan.id), {
    id: plan.id,
    incidentId: plan.incidentId,
    version: plan.version,
    createdAt: plan.createdAt,
    operationalSummary: plan.operationalSummary,
    totalUnitsAllocated: plan.relief.totalUnitsAllocated,
    vehiclesDeployed: plan.relief.vehiclesDeployed,
    ownerId,
  });

  for (const record of plan.agentRecords) {
    const runDocId = `${plan.id}-${record.agentId}`;
    batch.set(db.collection("agentRuns").doc(runDocId), {
      id: runDocId,
      planId: plan.id,
      incidentId: plan.incidentId,
      agentId: record.agentId,
      agentName: record.agentName,
      order: record.order,
      status: record.status,
      durationMs: record.durationMs,
      usedGemini: record.usedGemini,
      modelUsed: record.modelUsed,
      validationPassed: record.validationPassed,
      summary: record.summary,
      startedAt: record.startedAt,
      completedAt: record.completedAt,
      ownerId,
    });
  }

  await batch.commit();
}

export function resetDemoScenario(): EmergencyScenarioState {
  const fresh = createFloodDemoScenario();
  scenarioStore.set(DEMO_INCIDENT_ID, fresh);
  return structuredClone(fresh);
}
