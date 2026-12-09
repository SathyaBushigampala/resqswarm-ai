export type DisasterType =
  | "flood"
  | "earthquake"
  | "cyclone"
  | "wildfire"
  | "landslide"
  | "industrial";

export type SeverityLevel = 1 | 2 | 3 | 4 | 5;

export type PriorityTier = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";

export type SupplyCategory = "water" | "food" | "medical" | "rescue";

export type SupplyQuantities = Record<SupplyCategory, number>;

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface EmergencyIncident {
  id: string;
  title: string;
  disasterType: DisasterType;
  severity: SeverityLevel;
  description: string;
  regionName: string;
  reportedAt: string;
  status: "active" | "replanning" | "stabilized";
  isSimulated: boolean;
  center: GeoPoint;
  ownerId?: string;
}

export interface AffectedZone {
  id: string;
  incidentId: string;
  name: string;
  nodeId: string;
  coordinates: GeoPoint;
  estimatedPopulation: number;
  urgencyIndex: number; // 1..100 deterministic score
  priorityTier: PriorityTier;
  priorityScore: number;
  requiredSupplies: SupplyQuantities;
  shelterCapacity: number;
  occupiedShelter: number;
  accessStatus: "accessible" | "restricted" | "cut_off";
  notes: string;
}

export interface Warehouse {
  id: string;
  name: string;
  nodeId: string;
  coordinates: GeoPoint;
  status: "operational" | "degraded" | "offline";
  inventory: SupplyQuantities;
}

export interface Shelter {
  id: string;
  name: string;
  zoneId: string;
  nodeId: string;
  coordinates: GeoPoint;
  capacity: number;
  occupied: number;
  medicalPostReady: boolean;
}

export interface Vehicle {
  id: string;
  callsign: string;
  type: "amphibious_truck" | "relief_convoy" | "medical_van" | "rescue_boat";
  warehouseId: string;
  currentNodeId: string;
  status: "available" | "dispatched" | "unavailable";
  maxPayloadUnits: number;
  speedKmh: number;
  supportedDisasterModes: DisasterType[];
}

export interface RoadNode {
  id: string;
  label: string;
  kind: "warehouse" | "junction" | "zone" | "shelter";
  coordinates: GeoPoint;
}

export interface RoadSegment {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  name: string;
  distanceKm: number;
  baseTravelMinutes: number;
  status: "open" | "congested" | "blocked";
  blockReason?: string;
  floodRisk: "low" | "moderate" | "high";
}

export interface RouteStep {
  segmentId: string;
  segmentName: string;
  fromNodeId: string;
  toNodeId: string;
  distanceKm: number;
  travelMinutes: number;
}

export interface ComputedRoute {
  originNodeId: string;
  destinationNodeId: string;
  nodeIds: string[];
  steps: RouteStep[];
  totalDistanceKm: number;
  totalMinutes: number;
  feasible: boolean;
  rejectionReason?: string;
}

export interface RejectedRouteOption {
  routeSummary: string;
  segmentIds: string[];
  reason: string;
}

export interface ReliefAllocation {
  id: string;
  zoneId: string;
  zoneName: string;
  warehouseId: string;
  warehouseName: string;
  vehicleId: string;
  vehicleCallsign: string;
  allocatedSupplies: SupplyQuantities;
  totalUnits: number;
  unmetDemand: SupplyQuantities;
  route: ComputedRoute;
  rejectedAlternatives: RejectedRouteOption[];
  deliveryStatus: "scheduled" | "in_transit" | "rerouted" | "blocked" | "unfulfilled";
  decisionRationale: string;
}

export interface ShortageReport {
  category: SupplyCategory;
  totalRequired: number;
  totalAvailable: number;
  deficit: number;
  affectedZoneIds: string[];
}

export interface DecisionExplanation {
  id: string;
  category: "priority" | "allocation" | "route" | "rejection" | "replan";
  subject: string;
  summary: string;
  evidence: string[];
}

// --- Multi-Agent Communication Structures ---

