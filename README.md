# ResQSwarm AI

**Intelligent Relief. Coordinated Response. Faster Recovery.**

**Hackathon:** PromptWars × NIAT-Aurora  
**Problem Statement:** Autonomous Emergency Response & Supply Chain Logistics Swarm  
**Repository:** `resqswarm-ai`

---

## Problem Statement

During rapid-onset disasters such as monsoon floods, cyclones, and earthquakes, emergency coordinators face fractured data across field reports, overwhelmed shelters, depleted depots, and collapsing road corridors. Traditional static spreadsheets fail when a primary bridge floods mid-dispatch or a convoy breaks down, delaying life-saving water, food, medical kits, and rescue gear.

## Project Overview & Proposed Solution

**ResQSwarm AI** is a full-stack Next.js emergency-response and relief-logistics platform powered by a coordinated **6-agent AI & deterministic operations swarm**. It combines Google Gemini's structured reasoning (`@google/genai`) with deterministic graph routing, inventory allocation, and automatic replanning so that:

- AI interprets unstructured emergency context and produces operator explanations—**never** fabricating stock quantities, capacities, or travel distances.
- Deterministic logistics engines compute exact priority scores, shortest passable routes, stock-bounded allocations, and verifiable **Before vs. After Plan Diffs** when field disruptions occur.
- The core platform and 12-step hackathon flood demonstration run reliably even if external APIs are offline or unconfigured.

---

## Key Features

- **Predefined Hackathon Flood Scenario ("Coastal Basin Monsoon Surge")** + custom simulated emergency creation (Flood, Cyclone, Earthquake, Wildfire, Landslide, Industrial).
- **6-Agent Structured Orchestration Pipeline (Agents A–F)** with live execution telemetry, Zod output validation, and inspectable JSON payloads.
- **Deterministic Inventory & Fleet Allocation** tracking Water, Food, Medical, and Rescue supplies across warehouses, shelters, and disaster-compatible vehicles with automatic shortage detection.
- **Geospatial Logistics & Corridor Map** featuring dual-mode rendering: **Google Maps Platform** (`@vis.gl/react-google-maps` `AdvancedMarkerElement`, `Pin`, `Route.computeRoutes`) and an always-ready **Interactive Tactical Network SVG Map**.
- **Automatic Replanning Engine** triggered by 5 live disruptions:
  1. Road / Bridge Blockage
  2. Vehicle Unavailability
  3. Depot Inventory Shortage
  4. New Affected Zone Breach
  5. Disaster Severity Escalation
- **Original vs. Revised Plan Diff & Explainable Decisions** displaying previous vs. new routes, ETAs, allocation deltas, rejected alternatives, and operational rationale.
- **12-Step Interactive Hackathon Demo Stepper** guiding judges cleanly through the complete end-to-end flow.

---

## Agent Architecture

ResQSwarm AI executes six specialized application-level agents in strict sequence, exchanging typed, schema-validated JSON structures:

1. **Agent A — Situation Intelligence (`src/lib/agents/specialists.ts`)**  
   Analyzes emergency title, disaster type, severity, and field report using `gemini-4-hydrogen` via `@google/genai` Interactions API (`response_format` JSON schema) with deterministic fallback to identify hazards and immediate directives.
