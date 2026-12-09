import { NextResponse } from "next/server";
import { createFloodDemoScenario, DEMO_INCIDENT_ID } from "@/lib/data/seed-scenario";
import {
  getScenario,
  listScenarios,
  saveScenario,
} from "@/lib/firebase/repository";
import { authenticateOperatorRequest } from "@/lib/security/auth";
import { checkRateLimit, getClientKey } from "@/lib/security/rate-limit";
import { createIncidentInputSchema } from "@/lib/validation/schemas";
import { EmergencyScenarioState } from "@/types/emergency";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const incidentId = url.searchParams.get("incidentId") || DEMO_INCIDENT_ID;
  const scenario = await getScenario(incidentId);
  if (!scenario) {
    return NextResponse.json(
      { error: "Emergency scenario not found." },
      { status: 404 }
    );
  }

  return NextResponse.json({
    incidents: listScenarios(),
    scenario,
  });
}

export async function POST(request: Request) {
  const session = await authenticateOperatorRequest(request);
  if (!session) {
    return NextResponse.json(
      { error: "Operator authentication required to create an incident." },
      { status: 401 }
    );
  }

  const rl = checkRateLimit(`incidents:${session.uid}:${getClientKey(request)}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded for incident creation." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = createIncidentInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validation failed.",
        issues: parsed.error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const base = createFloodDemoScenario();
  const id = `inc-${data.disasterType}-${Date.now().toString(36)}`;

  const customZones = base.zones.map((z, idx) => {
    if (idx === 0 && data.zoneName) {
      return {
        ...z,
        id: `${id}-zone-1`,
        incidentId: id,
        name: data.zoneName,
        estimatedPopulation: data.estimatedPopulation ?? z.estimatedPopulation,
        requiredSupplies: data.requiredSupplies ?? z.requiredSupplies,
        urgencyIndex: Math.min(100, 65 + data.severity * 6),
      };
    }
    return {
      ...z,
      id: `${id}-zone-${idx + 1}`,
      incidentId: id,
    };
  });

  const scenario: EmergencyScenarioState = {
    ...base,
    incident: {
      id,
      title: data.title,
      disasterType: data.disasterType,
      severity: data.severity,
      description: data.description,
      regionName: data.regionName,
      reportedAt: new Date().toISOString(),
      status: "active",
      isSimulated: true,
      center: base.incident.center,
      ownerId: session.uid,
    },
    zones: customZones,
    currentPlan: null,
    previousPlan: null,
  };

  await saveScenario(scenario, session.uid);

  return NextResponse.json({ scenario }, { status: 201 });
}