export type AgentId =
  | "situation-intelligence"
  | "impact-assessment"
  | "inventory-intelligence"
  | "route-intelligence"
  | "relief-planning"
  | "coordination-orchestrator";

export interface AgentExecutionRecord {
  agentId: AgentId;
  agentName: string;
  order: number;
  status: "pending" | "running" | "completed" | "failed" | "fallback";
  startedAt: string;
  completedAt: string;
  durationMs: number;
  usedGemini: boolean;
  modelUsed: string;
  validationPassed: boolean;
  summary: string;
  structuredOutput: unknown;
  warnings: string[];
}

export interface SituationIntelligenceOutput {
  normalizedDisasterType: DisasterType;
  severity: SeverityLevel;
  operationalSummary: string;
  keyHazards: string[];
  immediateDirectives: string[];
  aiSource: "gemini" | "deterministic";
}

export interface ImpactAssessmentOutput {
  rankedZones: Array<{
    zoneId: string;
    zoneName: string;
    estimatedPopulation: number;
    priorityScore: number;
    priorityTier: PriorityTier;
    rationale: string;
  }>;
  totalAffectedPopulation: number;
  criticalZoneCount: number;
}

export interface InventoryIntelligenceOutput {
  availableTotals: SupplyQuantities;
  requiredTotals: SupplyQuantities;
  shortages: ShortageReport[];
  feasibleFulfillmentRatio: number;
  recommendations: string[];
}

export interface RouteIntelligenceOutput {
  feasibleRoutesCount: number;
  blockedSegments: Array<{ id: string; name: string; reason: string }>;
  warehouseToZoneRoutes: Record<string, ComputedRoute>;
  rejectedOptions: RejectedRouteOption[];
}

export interface ReliefPlanningOutput {
  allocations: ReliefAllocation[];
  unassignedZones: Array<{ zoneId: string; zoneName: string; reason: string }>;
  totalUnitsAllocated: number;
  vehiclesDeployed: number;
}

export interface PlanDiff {
  triggerType: ReplanTriggerType;
  triggerDescription: string;
  timestamp: string;
  affectedAllocationIds: string[];
  routeChanges: Array<{
    zoneId: string;
    zoneName: string;
    previousRoute: string[];
    newRoute: string[];
    previousMinutes: number;
    newMinutes: number;
    status: "rerouted" | "blocked" | "unchanged" | "new_assignment";
  }>;
  allocationChanges: Array<{
    zoneId: string;
    zoneName: string;
    previousUnits: number;
    newUnits: number;
    previousWarehouse: string;
    newWarehouse: string;
    deltaUnits: number;
  }>;
  reasonForChange: string;
  explanationSummary: string;
}

export type ReplanTriggerType =
  | "road_blockage"
  | "vehicle_unavailable"
  | "inventory_shortage"
  | "new_affected_zone"
  | "severity_escalation";

export interface ResponsePlan {
  id: string;
  incidentId: string;
  version: number;
  createdAt: string;
  situation: SituationIntelligenceOutput;
  impact: ImpactAssessmentOutput;
  inventory: InventoryIntelligenceOutput;
  routing: RouteIntelligenceOutput;
  relief: ReliefPlanningOutput;
  explanations: DecisionExplanation[];
  agentRecords: AgentExecutionRecord[];
  operationalSummary: string;
  planDiff?: PlanDiff;
}

export interface WeatherTelemetry {
  condition: string;
  rainfallMmPerHr: number;
  windSpeedKmh: number;
  floodCrestMeters: number;
  visibilityKm: number;
  advisoryLevel: "WATCH" | "WARNING" | "EMERGENCY";
  updatedAt: string;
}

export interface EmergencyScenarioState {
  incident: EmergencyIncident;
  weather?: WeatherTelemetry;
  zones: AffectedZone[];
  warehouses: Warehouse[];
  shelters: Shelter[];
  vehicles: Vehicle[];
  nodes: RoadNode[];
  roadSegments: RoadSegment[];
  currentPlan: ResponsePlan | null;
  previousPlan: ResponsePlan | null;
}