2. **Agent B — Impact Assessment (`src/lib/logistics/prioritization.ts`)**  
   Deterministically ranks affected zones by urgency index, incident severity, population, access restrictions, and shelter occupancy (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`).
3. **Agent C — Inventory Intelligence (`src/lib/logistics/inventory.ts`)**  
   Aggregates operational warehouse stock across `water`, `food`, `medical`, and `rescue`, detects deficits, and computes feasible fulfillment ratios.
4. **Agent D — Route Intelligence (`src/lib/logistics/routing.ts`)**  
   Runs bidirectional Dijkstra shortest-path routing across the road network graph, penalizing congested roads, avoiding blocked corridors, and recording rejected alternatives with reasons.
5. **Agent E — Relief Planning (`src/lib/logistics/allocation.ts`)**  
   Matches priority-ranked zones to operational warehouses, disaster-capable vehicles, and passable routes in life-safety order (`medical → water → rescue → food`), strictly bounded by depot stock and vehicle payload capacity.
6. **Agent F — Coordination Orchestrator (`src/lib/agents/orchestrator.ts`)**  
   Coordinates Agents A–E, enforces schema validation, tracks execution latency, computes `PlanDiff` during replanning, and generates grounded operator explanations.

---

## System Architecture

```text
Browser UI (Next.js App Router, Tailwind CSS, Lucide, Accessible Tabs & Modals)
   │
   ├── GET  /api/health         ──▶ Integration readiness status (no secrets exposed)
   ├── POST /api/auth/session   ──▶ Firebase ID token verification or Signed Demo Operator Cookie
   ├── GET/POST /api/incidents  ──▶ Zod-validated scenario retrieval & creation
   ├── POST /api/swarm/run      ──▶ Rate-limited, authenticated 6-agent orchestration
   ├── POST /api/swarm/replan   ──▶ Disruption injection + Replan + PlanDiff computation
   └── POST /api/demo/reset     ──▶ Deterministic flood demo reset
          │
          ├── Gemini Client (@google/genai, gemini-4-hydrogen, SHA-256 cache, Zod guard)
          ├── Deterministic Engines (Prioritization, Inventory, Dijkstra Routing, Allocator)
          └── Persistence Repository (Firebase Admin Firestore + Local Server Store)
```

---

## Technology Stack

- **Framework:** Next.js 15 (App Router), React 19, TypeScript (strict)
- **Styling & Icons:** Tailwind CSS v4, Lucide React
- **Validation:** Zod
- **Google AI:** `@google/genai` (`gemini-4-hydrogen` Interactions API)
- **Database & Auth:** Firebase Web SDK + Firebase Admin SDK (Cloud Firestore & Auth) + `firestore.rules`
- **Mapping:** `@vis.gl/react-google-maps` (`AdvancedMarkerElement`, `Routes` library) + Interactive Tactical SVG Map
- **Testing:** Vitest (Unit & Integration)

---

## Google Services Integration

1. **Google Gemini API (`@google/genai`)**: Server-side structured JSON situation parsing and grounded decision narrative generation using `gemini-4-hydrogen`, cached by SHA-256 payload hash and validated via Zod. Falls back cleanly to deterministic rule synthesis if `GEMINI_API_KEY` is absent.
2. **Firebase (Auth & Cloud Firestore)**: Supports Google Sign-In and Email/Password authentication plus Firestore persistence across `incidents`, `affectedZones`, `warehouses`, `vehicles`, `responsePlans`, and `agentRuns`, protected by restrictive default-deny rules in [`firestore.rules`](file:///c:/Users/bushi/Downloads/ResQSwarm-AI/firestore.rules).
3. **Google Maps Platform (`@vis.gl/react-google-maps`)**: Uses modern `AdvancedMarkerElement`, `Pin`, `DEMO_MAP_ID`, `internalUsageAttributionIds={["gmp_git_agentskills_v1"]}`, and `Route.computeRoutes()` when `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is provided, alongside a built-in Tactical Graph Map that requires no external key.

---

## Installation & Local Development

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and populate any optional live credentials:

```bash
cp .env.example .env.local
```

| Variable | Scope | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | Server-only | Enables live Gemini 4 Hydrogen situation & explanation intelligence |
| `GEMINI_MODEL` | Server-only | Defaults to `gemini-4-hydrogen` |
| `SESSION_SECRET` | Server-only | HMAC-SHA256 secret for signing operator session cookies |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Server-only | Enables Firebase Admin token verification & Firestore persistence |
| `NEXT_PUBLIC_FIREBASE_*` | Client-safe | Enables Firebase Web Auth (Google / Email) |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Client-safe | Enables live Google Maps tiles & Routes API (restrict by HTTP referrer) |
| `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID` | Client-safe | Defaults to `DEMO_MAP_ID` |

### 3. Run Development Server

```bash
npm run dev
```

Open `http://localhost:3000`.

---

## Testing Instructions

```bash
# Run unit & integration test suites
npm test

# Typecheck & lint
npm run typecheck
npm run lint

# Production build verification
npm run build
```

---

## Security Information

- Server-only secrets (`GEMINI_API_KEY`, `FIREBASE_PRIVATE_KEY`, `SESSION_SECRET`) are never exposed to client bundles (`NEXT_PUBLIC_`) or logged.
- Every mutating/orchestration endpoint (`/api/incidents`, `/api/swarm/run`, `/api/swarm/replan`, `/api/demo/reset`) enforces authenticated operator sessions and per-client sliding-window rate limits.
- All user inputs and AI outputs are validated with strict Zod schemas and sanitized against control characters and angle brackets.
- [`firestore.rules`](file:///c:/Users/bushi/Downloads/ResQSwarm-AI/firestore.rules) enforces default-deny access, authentication (`request.auth != null`), ownership checks, immutable audit fields, and numeric bounds.

---

## Hackathon Demo Instructions (12-Step Sequence)

1. Open the ResQSwarm AI dashboard (`http://localhost:3000` or deployed Vercel URL).
2. Click **Operator Sign In** and start an authenticated operator session (Demo Operator or Firebase Auth).
3. Observe the predefined **Coastal Basin Monsoon Surge (Simulated Hackathon Demo)** flood scenario, affected zones, and warehouse stock levels.
4. Click **Step 5: Run Specialist Agents** to execute Agents A–F sequentially.
5. Inspect the generated relief plan, vehicle dispatches, and active routes on the **Geospatial Relief & Route Corridor Map**.
6. Switch to **6-Agent Swarm** to inspect each agent's execution latency, validation badge, and structured JSON output.
7. Click **Step 8-9: Block Bridge & Auto-Replan** (or block any road segment directly from the map or **Replan & Diff** tab).
8. Verify that **Sardar Patel Primary Bridge** is marked blocked, Kotturpuram Ward automatically reroutes via **Anna Salai Arterial Link → Gandhi Mandapam Elevated Rd**, and the **Original vs. Revised Plan Comparison** table highlights the exact delta and reason.
9. Review **Explainable Decisions** for grounded operational rationale and the updated final summary.

---

## Evaluation Checklist

See [`docs/EVALUATION-CHECKLIST.md`](file:///c:/Users/bushi/Downloads/ResQSwarm-AI/docs/EVALUATION-CHECKLIST.md) for the complete mapping of all 7 hackathon evaluation criteria to source files, tests, and verification evidence.

---

## Limitations

- Built-in disaster data (`Coastal Basin Monsoon Surge`) is deterministic simulated data clearly labeled in the UI rather than live government telemetry feeds.
- Live Gemini AI enrichment, Cloud Firestore persistence, and Google Maps tile rendering require valid API/service credentials in environment variables; without them, the platform runs in verified deterministic fallback mode.
- The in-memory rate limiter and local scenario store reset on cold serverless restarts when Firestore Admin credentials are not configured.
