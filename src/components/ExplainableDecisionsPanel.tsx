"use client";

import React from "react";
import { ResponsePlan } from "@/types/emergency";

interface ExplainableDecisionsPanelProps {
  plan: ResponsePlan | null;
}

/**
 * Renders grounded, auditable explanations for zone prioritization,
 * supply allocation, route selection, rejected paths, and replanning deltas.
 */
export function ExplainableDecisionsPanel({
  plan,
}: ExplainableDecisionsPanelProps) {
  return (
    <section
      aria-labelledby="explanations-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <h2
        id="explanations-heading"
        className="mb-1 text-base font-semibold text-slate-900"
      >
        Explainable Emergency Decisions
      </h2>
      <p className="mb-4 text-xs text-slate-600">
        Every prioritization, resource allocation, route choice, rejection, and
        replanning change is backed by deterministic operational evidence.
      </p>

      {!plan ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-600">
          Run the 6-Agent Swarm to generate explainable operational decision
          records.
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
    </section>
  );
}
