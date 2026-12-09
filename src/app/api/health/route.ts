import { NextResponse } from "next/server";
import { isGeminiConfigured } from "@/lib/agents/gemini-client";
import { isFirebaseAdminConfigured } from "@/lib/firebase/server";
import { isFirebaseClientConfigured } from "@/lib/firebase/config";

export async function GET() {
  const mapsKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  return NextResponse.json({
    ok: true,
    service: "ResQSwarm AI",
    integrations: {
      geminiConfigured: isGeminiConfigured(),
      geminiModel: process.env.GEMINI_MODEL || "gemini-4-hydrogen",
      firebaseAdminConfigured: isFirebaseAdminConfigured(),
      firebaseClientConfigured: isFirebaseClientConfigured(),
      googleMapsKeyConfigured: Boolean(
        mapsKey && mapsKey.trim().length > 10 && !mapsKey.includes("your_")
      ),
    },
    timestamp: new Date().toISOString(),
  });
}
