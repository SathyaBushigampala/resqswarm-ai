import { NextResponse } from "next/server";
import { runCoordinationOrchestrator } from "@/lib/agents/orchestrator";
import { applyDisruptionToScenario } from "@/lib/logistics/replanning";
import { getScenario, saveScenario } from "@/lib/firebase/repository";
import { authenticateOperatorRequest } from "@/lib/security/auth";
import { checkRateLimit, getClientKey } from "@/lib/security/rate-limit";
import { replanRequestSchema } from "@/lib/validation/schemas";

export async function POST(request: Request) {
  const session = await authenticateOperatorRequest(request);
  if (!session) {
    return NextResponse.json(
      { error: "Operator authentication required to trigger replanning." },
      { status: 401 }
    );
  }

  const rl = checkRateLimit(`replan:${session.uid}:${getClientKey(request)}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded for replanning." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = replanRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid replan request.",
        issues: parsed.error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
      { status: 400 }
    );
  }

  const scenario = await getScenario(parsed.data.incidentId);
  if (!scenario) {
    return NextResponse.json(
      { error: "Incident scenario not found." },
      { status: 404 }
    );
  }

  // Ensure a baseline plan exists before diffing
  const baselinePlan =
    scenario.currentPlan ?? (await runCoordinationOrchestrator(scenario));

  let disrupted: ReturnType<typeof applyDisruptionToScenario>;
  try {
    disrupted = applyDisruptionToScenario(scenario, parsed.data);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Cannot apply disruption.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const revisedPlan = await runCoordinationOrchestrator(disrupted.nextState, {
    previousPlan: baselinePlan,
    triggerType: parsed.data.triggerType,
    triggerDescription: disrupted.triggerDescription,
  });

  disrupted.nextState.previousPlan = baselinePlan;
  disrupted.nextState.currentPlan = revisedPlan;
  disrupted.nextState.incident.status = "replanning";

  await saveScenario(disrupted.nextState, session.uid);

  return NextResponse.json({
    scenario: disrupted.nextState,
    previousPlan: baselinePlan,
    revisedPlan,
    planDiff: revisedPlan.planDiff,
  });
}
