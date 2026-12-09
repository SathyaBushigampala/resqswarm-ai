import {
  ComputedRoute,
  RejectedRouteOption,
  RoadNode,
  RoadSegment,
  RouteStep,
} from "@/types/emergency";

interface GraphEdge {
  segment: RoadSegment;
  toNodeId: string;
  effectiveMinutes: number;
}

function getEffectiveMinutes(segment: RoadSegment): number {
  if (segment.status === "congested") {
    return Math.round(segment.baseTravelMinutes * 1.6 * 10) / 10;
  }
  return segment.baseTravelMinutes;
}

export function findShortestRoute(
  originNodeId: string,
  destinationNodeId: string,
  nodes: RoadNode[],
  segments: RoadSegment[],
  ignoreBlocked = false
): ComputedRoute {
  if (originNodeId === destinationNodeId) {
    return {
      originNodeId,
      destinationNodeId,
      nodeIds: [originNodeId],
      steps: [],
      totalDistanceKm: 0,
      totalMinutes: 0,
      feasible: true,
    };
  }

  const nodeIdsSet = new Set(nodes.map((n) => n.id));
  if (!nodeIdsSet.has(originNodeId) || !nodeIdsSet.has(destinationNodeId)) {
    return {
      originNodeId,
      destinationNodeId,
      nodeIds: [],
      steps: [],
      totalDistanceKm: 0,
      totalMinutes: Infinity,
      feasible: false,
      rejectionReason: "Origin or destination node missing from road network.",
    };
  }

  const adj = new Map<string, GraphEdge[]>();
  for (const node of nodes) {
    adj.set(node.id, []);
  }

  for (const seg of segments) {
    if (!ignoreBlocked && seg.status === "blocked") continue;
    const effectiveMinutes = getEffectiveMinutes(seg);
    adj.get(seg.fromNodeId)?.push({
      segment: seg,
      toNodeId: seg.toNodeId,
      effectiveMinutes,
    });
    adj.get(seg.toNodeId)?.push({
      segment: seg,
      toNodeId: seg.fromNodeId,
      effectiveMinutes,
    });
  }

  const dist = new Map<string, number>();
  const prevNode = new Map<string, string>();
  const prevEdge = new Map<string, RoadSegment>();
  const visited = new Set<string>();

  for (const node of nodes) {
    dist.set(node.id, Infinity);
  }
  dist.set(originNodeId, 0);

  while (visited.size < nodes.length) {
    let current: string | null = null;
    let bestDist = Infinity;
    for (const [id, d] of dist.entries()) {
      if (!visited.has(id) && d < bestDist) {
        bestDist = d;
        current = id;
      }
    }
    if (current === null || bestDist === Infinity) break;
    if (current === destinationNodeId) break;

    visited.add(current);
    const edges = adj.get(current) ?? [];
    for (const edge of edges) {
      if (visited.has(edge.toNodeId)) continue;
      const alt = bestDist + edge.effectiveMinutes;
      if (alt < (dist.get(edge.toNodeId) ?? Infinity)) {
        dist.set(edge.toNodeId, alt);
        prevNode.set(edge.toNodeId, current);
        prevEdge.set(edge.toNodeId, edge.segment);
      }
    }
  }

  const finalDist = dist.get(destinationNodeId) ?? Infinity;
  if (!Number.isFinite(finalDist)) {
    return {
      originNodeId,
      destinationNodeId,
      nodeIds: [],
      steps: [],
      totalDistanceKm: 0,
      totalMinutes: Infinity,
      feasible: false,
      rejectionReason: "No unblocked road path connects warehouse to zone.",
    };
  }

  const pathNodes: string[] = [];
  const steps: RouteStep[] = [];
  let cursor: string | undefined = destinationNodeId;

  while (cursor) {
    pathNodes.unshift(cursor);
    const edgeSeg = prevEdge.get(cursor);
    const parent = prevNode.get(cursor);
    if (edgeSeg && parent) {
      steps.unshift({
        segmentId: edgeSeg.id,
        segmentName: edgeSeg.name,
        fromNodeId: parent,
        toNodeId: cursor,
        distanceKm: edgeSeg.distanceKm,
        travelMinutes: getEffectiveMinutes(edgeSeg),
      });
    }
    cursor = parent;
  }

  const totalDistanceKm =
    Math.round(steps.reduce((acc, s) => acc + s.distanceKm, 0) * 10) / 10;
  const totalMinutes =
    Math.round(steps.reduce((acc, s) => acc + s.travelMinutes, 0) * 10) / 10;

  return {
    originNodeId,
    destinationNodeId,
    nodeIds: pathNodes,
    steps,
    totalDistanceKm,
    totalMinutes,
    feasible: true,
  };
}

export function evaluateRoutesWithRejections(
  originNodeId: string,
  destinationNodeId: string,
  nodes: RoadNode[],
  segments: RoadSegment[]
): {
  bestRoute: ComputedRoute;
  rejectedAlternatives: RejectedRouteOption[];
} {
  const bestRoute = findShortestRoute(
    originNodeId,
    destinationNodeId,
    nodes,
    segments,
    false
  );

  const rejectedAlternatives: RejectedRouteOption[] = [];

  // Check if an unblocked baseline route existed that is now rejected due to blockages
  const blockedSegments = segments.filter((s) => s.status === "blocked");
  if (blockedSegments.length > 0) {
    const idealRoute = findShortestRoute(
      originNodeId,
      destinationNodeId,
      nodes,
      segments,
      true
    );
    if (idealRoute.feasible) {
      const hitBlocked = idealRoute.steps.filter((st) =>
        blockedSegments.some((b) => b.id === st.segmentId)
      );
      if (hitBlocked.length > 0) {
        const names = hitBlocked.map((s) => s.segmentName).join(", ");
        const firstBlocked = blockedSegments.find(
          (b) => b.id === hitBlocked[0].segmentId
        );
        rejectedAlternatives.push({
          routeSummary: idealRoute.steps.map((s) => s.segmentName).join(" -> "),
          segmentIds: idealRoute.steps.map((s) => s.segmentId),
          reason: `Rejected: segment "${names}" is blocked (${firstBlocked?.blockReason ?? "impassable"}).`,
        });
      }
    }
  }

  return { bestRoute, rejectedAlternatives };
}
