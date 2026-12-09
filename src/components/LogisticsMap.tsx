"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from "@vis.gl/react-google-maps";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  MapPin,
  Navigation,
  ShieldAlert,
  Warehouse as WarehouseIcon,
} from "lucide-react";
import {
  AffectedZone,
  EmergencyScenarioState,
  ReliefAllocation,
  RoadNode,
  RoadSegment,
  Warehouse,
} from "@/types/emergency";

interface LogisticsMapProps {
  scenario: EmergencyScenarioState;
  onBlockSegment: (segmentId: string) => void;
  isBusy: boolean;
}

function GoogleRoutesOverlay({
  allocations,
  nodes,
}: {
  allocations: ReliefAllocation[];
  nodes: RoadNode[];
}) {
  const map = useMap();
  const routesLibrary = useMapsLibrary("routes");

  useEffect(() => {
    if (!map || !routesLibrary || allocations.length === 0) return;

    let cancelled = false;
    const activePolylines: google.maps.Polyline[] = [];

    async function drawRoutes() {
      const nodeById = new Map(nodes.map((n) => [n.id, n]));
      for (const alloc of allocations) {
        if (cancelled || alloc.route.nodeIds.length < 2) continue;
        const originNode = nodeById.get(alloc.route.originNodeId);
        const destNode = nodeById.get(alloc.route.destinationNodeId);
        if (!originNode || !destNode) continue;

        const intermediates = alloc.route.nodeIds
          .slice(1, -1)
          .map((id) => nodeById.get(id))
          .filter((n): n is RoadNode => Boolean(n))
          .map((n) => ({ location: n.coordinates }));

        try {
          const { routes } = await routesLibrary!.Route.computeRoutes({
            origin: originNode.coordinates,
            destination: destNode.coordinates,
            intermediates,
            travelMode: "DRIVING" as google.maps.TravelMode,
            fields: ["path", "legs"],
          });

          if (!cancelled && routes && routes.length > 0) {
            const polylines = routes[0].createPolylines({
              polylineOptions: {
                strokeColor:
                  alloc.deliveryStatus === "rerouted" ? "#d97706" : "#0284c7",
                strokeWeight: 5,
                strokeOpacity: 0.9,
              },
            });
            for (const p of polylines) {
              p.setMap(map);
              activePolylines.push(p);
            }
          }
        } catch {
          // Graceful fallback if Routes API key lacks route quota or in demo mode
        }
      }
    }

    drawRoutes();
    return () => {
      cancelled = true;
      for (const p of activePolylines) {
        p.setMap(null);
      }
    };
  }, [map, routesLibrary, allocations, nodes]);

  return null;
}

