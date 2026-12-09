"use client";

import React from "react";
import { CloudRain, Eye, Waves, Wind } from "lucide-react";
import { WeatherTelemetry } from "@/types/emergency";

interface WeatherTelemetryStripProps {
  weather?: WeatherTelemetry;
}

/**
 * Monitors simulated/live weather telemetry (rainfall, wind speed,
 * flood crest, visibility) used by Situation & Route Intelligence agents.
 */
export function WeatherTelemetryStrip({ weather }: WeatherTelemetryStripProps) {
  if (!weather) return null;

  return (
    <section
      aria-label="Live weather and hazard telemetry"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-2.5 text-xs text-slate-800"
    >
      <div className="flex items-center gap-2">
        <span className="rounded bg-rose-700 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
          WEATHER {weather.advisoryLevel}
        </span>
        <span className="font-semibold text-slate-900">{weather.condition}</span>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
        <span className="inline-flex items-center gap-1">
          <CloudRain className="h-3.5 w-3.5 text-sky-700" aria-hidden="true" />
          <strong>{weather.rainfallMmPerHr}</strong> mm/hr
        </span>
        <span className="inline-flex items-center gap-1">
          <Wind className="h-3.5 w-3.5 text-sky-700" aria-hidden="true" />
          <strong>{weather.windSpeedKmh}</strong> km/h
        </span>
        <span className="inline-flex items-center gap-1">
          <Waves className="h-3.5 w-3.5 text-rose-700" aria-hidden="true" />
          Flood Crest: <strong>{weather.floodCrestMeters} m</strong>
        </span>
        <span className="inline-flex items-center gap-1">
          <Eye className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
          Visibility: <strong>{weather.visibilityKm} km</strong>
        </span>
      </div>
    </section>
  );
}
