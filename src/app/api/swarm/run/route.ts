import { NextResponse } from "next/server";
import { runCoordinationOrchestrator } from "@/lib/agents/orchestrator";
import { DEMO_INCIDENT_ID } from "@/lib/data/seed-scenario";
import { getScenario, saveScenario } from "@/lib/firebase/repository";
import { authenticateOperatorRequest } from "@/lib/security/auth";
import { checkRateLimit, getClientKey } from "@/lib/security/rate-limit";
import { runSwarmSchema } from "@/lib/validation/schemas";

export async function POST(request: Request) {
  const session = await authenticateOperatorRequest(request);
  if (!session) {
    return NextResponse.json(
      { error: "Operator authentication required to run swarm orchestration." },
      { status: 401 }
    );
  }

  const rl = checkRateLimit(`swarm-run:${session.uid}:${getClientKey(request)}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded for swarm execution." },
      { status: 429 }
    );
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsed = runSwarmSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request parameters." }, { status: 400 });
  }

  const incidentId = parsed.data.incidentId || DEMO_INCIDENT_ID;
  const scenario = await getScenario(incidentId);
  if (!scenario) {
    return NextResponse.json(
      { error: "Incident scenario not found." },
      { status: 404 }
    );
  }

  const plan = await runCoordinationOrchestrator(scenario);
  scenario.previousPlan = scenario.currentPlan;
  scenario.currentPlan = plan;
  scenario.incident.status = "active";

  await saveScenario(scenario, session.uid);

  return NextResponse.json({
    scenario,
    plan,
  });
}
