"use client";

import React from "react";
import {
  Activity,
  Bot,
  CheckCircle2,
  Clock,
  Cpu,
  ShieldCheck,
  Sparkles,
  AlertTriangle,
} from "lucide-react";
import { AgentExecutionRecord, ResponsePlan } from "@/types/emergency";

interface SwarmPipelinePanelProps {
  plan: ResponsePlan | null;
  isRunning: boolean;
  onRunSwarm: () => void;
}

const AGENT_PIPELINE_BLUEPRINT = [
  {
    id: "situation-intelligence",
    label: "Agent A — Situation Intelligence",
    role: "Parses disaster report, hazards, and immediate operational context (Gemini 4 Hydrogen + fallback).",
  },
  {
    id: "impact-assessment",
    label: "Agent B — Impact Assessment",
    role: "Deterministically ranks affected zones by urgency, population, shelter strain, and access.",
  },
  {
    id: "inventory-intelligence",
    label: "Agent C — Inventory Intelligence",
    role: "Reconciles depot stock across water, food, medical, and rescue; detects supply deficits.",
  },
  {
    id: "route-intelligence",
    label: "Agent D — Route Intelligence",
    role: "Computes shortest passable graph corridors and logs rejected blocked/congested paths.",
  },
  {
    id: "relief-planning",
    label: "Agent E — Relief Planning",
    role: "Assigns operational vehicles and stock within payload limits in life-safety priority order.",
  },
  {
    id: "coordination-orchestrator",
    label: "Agent F — Coordination Orchestrator",
    role: "Validates inter-agent handoffs, enforces numeric integrity, and synthesizes the unified plan.",
  },
];

export function SwarmPipelinePanel({
  plan,
  isRunning,
  onRunSwarm,
}: SwarmPipelinePanelProps) {
  const recordsById = new Map<string, AgentExecutionRecord>(
    (plan?.agentRecords ?? []).map((r) => [r.agentId, r])
  );

  return (
    <section
      aria-labelledby="swarm-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="swarm-heading"
            className="flex items-center gap-2 text-base font-semibold text-slate-900"
          >
            <Bot className="h-5 w-5 text-sky-600" aria-hidden="true" />
            6-Agent Coordination Pipeline
          </h2>
          <p className="text-xs text-slate-600">
            Sequential structured JSON orchestration with strict Zod validation and deterministic math guards.
          </p>
        </div>

        <button
          type="button"
          onClick={onRunSwarm}
          disabled={isRunning}
          className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-sky-700 disabled:opacity-60"
        >
          <Activity
            className={`h-4 w-4 ${isRunning ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          {isRunning
            ? "Coordinating Agents..."
            : plan
              ? `Re-Run Swarm (v${plan.version})`
              : "Run Specialist Agents"}
        </button>
      </div>

      <ol className="space-y-3">
        {AGENT_PIPELINE_BLUEPRINT.map((blueprint, index) => {
          const rec = recordsById.get(blueprint.id);
          const status = isRunning
            ? "running"
            : rec?.status ?? "pending";

          return (
            <li
              key={blueprint.id}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[11px] font-bold text-white">
                      {index + 1}
                    </span>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {blueprint.label}
                    </h3>
                    {rec?.usedGemini ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-semibold text-indigo-800">
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                        Gemini ({rec.modelUsed})
                      </span>
                    ) : rec ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        <Cpu className="h-3 w-3" aria-hidden="true" />
                        {rec.modelUsed}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-slate-600">{blueprint.role}</p>
                </div>

                <div className="flex items-center gap-2">
                  {rec ? (
                    <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {rec.durationMs} ms
                    </span>
                  ) : null}
                  {status === "completed" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Verified
                    </span>
                  ) : status === "fallback" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Deterministic Safe Mode
                    </span>
                  ) : status === "running" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-semibold text-sky-800">
                      Executing...
                    </span>
                  ) : (
                    <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                      Standby
                    </span>
                  )}
                </div>
              </div>

              {rec ? (
                <div className="mt-2.5 space-y-2 border-t border-slate-200 pt-2.5">
                  <p className="text-xs font-medium text-slate-800">
                    {rec.summary}
                  </p>
                  {rec.warnings.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {rec.warnings.map((w, wi) => (
                        <span
                          key={wi}
                          className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-[11px] text-amber-800 border border-amber-200"
                        >
                          <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                          {w}
                        </span>
                      ))}
                    </div>
                  ) : null}
                  <details className="text-xs">
                    <summary className="cursor-pointer font-medium text-sky-700 hover:text-sky-900">
                      Inspect structured JSON output
                    </summary>
                    <pre className="mt-1.5 max-h-48 overflow-auto rounded-md bg-slate-900 p-2.5 text-[11px] text-slate-100">
                      {JSON.stringify(rec.structuredOutput, null, 2)}
                    </pre>
                  </details>
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