function TacticalNetworkSvgMap({
  scenario,
  onBlockSegment,
  isBusy,
}: LogisticsMapProps) {
  const [selectedSegId, setSelectedSegId] = useState<string | null>(null);

  const bounds = useMemo(() => {
    const lats = scenario.nodes.map((n) => n.coordinates.lat);
    const lngs = scenario.nodes.map((n) => n.coordinates.lng);
    const minLat = Math.min(...lats) - 0.025;
    const maxLat = Math.max(...lats) + 0.025;
    const minLng = Math.min(...lngs) - 0.03;
    const maxLng = Math.max(...lngs) + 0.03;
    return { minLat, maxLat, minLng, maxLng };
  }, [scenario.nodes]);

  const project = (lat: number, lng: number) => {
    const width = 820;
    const height = 430;
    const x =
      ((lng - bounds.minLng) / Math.max(0.001, bounds.maxLng - bounds.minLng)) *
        (width - 100) +
      50;
    const y =
      height -
      50 -
      ((lat - bounds.minLat) / Math.max(0.001, bounds.maxLat - bounds.minLat)) *
        (height - 100);
    return { x, y };
  };

  const nodeMap = useMemo(
    () => new Map(scenario.nodes.map((n) => [n.id, n])),
    [scenario.nodes]
  );

  const activeSegmentIds = useMemo(() => {
    const set = new Set<string>();
    const reroutedSet = new Set<string>();
    const allocations = scenario.currentPlan?.relief.allocations ?? [];
    for (const alloc of allocations) {
      for (const step of alloc.route.steps) {
        set.add(step.segmentId);
        if (alloc.deliveryStatus === "rerouted") {
          reroutedSet.add(step.segmentId);
        }
      }
    }
    return { active: set, rerouted: reroutedSet };
  }, [scenario.currentPlan]);

  const selectedSeg = scenario.roadSegments.find((s) => s.id === selectedSegId);

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-950 text-slate-100">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/90 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-medium text-sky-300">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> Depot / Warehouse
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-rose-300">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Critical Zone
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-300">
              <span className="h-0.5 w-4 bg-sky-400" /> Active Route
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-amber-300">
              <span className="h-0.5 w-4 bg-amber-400" /> Rerouted Path
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-red-400">
              <span className="h-0.5 w-4 border-t-2 border-dashed border-red-500" /> Blocked Road
            </span>
          </div>
          <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
            Click any corridor to inspect or block
          </span>
        </div>

        <svg
          viewBox="0 0 820 430"
          role="img"
          aria-label="Interactive emergency logistics and supply route network map"
          className="h-[360px] w-full select-none sm:h-[420px]"
        >
          {/* Subtle coordinate grid */}
          <defs>
            <pattern
              id="tactical-grid"
              width="40"
              height="40"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="#1e293b"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="820" height="430" fill="url(#tactical-grid)" />

          {/* Road Segments */}
          {scenario.roadSegments.map((seg) => {
            const from = nodeMap.get(seg.fromNodeId);
            const to = nodeMap.get(seg.toNodeId);
            if (!from || !to) return null;

            const p1 = project(from.coordinates.lat, from.coordinates.lng);
            const p2 = project(to.coordinates.lat, to.coordinates.lng);
            const mx = (p1.x + p2.x) / 2;
            const my = (p1.y + p2.y) / 2;

            const isBlocked = seg.status === "blocked";
            const isRerouted = activeSegmentIds.rerouted.has(seg.id);
            const isActive = activeSegmentIds.active.has(seg.id);
            const isSelected = selectedSegId === seg.id;

            const stroke = isBlocked
              ? "#ef4444"
              : isRerouted
                ? "#f59e0b"
                : isActive
                  ? "#38bdf8"
                  : "#475569";

            return (
              <g
                key={seg.id}
                className="cursor-pointer"
                onClick={() => setSelectedSegId(seg.id)}
              >
                {/* Invisible wider hit target for easy click/tap */}
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke="transparent"
                  strokeWidth={16}
                />
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={stroke}
                  strokeWidth={isSelected ? 6 : isActive || isBlocked ? 4 : 2}
                  strokeDasharray={isBlocked ? "7 5" : undefined}
                  strokeOpacity={isActive || isBlocked ? 0.95 : 0.65}
                />
                {isBlocked && (
                  <g transform={`translate(${mx}, ${my})`}>
                    <circle r="10" fill="#7f1d1d" stroke="#ef4444" strokeWidth="2" />
                    <path
                      d="M-4 -4 L4 4 M4 -4 L-4 4"
                      stroke="#fecaca"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </g>
                )}
              </g>
            );
          })}

          {/* Junction Nodes */}
          {scenario.nodes
            .filter((n) => n.kind === "junction")
            .map((node) => {
              const p = project(node.coordinates.lat, node.coordinates.lng);
              return (
                <g key={node.id} transform={`translate(${p.x}, ${p.y})`}>
                  <circle r="5" fill="#94a3b8" stroke="#0f172a" strokeWidth="2" />
                  <text
                    y="-10"
                    textAnchor="middle"
                    className="fill-slate-400 text-[10px] font-medium"
                  >
                    {node.label}
                  </text>
                </g>
              );
            })}

          {/* Warehouses */}
          {scenario.warehouses.map((wh: Warehouse) => {
            const p = project(wh.coordinates.lat, wh.coordinates.lng);
            return (
              <g key={wh.id} transform={`translate(${p.x}, ${p.y})`}>
                <rect
                  x="-11"
                  y="-11"
                  width="22"
                  height="22"
                  rx="5"
                  fill="#0284c7"
                  stroke="#e0f2fe"
                  strokeWidth="2"
                />
                <text
                  y="24"
                  textAnchor="middle"
                  className="fill-sky-200 text-[11px] font-semibold"
                >
                  {wh.name.split("(")[0].trim()}
                </text>
              </g>
            );
          })}

          {/* Affected Zones */}
          {scenario.zones.map((zone: AffectedZone) => {
            const p = project(zone.coordinates.lat, zone.coordinates.lng);
            const ranked = scenario.currentPlan?.impact.rankedZones.find(
              (r) => r.zoneId === zone.id
            );
            const tier = ranked?.priorityTier ?? zone.priorityTier;
            const fill =
              tier === "CRITICAL"
                ? "#e11d48"
                : tier === "HIGH"
                  ? "#d97706"
                  : "#10b981";
            return (
              <g key={zone.id} transform={`translate(${p.x}, ${p.y})`}>
                <circle r="18" fill={fill} fillOpacity="0.22" />
                <circle
                  r="10"
                  fill={fill}
                  stroke="#ffffff"
                  strokeWidth="2"
                />
                <text
                  y="-15"
                  textAnchor="middle"
                  className="fill-white text-[11px] font-semibold"
                >
                  {zone.name}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected Corridor Inspector */}
      {selectedSeg ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
          <div>
            <p className="font-semibold text-slate-900">
              Corridor: {selectedSeg.name}
            </p>
            <p className="text-xs text-slate-600">
              Distance: {selectedSeg.distanceKm} km · Base ETA:{" "}
              {selectedSeg.baseTravelMinutes} min · Flood Risk:{" "}
              <span className="uppercase font-medium">{selectedSeg.floodRisk}</span> ·
              Status:{" "}
              <span
                className={
                  selectedSeg.status === "blocked"
                    ? "font-semibold text-red-700"
                    : "font-semibold text-emerald-700"
                }
              >
                {selectedSeg.status.toUpperCase()}
              </span>
            </p>
          </div>
          {selectedSeg.status !== "blocked" ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onBlockSegment(selectedSeg.id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-red-700 disabled:opacity-50"
            >
              <Ban className="h-3.5 w-3.5" aria-hidden="true" />
              Block Road & Auto-Replan
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              {selectedSeg.blockReason ?? "Blocked"}
            </span>
          )}
        </div>
      ) : null}
    </div>
  );
}

export function LogisticsMap({
  scenario,
  onBlockSegment,
  isBusy,
  googleMapsKeyConfigured,
}: LogisticsMapProps & { googleMapsKeyConfigured: boolean }) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";
  const mapId = process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID";
  const [viewMode, setViewMode] = useState<"tactical" | "google">(
    googleMapsKeyConfigured ? "google" : "tactical"
  );

  const allocations = scenario.currentPlan?.relief.allocations ?? [];

  return (
    <section
      aria-labelledby="map-heading"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="map-heading" className="text-base font-semibold text-slate-900">
            Geospatial Relief & Route Corridor Map
          </h2>
          <p className="text-xs text-slate-600">
            Visualizes depots, prioritized disaster zones, blocked corridors, and active vehicle dispatches.
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setViewMode("tactical")}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
              viewMode === "tactical"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Tactical Graph Map
          </button>
          <button
            type="button"
            onClick={() => setViewMode("google")}
            disabled={!googleMapsKeyConfigured}
            title={
              googleMapsKeyConfigured
                ? "Switch to live Google Maps Platform view"
                : "Configure NEXT_PUBLIC_GOOGLE_MAPS_API_KEY to enable live Google Maps tiles"
            }
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
              viewMode === "google"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
            }`}
          >
            Google Maps Live
          </button>
        </div>
      </div>

      {viewMode === "google" && googleMapsKeyConfigured && apiKey ? (
        <div className="h-[420px] w-full overflow-hidden rounded-xl border border-slate-200">
          <APIProvider apiKey={apiKey}>
            <GoogleMap
              style={{ width: "100%", height: "100%" }}
              defaultCenter={scenario.incident.center}
              defaultZoom={11}
              mapId={mapId}
              internalUsageAttributionIds={["gmp_git_agentskills_v1"]}
            >
              {scenario.warehouses.map((wh) => (
                <AdvancedMarker
                  key={wh.id}
                  position={wh.coordinates}
                  title={`Warehouse: ${wh.name}`}
                >
                  <Pin
                    background="#0284c7"
                    borderColor="#e0f2fe"
                    glyphColor="#ffffff"
                  />
                </AdvancedMarker>
              ))}
              {scenario.zones.map((zone) => (
                <AdvancedMarker
                  key={zone.id}
                  position={zone.coordinates}
                  title={`Affected Zone: ${zone.name}`}
                >
                  <Pin
                    background={
                      zone.priorityTier === "CRITICAL" ? "#e11d48" : "#d97706"
                    }
                    borderColor="#ffffff"
                    glyphColor="#ffffff"
                  />
                </AdvancedMarker>
              ))}
              <GoogleRoutesOverlay
                allocations={allocations}
                nodes={scenario.nodes}
              />
            </GoogleMap>
          </APIProvider>
        </div>
      ) : (
        <TacticalNetworkSvgMap
          scenario={scenario}
          onBlockSegment={onBlockSegment}
          isBusy={isBusy}
        />
      )}

      {/* Quick Corridor Road-Blockage Bar */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <Navigation className="h-4 w-4 text-sky-600" aria-hidden="true" />
          <span>
            {allocations.length > 0
              ? `${allocations.length} active route(s) computed`
              : "Run Swarm Agents to compute optimal routes"}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {scenario.roadSegments.filter((s) => s.status === "blocked").length}{" "}
            blocked road(s)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {scenario.roadSegments
            .filter(
              (s) =>
                s.id === "seg-guindy-adyar" ||
                s.id === "seg-guindy-velachery" ||
                s.id === "seg-north-ennore"
            )
            .map((seg: RoadSegment) => {
              const blocked = seg.status === "blocked";
              return (
                <button
                  key={seg.id}
                  type="button"
                  disabled={isBusy || blocked}
                  onClick={() => onBlockSegment(seg.id)}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                    blocked
                      ? "border-red-200 bg-red-50 text-red-700"
                      : "border-slate-300 bg-white text-slate-700 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                  } disabled:opacity-60`}
                >
                  {blocked ? (
                    <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {blocked ? `${seg.name} (Blocked)` : `Block ${seg.name}`}
                </button>
              );
            })}
        </div>
      </div>

      {/* Live Map Status Chips */}
      <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1">
          <WarehouseIcon className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
          {scenario.warehouses.length} Depots
        </span>
        <span className="inline-flex items-center gap-1">
          <MapPin className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
          {scenario.zones.length} Zones
        </span>
        <span className="inline-flex items-center gap-1">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
          {scenario.shelters.length} Shelters
        </span>
      </div>
    </section>
  );
}
