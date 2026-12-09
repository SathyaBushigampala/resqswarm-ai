import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyFirebaseIdToken } from "@/lib/firebase/server";
import {
  authenticateOperatorRequest,
  createSignedSessionToken,
  SESSION_COOKIE_NAME,
} from "@/lib/security/auth";
import { checkRateLimit, getClientKey } from "@/lib/security/rate-limit";
import { sanitizePlainText } from "@/lib/validation/schemas";

const sessionRequestSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("firebase"),
    idToken: z.string().min(20).max(5000),
  }),
  z.object({
    mode: z.literal("demo-operator"),
    operatorName: z
      .string()
      .min(2)
      .max(60)
      .transform((v) => sanitizePlainText(v, 60))
      .optional(),
  }),
]);

export async function GET(request: Request) {
  const session = await authenticateOperatorRequest(request);
  if (!session) {
    return NextResponse.json({ authenticated: false, session: null });
  }
  return NextResponse.json({
    authenticated: true,
    session: {
      uid: session.uid,
      email: session.email,
      role: session.role,
      authProvider: session.authProvider,
    },
  });
}

export async function POST(request: Request) {
  const rl = checkRateLimit(`auth:${getClientKey(request)}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many authentication requests. Please wait briefly." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = sessionRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid session request payload." },
      { status: 400 }
    );
  }

  let token: string;
  let sessionMeta: {
    uid: string;
    email: string;
    role: "commander" | "operator";
    authProvider: "firebase" | "demo-operator";
  };

  if (parsed.data.mode === "firebase") {
    const decoded = await verifyFirebaseIdToken(parsed.data.idToken);
    if (!decoded) {
      return NextResponse.json(
        { error: "Invalid or unverified Firebase ID token." },
        { status: 401 }
      );
    }
    sessionMeta = {
      uid: decoded.uid,
      email: decoded.email ?? "firebase-operator@resqswarm.local",
      role: "commander",
      authProvider: "firebase",
    };
    token = createSignedSessionToken(sessionMeta);
  } else {
    const label = parsed.data.operatorName || "Command Operator";
    sessionMeta = {
      uid: "demo-operator-01",
      email: `${label.toLowerCase().replace(/[^a-z0-9]/g, ".")}@resqswarm.demo`,
      role: "operator",
      authProvider: "demo-operator",
    };
    token = createSignedSessionToken(sessionMeta);
  }

  const response = NextResponse.json({
    authenticated: true,
    session: sessionMeta,
  });

  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 8,
  });

  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
