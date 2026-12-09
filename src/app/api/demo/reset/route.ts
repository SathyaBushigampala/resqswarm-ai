import { NextResponse } from "next/server";
import { resetDemoScenario, saveScenario } from "@/lib/firebase/repository";
import { authenticateOperatorRequest } from "@/lib/security/auth";
import { checkRateLimit, getClientKey } from "@/lib/security/rate-limit";

export async function POST(request: Request) {
  const session = await authenticateOperatorRequest(request);
  if (!session) {
    return NextResponse.json(
      { error: "Operator authentication required to reset demo." },
      { status: 401 }
    );
  }

  const rl = checkRateLimit(`demo-reset:${session.uid}:${getClientKey(request)}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  const scenario = resetDemoScenario();
  await saveScenario(scenario, session.uid);
  return NextResponse.json({ scenario });
}
