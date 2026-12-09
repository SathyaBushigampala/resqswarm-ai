"use client";

import React, { useState } from "react";
import {
  AlertOctagon,
  ArrowRight,
  Ban,
  Flame,
  GitCompare,
  PackageMinus,
  PlusCircle,
  Truck,
} from "lucide-react";
import {
  EmergencyScenarioState,
  PlanDiff,
  ReplanTriggerType,
} from "@/types/emergency";

interface ReplanDiffPanelProps {
  scenario: EmergencyScenarioState;
  planDiff: PlanDiff | undefined;
  isBusy: boolean;
  onTriggerReplan: (params: {
    triggerType: ReplanTriggerType;
    targetId?: string;
    reason?: string;
  }) => void;
}

export function ReplanDiffPanel({
  scenario,
  planDiff,
  isBusy,
  onTriggerReplan,
}: ReplanDiffPanelProps) {
  const openSegments = scenario.roadSegments.filter((s) => s.status === "open");
  const activeVehicles = scenario.vehicles.filter(
    (v) => v.status !== "unavailable"
  );

  const [selectedSegmentId, setSelectedSegmentId] = useState<string>(
    openSegments[1]?.id ?? openSegments[0]?.id ?? ""
  );
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(
    activeVehicles[0]?.id ?? ""
  );
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>(
    scenario.warehouses[0]?.id ?? ""
  );

  return (
    <div className="space-y-5">
      {/* Disruption Triggers */}
      <section
        aria-labelledby="disruption-heading"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="mb-4">
          <h2
            id="disruption-heading"
            className="flex items-center gap-2 text-base font-semibold text-slate-900"
          >
            <AlertOctagon className="h-5 w-5 text-amber-600" aria-hidden="true" />
            Inject Live Field Disruption & Trigger Automatic Replanning
          </h2>
          <p className="text-xs text-slate-600">
            Simulate changing disaster conditions. ResQSwarm AI detects affected deliveries, recomputes graph routes, reallocates stock, and produces an auditable Before vs. After plan diff.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {/* 1. Road Blockage */}
          <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <div>
              <label
                htmlFor="replan-road-select"
                className="block text-xs font-semibold text-slate-800"
              >
                1. Road / Bridge Blockage
              </label>
              <select
                id="replan-road-select"
                value={
                  openSegments.some((s) => s.id === selectedSegmentId)
                    ? selectedSegmentId
                    : openSegments[0]?.id ?? ""
                }
                onChange={(e) => setSelectedSegmentId(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                {openSegments.length === 0 ? (
                  <option value="">All sample segments blocked</option>
                ) : (
                  openSegments.map((seg) => (
                    <option key={seg.id} value={seg.id}>
                      {seg.name} ({seg.distanceKm} km)
                    </option>
                  ))
                )}
              </select>
            </div>
            <button
              type="button"
              disabled={isBusy || openSegments.length === 0}
              onClick={() =>
                onTriggerReplan({
                  triggerType: "road_blockage",
                  targetId:
                    openSegments.some((s) => s.id === selectedSegmentId)
                      ? selectedSegmentId
                      : openSegments[0]?.id,
                  reason: "Bridge approach submerged by flash flood surge",
                })
              }
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              <Ban className="h-3.5 w-3.5" aria-hidden="true" />
              Block Road & Auto-Replan
            </button>
          </div>

          {/* 2. Vehicle Unavailability */}
          <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <div>
              <label
                htmlFor="replan-vehicle-select"
                className="block text-xs font-semibold text-slate-800"
              >
                2. Vehicle Breakdown / Unavailable
              </label>
              <select
                id="replan-vehicle-select"
                value={
                  activeVehicles.some((v) => v.id === selectedVehicleId)
                    ? selectedVehicleId
                    : activeVehicles[0]?.id ?? ""
                }
                onChange={(e) => setSelectedVehicleId(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                {activeVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.callsign} ({v.maxPayloadUnits} units)
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              disabled={isBusy || activeVehicles.length === 0}
              onClick={() =>
                onTriggerReplan({
                  triggerType: "vehicle_unavailable",
                  targetId:
                    activeVehicles.some((v) => v.id === selectedVehicleId)
                      ? selectedVehicleId
                      : activeVehicles[0]?.id,
                  reason: "Axle damage in submerged culvert",
                })
              }
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              <Truck className="h-3.5 w-3.5" aria-hidden="true" />
              Mark Vehicle Offline & Replan
            </button>
          </div>

          {/* 3. Inventory Shortage */}
          <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <div>
              <label
                htmlFor="replan-wh-select"
                className="block text-xs font-semibold text-slate-800"
              >
                3. Depot Inventory Loss
              </label>
              <select
                id="replan-wh-select"
                value={selectedWarehouseId}
                onChange={(e) => setSelectedWarehouseId(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                {scenario.warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                onTriggerReplan({
                  triggerType: "inventory_shortage",
                  targetId: selectedWarehouseId,
                  reason: "Floodwater breached lower warehouse bay",
                })
              }
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-900 disabled:opacity-50"
            >
              <PackageMinus className="h-3.5 w-3.5" aria-hidden="true" />
              Simulate Stock Loss & Replan
            </button>
          </div>

          {/* 4. New Affected Zone */}
          <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <div>
              <p className="text-xs font-semibold text-slate-800">
                4. New Affected Zone Breach
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Add Taramani Tech Corridor Ward (16,200 residents, urgency 89/100) to active response.
              </p>
            </div>
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                onTriggerReplan({
                  triggerType: "new_affected_zone",
                  reason: "Flash breach along Buckingham Canal levee",
                })
              }
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-sky-700 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-50"
            >
              <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Add New Zone & Replan
            </button>
          </div>

          {/* 5. Severity Escalation */}
          <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <div>
              <p className="text-xs font-semibold text-slate-800">
                5. Escalate Disaster Severity
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Current severity: Level {scenario.incident.severity}/5. Escalates demand and priority urgency.
              </p>
            </div>
            <button
              type="button"
              disabled={isBusy || scenario.incident.severity >= 5}
              onClick={() =>
                onTriggerReplan({
                  triggerType: "severity_escalation",
                  reason: "Upstream Chembarambakkam sluice release increased",
                })
              }
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-rose-700 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
            >
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              {scenario.incident.severity >= 5
                ? "Max Severity (5/5)"
                : "Escalate Severity & Replan"}
            </button>
          </div>
        </div>
      </section>

      {/* Before vs After Plan Comparison */}
      <section
        aria-labelledby="diff-heading"
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2
            id="diff-heading"
            className="flex items-center gap-2 text-base font-semibold text-slate-900"
          >
            <GitCompare className="h-5 w-5 text-sky-600" aria-hidden="true" />
            Original vs. Revised Plan Comparison
          </h2>
          {planDiff ? (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
              Trigger: {planDiff.triggerType.replace("_", " ").toUpperCase()}
            </span>
          ) : null}
        </div>

        {!planDiff ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-600">
            No disruption replanning has occurred yet. Run the Swarm Agents first, then block a road or inject any disruption above to view the side-by-side Original vs. Revised comparison.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-950">
              <p className="font-semibold">Reason for Replanning:</p>
              <p className="mt-0.5 text-xs">{planDiff.reasonForChange}</p>
              <p className="mt-2 text-xs font-medium text-slate-800">
                {planDiff.explanationSummary}
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                    <th className="px-3 py-2 font-semibold">Affected Zone</th>
                    <th className="px-3 py-2 font-semibold">Previous Route & ETA</th>
                    <th className="px-3 py-2 font-semibold">Revised Route & ETA</th>
                    <th className="px-3 py-2 font-semibold">Allocation Change</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {planDiff.routeChanges.map((rc) => {
                    const allocDiff = planDiff.allocationChanges.find(
                      (a) => a.zoneId === rc.zoneId
                    );
                    return (
                      <tr key={rc.zoneId} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 font-semibold text-slate-900">
                          {rc.zoneName}
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">
                          {rc.previousRoute.length > 0 ? (
                            <span>
                              {rc.previousRoute.join(" → ")} ({rc.previousMinutes} min)
                            </span>
                          ) : (
                            <span className="italic text-slate-400">None</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-slate-900">
                          {rc.newRoute.length > 0 ? (
                            <span className="inline-flex items-center gap-1">
                              <ArrowRight className="h-3 w-3 text-sky-600 shrink-0" aria-hidden="true" />
                              {rc.newRoute.join(" → ")} ({rc.newMinutes} min)
                            </span>
                          ) : (
                            <span className="font-semibold text-red-700">
                              Unreachable / Pending
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">
                          {allocDiff ? (
                            <span>
                              {allocDiff.previousUnits} → {allocDiff.newUnits} units (
                              {allocDiff.deltaUnits >= 0 ? "+" : ""}
                              {allocDiff.deltaUnits}) · {allocDiff.newWarehouse}
                            </span>
                          ) : (
                            "Unchanged"
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              rc.status === "rerouted"
                                ? "bg-amber-100 text-amber-800"
                                : rc.status === "blocked"
                                  ? "bg-red-100 text-red-800"
                                  : rc.status === "new_assignment"
                                    ? "bg-sky-100 text-sky-800"
                                    : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {rc.status.replace("_", " ").toUpperCase()}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
