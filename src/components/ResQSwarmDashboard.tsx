"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Ban,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Database,
  GitCompare,
  Layers,
  Lock,
  LogOut,
  Map as MapIcon,
  Package,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Truck,
  Users,
} from "lucide-react";
import {
  DisasterType,
  EmergencyIncident,
  EmergencyScenarioState,
  ReplanTriggerType,
  SeverityLevel,
} from "@/types/emergency";
import { CreateEmergencyModal } from "./CreateEmergencyModal";
import { LogisticsMap } from "./LogisticsMap";
import { OperatorAuthModal } from "./OperatorAuthModal";
import { ReplanDiffPanel } from "./ReplanDiffPanel";
import { SwarmPipelinePanel } from "./SwarmPipelinePanel";

type DashboardTab = "overview" | "inventory" | "swarm" | "replan" | "explanations";

interface HealthInfo {
  geminiConfigured: boolean;
  geminiModel: string;
  firebaseAdminConfigured: boolean;
  firebaseClientConfigured: boolean;
  googleMapsKeyConfigured: boolean;
}

interface SessionInfo {
  authenticated: boolean;
  session: {
    uid: string;
    email: string;
    role: string;
    authProvider: string;
  } | null;
}

interface ResQSwarmDashboardProps {
  initialScenario: EmergencyScenarioState;
  initialIncidents: EmergencyIncident[];
  initialHealth: HealthInfo;
}

