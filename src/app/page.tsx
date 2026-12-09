import { ResQSwarmDashboard } from "@/components/ResQSwarmDashboard";
import { isGeminiConfigured } from "@/lib/agents/gemini-client";
import { DEMO_INCIDENT_ID } from "@/lib/data/seed-scenario";
import { isFirebaseClientConfigured } from "@/lib/firebase/config";
import { getScenario, listScenarios } from "@/lib/firebase/repository";
import { isFirebaseAdminConfigured } from "@/lib/firebase/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const scenario = await getScenario(DEMO_INCIDENT_ID);
  if (!scenario) {
    throw new Error("Default hackathon demo scenario could not be initialized.");
  }
  const incidents = listScenarios();
  const mapsKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  const health = {
    geminiConfigured: isGeminiConfigured(),
    geminiModel: process.env.GEMINI_MODEL || "gemini-4-hydrogen",
    firebaseAdminConfigured: isFirebaseAdminConfigured(),
    firebaseClientConfigured: isFirebaseClientConfigured(),
    googleMapsKeyConfigured: Boolean(
      mapsKey && mapsKey.trim().length > 10 && !mapsKey.includes("your_")
    ),
  };

  return (
    <ResQSwarmDashboard
      initialScenario={scenario}
      initialIncidents={incidents}
      initialHealth={health}
    />
  );
}
