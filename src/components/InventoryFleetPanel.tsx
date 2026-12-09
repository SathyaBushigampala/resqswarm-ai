"use client";

import React from "react";
import { EmergencyScenarioState, ResponsePlan } from "@/types/emergency";

interface InventoryFleetPanelProps {
  scenario: EmergencyScenarioState;
  plan: ResponsePlan | null;
}

/**
 * Displays depot relief stock, shortage alerts, fleet readiness/locations,
 * and shelter occupancy in accessible, semantic tables.
 */
export function InventoryFleetPanel({
  scenario,
  plan,
}: InventoryFleetPanelProps) {
  const dispatchedIds = new Set(
    (plan?.relief.allocations ?? []).map((a) => a.vehicleId)
  );
  const nodeLabelById = new Map(scenario.nodes.map((n) => [n.id, n.label]));

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-base font-semibold text-slate-900">
          Depot Relief Inventory & Shortage Analysis
        </h2>
        {plan && plan.inventory.shortages.length > 0 ? (
          <div
            role="status"
            className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
          >
            <p className="font-bold">Supply Shortages Detected:</p>
            <ul className="mt-1 list-disc pl-4">
              {plan.inventory.shortages.map((s) => (
                <li key={s.category}>
                  <strong className="uppercase">{s.category}</strong>: Deficit of{" "}
                  {s.deficit.toLocaleString("en-US")} units (
                  {s.totalAvailable.toLocaleString("en-US")} available vs{" "}
                  {s.totalRequired.toLocaleString("en-US")} required)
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
                <h3 className="text-sm font-bold text-slate-900">{wh.name}</h3>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-800">
                  {wh.status}
                </span>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded border border-slate-200 bg-white p-2">
                  <dt className="text-slate-500">Water</dt>
                  <dd className="font-bold text-slate-900">
                    {wh.inventory.water.toLocaleString("en-US")}
                  </dd>
                </div>
                <div className="rounded border border-slate-200 bg-white p-2">
                  <dt className="text-slate-500">Food</dt>
                  <dd className="font-bold text-slate-900">
                    {wh.inventory.food.toLocaleString("en-US")}
                  </dd>
                </div>
                <div className="rounded border border-slate-200 bg-white p-2">
                  <dt className="text-slate-500">Medical</dt>
                  <dd className="font-bold text-slate-900">
                    {wh.inventory.medical.toLocaleString("en-US")}
                  </dd>
                </div>
                <div className="rounded border border-slate-200 bg-white p-2">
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
          Emergency Fleet Locations & Shelter Capacity
        </h2>
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    Callsign
                  </th>
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    Location
                  </th>
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    Payload Cap.
                  </th>
                  <th scope="col" className="py-2 font-semibold">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scenario.vehicles.map((v) => {
                  const isDispatched =
                    v.status === "dispatched" || dispatchedIds.has(v.id);
                  const displayStatus =
                    v.status === "unavailable"
                      ? "UNAVAILABLE"
                      : isDispatched
                        ? "DISPATCHED"
                        : "AVAILABLE";
                  return (
                    <tr key={v.id}>
                      <td className="py-2 pr-3 font-semibold text-slate-900">
                        {v.callsign}
                      </td>
                      <td className="py-2 pr-3 text-slate-600">
                        {nodeLabelById.get(v.currentNodeId) ?? v.currentNodeId}
                      </td>
                      <td className="py-2 pr-3">
                        {v.maxPayloadUnits.toLocaleString("en-US")} units
                      </td>
                      <td className="py-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            displayStatus === "UNAVAILABLE"
                              ? "bg-red-100 text-red-800"
                              : displayStatus === "DISPATCHED"
                                ? "bg-sky-100 text-sky-800"
                                : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {displayStatus}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    Shelter
                  </th>
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    Occupancy
                  </th>
                  <th scope="col" className="py-2 font-semibold">
                    Medical Post
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scenario.shelters.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 pr-3 font-semibold text-slate-900">
                      {s.name}
                    </td>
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
  );
}
