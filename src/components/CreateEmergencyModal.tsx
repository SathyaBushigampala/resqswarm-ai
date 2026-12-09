"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { DisasterType, SeverityLevel } from "@/types/emergency";

interface CreateEmergencyModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (payload: {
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
  }) => Promise<void>;
  isBusy: boolean;
}

export function CreateEmergencyModal({
  open,
  onClose,
  onCreate,
  isBusy,
}: CreateEmergencyModalProps) {
  const [title, setTitle] = useState("");
  const [disasterType, setDisasterType] = useState<DisasterType>("cyclone");
  const [severity, setSeverity] = useState<SeverityLevel>(4);
  const [regionName, setRegionName] = useState("East Coast Corridor (Simulated)");
  const [zoneName, setZoneName] = useState("Coastal Harbor Ward");
  const [estimatedPopulation, setEstimatedPopulation] = useState(14500);
  const [water, setWater] = useState(2400);
  const [food, setFood] = useState(1800);
  const [medical, setMedical] = useState(450);
  const [rescue, setRescue] = useState(110);
  const [description, setDescription] = useState(
    "Simulated Category-3 cyclone landfall causing tidal surge, power loss, and arterial road debris."
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (title.trim().length < 3) {
      setError("Please enter a scenario title of at least 3 characters.");
      return;
    }
    if (description.trim().length < 10) {
      setError("Please enter a situation description of at least 10 characters.");
      return;
    }
    try {
      await onCreate({
        title: title.trim(),
        disasterType,
        severity,
        regionName: regionName.trim(),
        description: description.trim(),
        zoneName: zoneName.trim(),
        estimatedPopulation,
        requiredSupplies: { water, food, medical, rescue },
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create scenario.");
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="create-modal-title" className="text-lg font-bold text-slate-900">
            Create Simulated Emergency Scenario
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create emergency dialog"
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
            >
              {error}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="inc-title"
              className="block text-xs font-semibold text-slate-700"
            >
              Scenario Title
            </label>
            <input
              id="inc-title"
              type="text"
              required
              minLength={3}
              maxLength={120}
              placeholder="e.g., Bay Surge Cyclone Response"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="inc-type"
                className="block text-xs font-semibold text-slate-700"
              >
                Disaster Type
              </label>
              <select
                id="inc-type"
                value={disasterType}
                onChange={(e) => setDisasterType(e.target.value as DisasterType)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="flood">Flood</option>
                <option value="cyclone">Cyclone</option>
                <option value="earthquake">Earthquake</option>
                <option value="wildfire">Wildfire</option>
                <option value="landslide">Landslide</option>
                <option value="industrial">Industrial Hazard</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="inc-severity"
                className="block text-xs font-semibold text-slate-700"
              >
                Severity Level (1-5)
              </label>
              <select
                id="inc-severity"
                value={severity}
                onChange={(e) =>
                  setSeverity(Number(e.target.value) as SeverityLevel)
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value={1}>Level 1 — Localized</option>
                <option value={2}>Level 2 — Moderate</option>
                <option value={3}>Level 3 — Serious</option>
                <option value={4}>Level 4 — Severe</option>
                <option value={5}>Level 5 — Catastrophic</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="inc-region"
                className="block text-xs font-semibold text-slate-700"
              >
                Region Name
              </label>
              <input
                id="inc-region"
                type="text"
                required
                value={regionName}
                onChange={(e) => setRegionName(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="inc-zone"
                className="block text-xs font-semibold text-slate-700"
              >
                Primary Affected Zone
              </label>
              <input
                id="inc-zone"
                type="text"
                required
                value={zoneName}
                onChange={(e) => setZoneName(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-5">
            <div className="sm:col-span-1">
              <label
                htmlFor="inc-pop"
                className="block text-xs font-semibold text-slate-700"
              >
                Population
              </label>
              <input
                id="inc-pop"
                type="number"
                min={50}
                max={5000000}
                value={estimatedPopulation}
                onChange={(e) => setEstimatedPopulation(Number(e.target.value))}
                className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-900"
              />
            </div>
            <div>
              <label
                htmlFor="inc-water"
                className="block text-xs font-semibold text-slate-700"
              >
                Water
              </label>
              <input
                id="inc-water"
                type="number"
                min={0}
                value={water}
                onChange={(e) => setWater(Number(e.target.value))}
                className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-900"
              />
            </div>
            <div>
              <label
                htmlFor="inc-food"
                className="block text-xs font-semibold text-slate-700"
              >
                Food
              </label>
              <input
                id="inc-food"
                type="number"
                min={0}
                value={food}
                onChange={(e) => setFood(Number(e.target.value))}
                className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-900"
              />
            </div>
            <div>
              <label
                htmlFor="inc-med"
                className="block text-xs font-semibold text-slate-700"
              >
                Medical
              </label>
              <input
                id="inc-med"
                type="number"
                min={0}
                value={medical}
                onChange={(e) => setMedical(Number(e.target.value))}
                className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-900"
              />
            </div>
            <div>
              <label
                htmlFor="inc-rescue"
                className="block text-xs font-semibold text-slate-700"
              >
                Rescue
              </label>
              <input
                id="inc-rescue"
                type="number"
                min={0}
                value={rescue}
                onChange={(e) => setRescue(Number(e.target.value))}
                className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-900"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="inc-desc"
              className="block text-xs font-semibold text-slate-700"
            >
              Situation Description
            </label>
            <textarea
              id="inc-desc"
              rows={3}
              required
              minLength={10}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isBusy}
              className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
            >
              {isBusy ? "Creating..." : "Create & Load Scenario"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