export function ResQSwarmDashboard({
  initialScenario,
  initialIncidents,
  initialHealth,
}: ResQSwarmDashboardProps) {
  const [scenario, setScenario] = useState<EmergencyScenarioState>(initialScenario);
  const [incidents, setIncidents] = useState<EmergencyIncident[]>(initialIncidents);
  const [health] = useState<HealthInfo>(initialHealth);
  const [sessionInfo, setSessionInfo] = useState<SessionInfo>({
    authenticated: false,
    session: null,
  });

  const [activeTab, setActiveTab] = useState<DashboardTab>("overview");
  const [isBusy, setIsBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>(
    "Command dashboard ready. Sign in as an operator or run the Flood Demo workflow."
  );
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as SessionInfo;
        setSessionInfo(data);
        return data;
      }
    } catch {
      // ignore network error on initial check
    }
    return { authenticated: false, session: null };
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const ensureAuthenticated = useCallback(async (): Promise<boolean> => {
    if (sessionInfo.authenticated) return true;
    const latest = await refreshSession();
    if (latest.authenticated) return true;
    setAuthOpen(true);
    setErrorBanner(
      "Operator sign-in required before running orchestration or mutating scenarios."
    );
    return false;
  }, [sessionInfo.authenticated, refreshSession]);

  const handleSelectScenario = async (incidentId: string) => {
    setErrorBanner(null);
    setIsBusy(true);
    try {
      const res = await fetch(
        `/api/incidents?incidentId=${encodeURIComponent(incidentId)}`
      );
      if (!res.ok) throw new Error("Failed to load selected scenario.");
      const data = await res.json();
      setScenario(data.scenario);
      setIncidents(data.incidents);
      setStatusMessage(`Loaded scenario: ${data.scenario.incident.title}`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Scenario load failed.");
    } finally {
      setIsBusy(false);
    }
  };

  const handleRunSwarm = async () => {
    setErrorBanner(null);
    if (!(await ensureAuthenticated())) return;
    setIsBusy(true);
    setStatusMessage("Executing 6-agent coordination pipeline...");
    try {
      const res = await fetch("/api/swarm/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ incidentId: scenario.incident.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Swarm execution failed.");
      }
      setScenario(data.scenario);
      setStatusMessage(
        `Swarm Plan v${data.plan.version} completed: ${data.plan.relief.vehiclesDeployed} vehicles dispatched, ${data.plan.relief.totalUnitsAllocated.toLocaleString("en-US")} units allocated.`
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Swarm error.");
    } finally {
      setIsBusy(false);
    }
  };

  const handleTriggerReplan = async (params: {
    triggerType: ReplanTriggerType;
    targetId?: string;
    reason?: string;
  }) => {
    setErrorBanner(null);
    if (!(await ensureAuthenticated())) return;
    setIsBusy(true);
    setStatusMessage("Disruption detected. Recalculating routes and reallocating supplies...");
    try {
      const res = await fetch("/api/swarm/replan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          incidentId: scenario.incident.id,
          triggerType: params.triggerType,
          targetId: params.targetId,
          reason: params.reason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Automatic replanning failed.");
      }
      setScenario(data.scenario);
      setActiveTab("replan");
      setStatusMessage(
        `Automatic Replan v${data.revisedPlan.version} complete: ${data.planDiff?.reasonForChange ?? "Plan updated."}`
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Replan failed.");
    } finally {
      setIsBusy(false);
    }
  };

  const handleCreateScenario = async (payload: {
    title: string;
    disasterType: DisasterType;
    severity: SeverityLevel;
    regionName: string;
    description: string;
    zoneName: string;
    estimatedPopulation: number;
    requiredSupplies: {
      water: number;
      food: number;
      medical: number;
      rescue: number;
    };
  }) => {
    setErrorBanner(null);
    if (!(await ensureAuthenticated())) {
      throw new Error("Operator authentication required.");
    }
    setIsBusy(true);
    try {
      const res = await fetch("/api/incidents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to create scenario.");
      }
      setScenario(data.scenario);
      setIncidents((prev) => [...prev, data.scenario.incident]);
      setStatusMessage(`Created custom scenario: ${data.scenario.incident.title}`);
    } finally {
      setIsBusy(false);
    }
  };

  const handleResetDemo = async () => {
    setErrorBanner(null);
    if (!(await ensureAuthenticated())) return;
    setIsBusy(true);
    try {
      const res = await fetch("/api/demo/reset", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to reset demo.");
      setScenario(data.scenario);
      setActiveTab("overview");
      setStatusMessage("Hackathon flood demo scenario reset to baseline.");
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Reset failed.");
    } finally {
      setIsBusy(false);
    }
  };

  const handleSignOut = async () => {
    await fetch("/api/auth/session", { method: "DELETE" });
    await refreshSession();
    setStatusMessage("Operator signed out.");
  };

  const totalPop = useMemo(
    () => scenario.zones.reduce((s, z) => s + z.estimatedPopulation, 0),
    [scenario.zones]
  );

  const totalWarehouseStock = useMemo(
    () =>
      scenario.warehouses.reduce(
        (s, w) =>
          s +
          w.inventory.water +
          w.inventory.food +
          w.inventory.medical +
          w.inventory.rescue,
        0
      ),
    [scenario.warehouses]
  );

  const blockedCount = useMemo(
    () => scenario.roadSegments.filter((s) => s.status === "blocked").length,
    [scenario.roadSegments]
  );

  const plan = scenario.currentPlan;

  // 12-Step Hackathon Demo Progress Calculation
  const demoProgressStep = useMemo(() => {
    if (plan?.planDiff) return 12;
    if (blockedCount > 0 && plan) return 10;
    if (plan) return 7;
    return 4;
  }, [plan, blockedCount]);

  const demoSteps = [
    "1. Dashboard Open",
    "2. Flood Scenario",
    "3. Affected Zones",
    "4. Available Stock",
    "5. Run 6 Agents",
    "6. Relief Plan",
    "7. Map Routes",
    "8. Block Road",
    "9. Auto-Replan",
    "10. Revised Route",
    "11. Plan Diff",
    "12. Summary",
  ];

  const tabs: Array<{ id: DashboardTab; label: string; icon: React.ReactNode }> = [
    { id: "overview", label: "Overview & Map", icon: <MapIcon className="h-4 w-4" aria-hidden="true" /> },
    { id: "inventory", label: "Inventory & Fleet", icon: <Package className="h-4 w-4" aria-hidden="true" /> },
    { id: "swarm", label: "6-Agent Swarm", icon: <Bot className="h-4 w-4" aria-hidden="true" /> },
    { id: "replan", label: "Replan & Diff", icon: <GitCompare className="h-4 w-4" aria-hidden="true" /> },
    { id: "explanations", label: "Explainable Decisions", icon: <ClipboardCheck className="h-4 w-4" aria-hidden="true" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      {/* Top Emergency Command Header */}
      <header className="border-b border-slate-800 bg-slate-950 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500 text-slate-950 font-black">
                RQ
              </span>
              <h1 className="text-lg font-bold tracking-tight sm:text-xl">
                ResQSwarm AI
              </h1>
              <span className="rounded-full border border-sky-500/40 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-300">
                PromptWars × NIAT-Aurora
              </span>
              {scenario.incident.isSimulated ? (
                <span className="rounded-full border border-amber-400/40 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                  Simulated Operational Data
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-xs text-slate-300">
              Intelligent Relief. Coordinated Response. Faster Recovery.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Google Services Readiness Chips */}
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium ${
                health.geminiConfigured
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                  : "border-slate-700 bg-slate-900 text-slate-300"
              }`}
              title={
                health.geminiConfigured
                  ? `Live Gemini (${health.geminiModel})`
                  : "Gemini fallback mode (configure GEMINI_API_KEY for live LLM)"
              }
            >
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              {health.geminiConfigured ? "Gemini Live" : "Gemini Fallback"}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium ${
                health.firebaseAdminConfigured || health.firebaseClientConfigured
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                  : "border-slate-700 bg-slate-900 text-slate-300"
              }`}
            >
              <Database className="h-3 w-3" aria-hidden="true" />
              {health.firebaseAdminConfigured ? "Firestore Live" : "Local Store"}
            </span>

            {sessionInfo.authenticated && sessionInfo.session ? (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-200">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {sessionInfo.session.email}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  aria-label="Sign out operator"
                  className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Sign out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
              >
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Operator Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
        {/* Live Accessible Status & Error Region */}
        <div className="space-y-2" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-700 shadow-sm">
            <span className="flex items-center gap-2 font-medium">
              <Activity className="h-4 w-4 text-sky-600 shrink-0" aria-hidden="true" />
              {statusMessage}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="scenario-switcher" className="sr-only">
                Active emergency scenario
              </label>
              <select
                id="scenario-switcher"
                value={scenario.incident.id}
                onChange={(e) => handleSelectScenario(e.target.value)}
                disabled={isBusy}
                className="rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-900"
              >
                {incidents.map((inc) => (
                  <option key={inc.id} value={inc.id}>
                    {inc.title}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                New Emergency
              </button>

              <button
                type="button"
                onClick={handleResetDemo}
                disabled={isBusy}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset Demo
              </button>
            </div>
          </div>

          {errorBanner ? (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800"
            >
              <span className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {errorBanner}
              </span>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="underline hover:no-underline"
              >
                Dismiss
              </button>
            </div>
          ) : null}
        </div>

        {/* Hackathon 12-Step Interactive Demo Sequence Bar */}
        <section
          aria-labelledby="demo-flow-heading"
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2
                id="demo-flow-heading"
                className="text-sm font-bold text-slate-900"
              >
                Autonomous Flood Response Demo Sequence (12 Steps)
              </h2>
              <p className="text-xs text-slate-600">
                Follow the end-to-end hackathon walkthrough: run specialist agents, inspect routes, block a road, and verify automatic replanning.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={handleRunSwarm}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-sky-700 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                {plan ? "Re-Run 6-Agent Swarm" : "Step 5: Run Specialist Agents"}
              </button>

              <button
                type="button"
                disabled={isBusy || !plan}
                onClick={() =>
                  handleTriggerReplan({
                    triggerType: "road_blockage",
                    targetId: "seg-guindy-adyar",
                    reason: "Sardar Patel Bridge submerged by flood crest",
                  })
                }
                title={
                  plan
                    ? "Block Sardar Patel Primary Bridge and trigger automatic replanning"
                    : "Run Specialist Agents first to establish a baseline relief plan"
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                Step 8-9: Block Bridge & Auto-Replan
              </button>
            </div>
          </div>

          <ol className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-6">
            {demoSteps.map((label, idx) => {
              const completed = idx + 1 <= demoProgressStep;
              return (
                <li
                  key={label}
                  className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium ${
                    completed
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : "border-slate-200 bg-slate-50 text-slate-500"
                  }`}
                >
                  <CheckCircle2
                    className={`h-3.5 w-3.5 shrink-0 ${
                      completed ? "text-emerald-600" : "text-slate-300"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{label}</span>
                </li>
              );
            })}
          </ol>
        </section>

        {/* Operational KPI Strip */}
        <section
          aria-label="Operational key metrics"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Affected Population</span>
              <Users className="h-4 w-4 text-rose-600" aria-hidden="true" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-slate-900">
              {totalPop.toLocaleString("en-US")}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              Across {scenario.zones.length} wards · Severity {scenario.incident.severity}/5
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Depot Stock Available</span>
              <Package className="h-4 w-4 text-sky-600" aria-hidden="true" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-slate-900">
              {totalWarehouseStock.toLocaleString("en-US")} units
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              {plan
                ? `${Math.round(plan.inventory.feasibleFulfillmentRatio * 100)}% demand coverage`
                : `${scenario.warehouses.length} operational depots`}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Fleet & Dispatches</span>
              <Truck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-slate-900">
              {plan ? `${plan.relief.vehiclesDeployed} / ${scenario.vehicles.length}` : `${scenario.vehicles.length} Ready`}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              {plan
                ? `${plan.relief.totalUnitsAllocated.toLocaleString("en-US")} relief units assigned`
                : "Awaiting swarm dispatch plan"}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Corridor Integrity</span>
              <Layers className="h-4 w-4 text-amber-600" aria-hidden="true" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-slate-900">
              {scenario.roadSegments.length - blockedCount} / {scenario.roadSegments.length} Open
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              {blockedCount === 0
                ? "All primary arterial corridors passable"
                : `${blockedCount} blocked corridor(s) bypassed`}
            </p>
          </div>
        </section>

        {/* Primary Workspace Tabs */}
        <nav aria-label="Dashboard sections">
          <div
            role="tablist"
            aria-label="Emergency operations views"
            className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm"
          >
            {tabs.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  id={`tab-${tab.id}`}
                  aria-controls={`panel-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                    selected
                      ? "bg-slate-900 text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  {tab.icon}
                  {tab.label}
                  {tab.id === "replan" && plan?.planDiff ? (
                    <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
                      DIFF
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </nav>

        {/* Tab Panels */}
        {activeTab === "overview" ? (
          <div
            id="panel-overview"
            role="tabpanel"
            aria-labelledby="tab-overview"
            className="space-y-5"
          >
            {/* Incident Brief & Operational Summary */}
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-rose-100 px-2 py-0.5 text-[11px] font-bold uppercase text-rose-800">
                      {scenario.incident.disasterType} · Level {scenario.incident.severity}/5
                    </span>
                    <span className="text-xs font-medium text-slate-500">
                      {scenario.incident.regionName}
                    </span>
                  </div>
                  <h2 className="mt-1 text-lg font-bold text-slate-900">
                    {scenario.incident.title}
                  </h2>
                  <p className="mt-1 text-sm text-slate-700">
                    {plan ? plan.operationalSummary : scenario.incident.description}
                  </p>
                </div>

                {plan ? (
                  <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                    Active Plan v{plan.version} ({plan.situation.aiSource === "gemini" ? "Gemini-assisted" : "Deterministic"})
                  </span>
                ) : null}
              </div>
            </section>

            {/* Map */}
            <LogisticsMap
              scenario={scenario}
              isBusy={isBusy}
              googleMapsKeyConfigured={health.googleMapsKeyConfigured}
              onBlockSegment={(segmentId) =>
                handleTriggerReplan({
                  triggerType: "road_blockage",
                  targetId: segmentId,
                  reason: "Road segment closed via interactive map control",
                })
              }
            />

            {/* Affected Zones & Relief Dispatch Tables */}
            <div className="grid gap-5 lg:grid-cols-2">
              <section
                aria-labelledby="zones-table-heading"
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <h2
                  id="zones-table-heading"
                  className="mb-3 text-base font-semibold text-slate-900"
                >
                  Affected Zones & Priority Ranking
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-600">
                        <th className="py-2 pr-3 font-semibold">Zone</th>
                        <th className="py-2 pr-3 font-semibold">Pop.</th>
                        <th className="py-2 pr-3 font-semibold">Priority</th>
                        <th className="py-2 font-semibold">Demand (W/F/M/R)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {scenario.zones.map((zone) => {
                        const ranked = plan?.impact.rankedZones.find(
                          (r) => r.zoneId === zone.id
                        );
                        const tier = ranked?.priorityTier ?? zone.priorityTier;
                        return (
                          <tr key={zone.id}>
                            <td className="py-2.5 pr-3">
                              <p className="font-semibold text-slate-900">
                                {zone.name}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {zone.notes}
                              </p>
                            </td>
                            <td className="py-2.5 pr-3 font-medium">
                              {zone.estimatedPopulation.toLocaleString("en-US")}
                            </td>
                            <td className="py-2.5 pr-3">
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                  tier === "CRITICAL"
                                    ? "bg-rose-100 text-rose-800"
                                    : tier === "HIGH"
                                      ? "bg-amber-100 text-amber-800"
                                      : "bg-emerald-100 text-emerald-800"
                                }`}
                              >
                                {tier}
                                {ranked ? ` (${ranked.priorityScore})` : ""}
                              </span>
                            </td>
                            <td className="py-2.5 font-mono text-[11px] text-slate-700">
                              {zone.requiredSupplies.water}/
                              {zone.requiredSupplies.food}/
                              {zone.requiredSupplies.medical}/
                              {zone.requiredSupplies.rescue}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              <section
                aria-labelledby="dispatch-table-heading"
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <h2
                  id="dispatch-table-heading"
                  className="mb-3 text-base font-semibold text-slate-900"
                >
                  Active Relief Dispatches & Routes
                </h2>
                {!plan ? (
                  <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-600">
                    Click <strong>Step 5: Run Specialist Agents</strong> to generate deterministic supply allocations and shortest passable routes.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {plan.relief.allocations.map((alloc) => (
                      <div
                        key={alloc.id}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-slate-900">
                            {alloc.vehicleCallsign} → {alloc.zoneName}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              alloc.deliveryStatus === "rerouted"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-sky-100 text-sky-800"
                            }`}
                          >
                            {alloc.deliveryStatus.toUpperCase()} · {alloc.route.totalMinutes} min ({alloc.route.totalDistanceKm} km)
                          </span>
                        </div>
                        <p className="mt-1 text-slate-700">
                          From <strong>{alloc.warehouseName}</strong> via{" "}
                          {alloc.route.steps.map((s) => s.segmentName).join(" → ")}
                        </p>
                        <p className="mt-1 font-mono text-[11px] text-slate-600">
                          Dispatched: {alloc.totalUnits} units (W:{alloc.allocatedSupplies.water} F:{alloc.allocatedSupplies.food} M:{alloc.allocatedSupplies.medical} R:{alloc.allocatedSupplies.rescue})
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        ) : null}

        {activeTab === "inventory" ? (
          <div
            id="panel-inventory"
            role="tabpanel"
            aria-labelledby="tab-inventory"
            className="space-y-5"
          >
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-base font-semibold text-slate-900">
                Depot Relief Inventory & Shortage Analysis
              </h2>
              {plan && plan.inventory.shortages.length > 0 ? (
                <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <p className="font-bold">Supply Shortages Detected:</p>
                  <ul className="mt-1 list-disc pl-4">
                    {plan.inventory.shortages.map((s) => (
                      <li key={s.category}>
                        <strong className="uppercase">{s.category}</strong>: Deficit of{" "}
                        {s.deficit.toLocaleString("en-US")} units ({s.totalAvailable.toLocaleString("en-US")} available vs {s.totalRequired.toLocaleString("en-US")} required)
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="grid gap-4 md:grid-cols-3">
                {scenario.warehouses.map((wh) => (
                  <div
                    key={wh.id}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-4"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900">
                        {wh.name}
                      </h3>
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-800">
                        {wh.status}
                      </span>
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded bg-white p-2 border border-slate-200">
                        <dt className="text-slate-500">Water</dt>
                        <dd className="font-bold text-slate-900">
                          {wh.inventory.water.toLocaleString("en-US")}
                        </dd>
                      </div>
                      <div className="rounded bg-white p-2 border border-slate-200">
                        <dt className="text-slate-500">Food</dt>
                        <dd className="font-bold text-slate-900">
                          {wh.inventory.food.toLocaleString("en-US")}
                        </dd>
                      </div>
                      <div className="rounded bg-white p-2 border border-slate-200">
                        <dt className="text-slate-500">Medical</dt>
                        <dd className="font-bold text-slate-900">
                          {wh.inventory.medical.toLocaleString("en-US")}
                        </dd>
                      </div>
                      <div className="rounded bg-white p-2 border border-slate-200">
                        <dt className="text-slate-500">Rescue</dt>
                        <dd className="font-bold text-slate-900">
                          {wh.inventory.rescue.toLocaleString("en-US")}
                        </dd>
                      </div>
                    </dl>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-base font-semibold text-slate-900">
                Emergency Fleet & Shelter Capacity
              </h2>
              <div className="grid gap-5 lg:grid-cols-2">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-600">
                        <th className="py-2 pr-3">Callsign</th>
                        <th className="py-2 pr-3">Type</th>
                        <th className="py-2 pr-3">Payload Cap.</th>
                        <th className="py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {scenario.vehicles.map((v) => (
                        <tr key={v.id}>
                          <td className="py-2 pr-3 font-semibold">{v.callsign}</td>
                          <td className="py-2 pr-3 text-slate-600">
                            {v.type.replace("_", " ")}
                          </td>
                          <td className="py-2 pr-3">
                            {v.maxPayloadUnits.toLocaleString("en-US")} units
                          </td>
                          <td className="py-2">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                v.status === "unavailable"
                                  ? "bg-red-100 text-red-800"
                                  : "bg-emerald-100 text-emerald-800"
                              }`}
                            >
                              {v.status.toUpperCase()}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-600">
                        <th className="py-2 pr-3">Shelter</th>
                        <th className="py-2 pr-3">Occupancy</th>
                        <th className="py-2">Medical Post</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {scenario.shelters.map((s) => (
                        <tr key={s.id}>
                          <td className="py-2 pr-3 font-semibold">{s.name}</td>
                          <td className="py-2 pr-3">
                            {s.occupied.toLocaleString("en-US")} /{" "}
                            {s.capacity.toLocaleString("en-US")}
                          </td>
                          <td className="py-2">
                            {s.medicalPostReady ? "Ready" : "Requested"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          </div>
        ) : null}

        {activeTab === "swarm" ? (
          <div id="panel-swarm" role="tabpanel" aria-labelledby="tab-swarm">
            <SwarmPipelinePanel
              plan={plan}
              isRunning={isBusy}
              onRunSwarm={handleRunSwarm}
            />
          </div>
        ) : null}

        {activeTab === "replan" ? (
          <div id="panel-replan" role="tabpanel" aria-labelledby="tab-replan">
            <ReplanDiffPanel
              scenario={scenario}
              planDiff={plan?.planDiff}
              isBusy={isBusy}
              onTriggerReplan={handleTriggerReplan}
            />
          </div>
        ) : null}

        {activeTab === "explanations" ? (
          <div
            id="panel-explanations"
            role="tabpanel"
            aria-labelledby="tab-explanations"
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <h2 className="mb-1 text-base font-semibold text-slate-900">
              Explainable Emergency Decisions
            </h2>
            <p className="mb-4 text-xs text-slate-600">
              Every prioritization, resource allocation, route choice, rejection, and replanning change is backed by deterministic operational evidence.
            </p>
            {!plan ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-600">
                Run the 6-Agent Swarm to generate explainable operational decision records.
              </div>
            ) : (
              <div className="space-y-3">
                {plan.explanations.map((exp) => (
                  <article
                    key={exp.id}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-4"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-slate-900 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                        {exp.category}
                      </span>
                      <h3 className="text-sm font-bold text-slate-900">
                        {exp.subject}
                      </h3>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-800">{exp.summary}</p>
                    <ul className="mt-2 list-disc space-y-0.5 pl-5 text-[11px] text-slate-600">
                      {exp.evidence.map((ev, i) => (
                        <li key={i}>{ev}</li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </main>

      <CreateEmergencyModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreate={handleCreateScenario}
        isBusy={isBusy}
      />

      <OperatorAuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={async () => {
          await refreshSession();
          setErrorBanner(null);
          setStatusMessage("Operator authenticated. Ready to execute swarm commands.");
        }}
      />
    </div>
  );
}
