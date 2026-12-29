export type CompartmentId = 'A' | 'B' | 'C';

export interface CompartmentState {
  id: CompartmentId;
  code: string;
  label: string;
  shortLabel: string;
  description: string;
  destinationLabel: string;
  fillCount: number;
  capacity: number;
  depositedCount: number;
  qrCode: string;
  status: 'normal' | 'threshold-alert' | 'full' | 'collecting';
  color: string;
  bgColor: string;
  lidOpen: boolean;
  ultrasonicCm: number;
  esp32Status: 'Online · WiFi OK' | 'Lid Open · Sensing' | 'Threshold Alert';
}

export interface Point2D {
  x: number;
  y: number;
}

export interface CollectionStation {
  id: string;
  name: string;
  locationName: string;
  nearestBuildingId: string;
  position: Point2D;
  roadWaypointId: string;
  lastCollectionTime: string;
  status: 'Operational' | 'Collection Alert' | 'Collection In Progress' | 'Serviced';
  compartments: Record<CompartmentId, CompartmentState>;
}

export interface CampusBuilding {
  id: string;
  name: string;
  shortName: string;
  category: 'academic' | 'library' | 'canteen' | 'hostel' | 'entrance' | 'department';
  description: string;
  position: Point2D;
  size: { w: number; h: number; d: number };
  roofColor: string;
  wallColor: string;
  accentColor: string;
  nearestStationId: string;
}

export type ScenarioType = 'expired' | 'unused-new' | 'loose';

export interface SampleMedicineScenario {
  id: string;
  scenarioType: ScenarioType;
  scenarioLabel: string;
  medicineId: string | null;
  medicineName: string;
  activeIngredients: string[];
  expiryLabel: string;
  isExpired: boolean;
  isIntact: boolean;
  recommendedCompartment: CompartmentId;
  destinationName: string;
  handlingTitle: string;
  handlingGuidance: string;
  safetyWarnings: string[];
}

export interface StudentAgent {
  id: string;
  name: string;
  avatarColor: string;
  shirtColor: string;
  position: Point2D;
  path: Point2D[];
  pathIndex: number;
  targetStationId: string;
  scenario: SampleMedicineScenario;
  status: 'entering' | 'walking' | 'scanning' | 'depositing' | 'done';
  statusText: string;
  trackingId?: string;
  createdAt: number;
}

export interface PickupAssignment {
  id: string;
  stationId: string;
  stationName: string;
  locationName: string;
  triggeredCategories: CompartmentId[];
  fillPercent: number;
  status: 'pending' | 'accepted' | 'in-progress' | 'collected';
  createdAt: string;
  acceptedAt?: string;
  collectedAt?: string;
  collectedQuantities?: Record<CompartmentId, number>;
  qrVerified?: boolean;
}

export interface CollectorState {
  accountName: string;
  accountLabel: string;
  status: 'idle' | 'en-route' | 'scanning-qr' | 'collecting' | 'returning' | 'routing-offcampus';
  position: Point2D;
  path: Point2D[];
  pathIndex: number;
  currentStationId: string | null;
  activeAssignmentId: string | null;
  routeQueue: string[];
  visitedStations: string[];
  onboardQuantities: Record<CompartmentId, number>;
  qrScanProgress: number;
  statusMessage: string;
}

export type DestinationCategory = 'recycling-expired' | 'ngo-takeback' | 'recycling-loose';

export interface SimulatedDestination {
  id: string;
  name: string;
  category: DestinationCategory;
  categoryLabel: string;
  verificationStatus: string;
  isSimulatedPartner: true;
  acceptedCategories: CompartmentId[];
  acceptedLabels: string[];
  lat: number;
  lon: number;
  address: string;
  proposedRouteSummary: string;
  collectionStatus: 'Idle' | 'In Transit' | 'Delivered (Simulated)';
  itemsDelivered: number;
  notes: string;
}

export interface TransitShipment {
  id: string;
  destinationId: string;
  destinationName: string;
  compartment: CompartmentId;
  quantity: number;
  progress: number;
  status: 'in-transit' | 'delivered';
  reason: string;
  startedAt: string;
  completedAt?: string;
}

export interface SimulationEvent {
  id: string;
  timestamp: string;
  kind: 'deposit' | 'alert' | 'collector' | 'transit' | 'system';
  actor: string;
  title: string;
  detail: string;
  stationId?: string;
  compartment?: CompartmentId;
  trackingId?: string;
}

export interface DailyActivityPoint {
  day: string;
  expired: number;
  unusedNew: number;
  loose: number;
}

export interface SimulationState {
  running: boolean;
  speed: 1 | 2;
  thresholdPct: number;
  tickCount: number;
  stations: Record<string, CollectionStation>;
  students: StudentAgent[];
  collector: CollectorState;
  assignments: PickupAssignment[];
  destinations: Record<string, SimulatedDestination>;
  shipments: TransitShipment[];
  history: SimulationEvent[];
  weeklyActivity: DailyActivityPoint[];
  completedTrips: number;
  totalDeposited: number;
  totalCollected: number;
  guidedStep: number | null;
  selectedStationId: string;
  activeDropChute: CompartmentId | null;
  inspectedBox3D: CompartmentId | null;
}
