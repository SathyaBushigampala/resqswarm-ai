import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { verifyFirebaseIdToken } from "@/lib/firebase/server";

export const SESSION_COOKIE_NAME = "resq_operator_session";

// Ephemeral fallback secret for local development/tests when SESSION_SECRET isn't configured
const EPHEMERAL_DEV_SECRET = randomBytes(32).toString("hex");

function getSigningSecret(): string {
  return process.env.SESSION_SECRET || EPHEMERAL_DEV_SECRET;
}

export interface OperatorSession {
  uid: string;
  email: string;
  role: "commander" | "operator";
  authProvider: "firebase" | "demo-operator";
  expiresAt: number;
}

function signPayload(payloadB64: string): string {
  return createHmac("sha256", getSigningSecret())
    .update(payloadB64)
    .digest("base64url");
}

export function createSignedSessionToken(
  session: Omit<OperatorSession, "expiresAt">,
  ttlMs = 1000 * 60 * 60 * 8
): string {
  const full: OperatorSession = {
    ...session,
    expiresAt: Date.now() + ttlMs,
  };
  const payloadB64 = Buffer.from(JSON.stringify(full), "utf8").toString(
    "base64url"
  );
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifySignedSessionToken(
  token: string
): OperatorSession | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expected = signPayload(payloadB64);

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as OperatorSession;
    if (!parsed.uid || !parsed.expiresAt || parsed.expiresAt < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function authenticateOperatorRequest(
  request: Request
): Promise<OperatorSession | null> {
  // 1. Check Bearer Firebase ID Token
  const authHeader = request.headers.get("authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const idToken = authHeader.slice(7).trim();
    const decoded = await verifyFirebaseIdToken(idToken);
    if (decoded) {
      return {
        uid: decoded.uid,
        email: decoded.email ?? "operator@resqswarm.local",
        role: "commander",
        authProvider: "firebase",
        expiresAt: Date.now() + 3_600_000,
      };
    }
    return null;
  }

  // 2. Check signed HttpOnly operator cookie
  const cookieStore = await cookies();
  const cookieVal = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!cookieVal) return null;
  return verifySignedSessionToken(cookieVal);
}
