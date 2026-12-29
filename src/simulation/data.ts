import type {
  CampusBuilding,
  CollectionStation,
  CompartmentId,
  CompartmentState,
  DailyActivityPoint,
  Point2D,
  SampleMedicineScenario,
  SimulatedDestination,
} from './types';

export const CAMPUS_ORIGIN_GEO = {
  name: 'MedCycle Campus Collection Box (Simulated)',
  lat: 12.9336,
  lon: 77.5754,
};

export const COLLECTOR_DEPOT_POS: Point2D = { x: 195, y: 495 };
export const SINGLE_BOX_ID = 'MEDBOX-01';

export const CAMPUS_BUILDINGS: CampusBuilding[] = [
  {
    id: 'academic',
    name: 'Main Academic Block',
    shortName: 'Academic Block',
    category: 'academic',
    description: 'Lecture halls & classrooms.',
    position: { x: 280, y: 150 },
    size: { w: 175, h: 95, d: 48 },
    roofColor: '#d9a17f',
    wallColor: '#f6efe0',
    accentColor: '#b67e60',
    nearestStationId: SINGLE_BOX_ID,
  },
  {
    id: 'library',
    name: 'Central Campus Library',
    shortName: 'Library',
    category: 'library',
    description: 'Reading hall & student resource wing.',
    position: { x: 690, y: 155 },
    size: { w: 155, h: 92, d: 44 },
    roofColor: '#8ba88e',
    wallColor: '#f9f8ef',
    accentColor: '#2d523a',
    nearestStationId: SINGLE_BOX_ID,
  },
  {
    id: 'canteen',
    name: 'Student Canteen',
    shortName: 'Canteen',
    category: 'canteen',
    description: 'Campus dining pavilion.',
    position: { x: 212, y: 340 },
    size: { w: 135, h: 78, d: 34 },
    roofColor: '#e2c578',
    wallColor: '#fffbed',
    accentColor: '#a6863c',
    nearestStationId: SINGLE_BOX_ID,
  },
  {
    id: 'hostel',
    name: 'Student Hostel Residences',
    shortName: 'Hostel',
    category: 'hostel',
    description: 'Student dormitories where unused & expired medicines accumulate.',
    position: { x: 772, y: 455 },
    size: { w: 170, h: 96, d: 52 },
    roofColor: '#c99374',
    wallColor: '#faf4e8',
    accentColor: '#9d684c',
    nearestStationId: SINGLE_BOX_ID,
  },
  {
    id: 'entrance',
    name: 'Campus Main Entrance & Dispatch Gate',
    shortName: 'Main Entrance',
    category: 'entrance',
    description: 'Campus gate where collector vans depart to NGOs & recycling centers.',
    position: { x: 180, y: 495 },
    size: { w: 118, h: 66, d: 30 },
    roofColor: '#486c58',
    wallColor: '#eef2e4',
    accentColor: '#254c3c',
    nearestStationId: SINGLE_BOX_ID,
  },
];

// Graph of campus road/walkway intersections leading straight to the single physical kiosk
export const CAMPUS_WAYPOINTS: Record<string, Point2D> = {
  gate: { x: 195, y: 495 },
  westJunction: { x: 290, y: 430 },
  canteenPlaza: { x: 350, y: 335 },
  northAcademic: { x: 365, y: 220 },
  libraryPlaza: { x: 615, y: 225 },
  hostelWalk: { x: 645, y: 465 },
  southMid: { x: 485, y: 445 },
  box1: { x: 485, y: 315 },
};

export const CAMPUS_GRAPH_EDGES: Array<[string, string]> = [
  ['gate', 'westJunction'],
  ['westJunction', 'southMid'],
  ['southMid', 'hostelWalk'],
  ['westJunction', 'canteenPlaza'],
  ['canteenPlaza', 'box1'],
  ['southMid', 'box1'],
  ['northAcademic', 'box1'],
  ['libraryPlaza', 'box1'],
  ['hostelWalk', 'box1'],
  ['northAcademic', 'canteenPlaza'],
  ['northAcademic', 'libraryPlaza'],
];

export function findCampusPath(from: Point2D, toWaypointId: string): Point2D[] {
  const waypointEntries = Object.entries(CAMPUS_WAYPOINTS);
  let startId = 'gate';
  let bestDist = Infinity;
  for (const [id, pt] of waypointEntries) {
    const d = Math.hypot(pt.x - from.x, pt.y - from.y);
    if (d < bestDist) {
      bestDist = d;
      startId = id;
    }
  }
  if (startId === toWaypointId) {
    return [CAMPUS_WAYPOINTS[toWaypointId]];
  }
  const adj: Record<string, string[]> = {};
  for (const [a, b] of CAMPUS_GRAPH_EDGES) {
    adj[a] = adj[a] || [];
    adj[b] = adj[b] || [];
    adj[a].push(b);
    adj[b].push(a);
  }
  const dist: Record<string, number> = { [startId]: 0 };
  const prev: Record<string, string | null> = { [startId]: null };
  const unvisited = new Set(Object.keys(CAMPUS_WAYPOINTS));

  while (unvisited.size > 0) {
    let curr: string | null = null;
    for (const id of unvisited) {
      if (dist[id] !== undefined && (curr === null || dist[id] < dist[curr])) {
        curr = id;
      }
    }
    if (!curr || curr === toWaypointId) break;
    unvisited.delete(curr);
    for (const neighbor of adj[curr] || []) {
      if (!unvisited.has(neighbor)) continue;
      const w = Math.hypot(
        CAMPUS_WAYPOINTS[neighbor].x - CAMPUS_WAYPOINTS[curr].x,
        CAMPUS_WAYPOINTS[neighbor].y - CAMPUS_WAYPOINTS[curr].y
      );
      const alt = dist[curr] + w;
      if (dist[neighbor] === undefined || alt < dist[neighbor]) {
        dist[neighbor] = alt;
        prev[neighbor] = curr;
      }
    }
  }

  const chain: Point2D[] = [];
  let step: string | null = toWaypointId;
  while (step) {
    chain.unshift(CAMPUS_WAYPOINTS[step]);
    step = prev[step] ?? null;
  }
  return chain.length ? chain : [CAMPUS_WAYPOINTS[toWaypointId]];
}

export const CAMPUS_TREES: Array<{ x: number; y: number; scale: number; variant: 'round' | 'pine' | 'bush' }> = [
  { x: 120, y: 205, scale: 1.0, variant: 'round' },
  { x: 145, y: 315, scale: 0.9, variant: 'pine' },
  { x: 485, y: 140, scale: 0.95, variant: 'pine' },
  { x: 805, y: 280, scale: 1.0, variant: 'round' },
  { x: 830, y: 355, scale: 0.85, variant: 'pine' },
  { x: 345, y: 505, scale: 0.9, variant: 'round' },
  { x: 450, y: 530, scale: 0.8, variant: 'bush' },
  { x: 560, y: 525, scale: 0.92, variant: 'round' },
  { x: 855, y: 470, scale: 0.95, variant: 'pine' },
  { x: 375, y: 270, scale: 0.78, variant: 'bush' },
  { x: 595, y: 285, scale: 0.78, variant: 'bush' },
];

export function calcUltrasonicCm(fillCount: number, capacity: number): number {
  const ratio = Math.min(1, fillCount / Math.max(1, capacity));
  return Number((28 - ratio * 24.5).toFixed(1));
}

export function makeCompartments(
  stationId: string,
  counts: { A: number; B: number; C: number }
): Record<CompartmentId, CompartmentState> {
  // Small capacity (4 per box) so boxes fill quickly during live demonstration!
  return {
    A: {
      id: 'A',
      code: `${stationId}-EXP`,
      label: 'Expired Medicines',
      shortLabel: 'Expired',
      description:
        'Red/Coral Box — Expired tablets, capsules, syrups. Routed to Recycling & Treatment Centers.',
      destinationLabel: 'Recycling & Pharma Treatment Center (Simulated)',
      fillCount: counts.A,
      capacity: 4,
      depositedCount: counts.A,
      qrCode: `MEDCYCLE-SIM://${stationId}/EXPIRED`,
      status: 'normal',
      color: '#c46246',
      bgColor: '#f8e6df',
      lidOpen: false,
      ultrasonicCm: calcUltrasonicCm(counts.A, 4),
      esp32Status: 'Online · WiFi OK',
    },
    B: {
      id: 'B',
      code: `${stationId}-NEW`,
      label: 'Unused & New Medicines (Not Expired & Intact)',
      shortLabel: 'Unused & New',
      description:
        'Green Box — Unused, unexpired, sealed & intact packs. Routed to a proposed partner for intake assessment.',
      destinationLabel: 'Partner NGO Take-Back Hub (Simulated)',
      fillCount: counts.B,
      capacity: 4,
      depositedCount: counts.B,
      qrCode: `MEDCYCLE-SIM://${stationId}/UNUSED-NEW`,
      status: 'normal',
      color: '#3f7856',
      bgColor: '#e3f0e7',
      lidOpen: false,
      ultrasonicCm: calcUltrasonicCm(counts.B, 4),
      esp32Status: 'Online · WiFi OK',
    },
    C: {
      id: 'C',
      code: `${stationId}-LOOSE`,
      label: 'Loose Medicines',
      shortLabel: 'Loose',
      description:
        'Amber Box — Loose tablets, cut strips, unboxed medicines. Routed back to Recycling Centers.',
      destinationLabel: 'Recycling & Recovery Center (Simulated)',
      fillCount: counts.C,
      capacity: 4,
      depositedCount: counts.C,
      qrCode: `MEDCYCLE-SIM://${stationId}/LOOSE`,
      status: 'normal',
      color: '#c78c36',
      bgColor: '#fbf1db',
      lidOpen: false,
      ultrasonicCm: calcUltrasonicCm(counts.C, 4),
      esp32Status: 'Online · WiFi OK',
    },
  };
}

export function createInitialStations(): Record<string, CollectionStation> {
  return {
    [SINGLE_BOX_ID]: {
      id: SINGLE_BOX_ID,
      name: 'Campus Smart MedCycle Box',
      locationName: 'Central Campus Quad Plaza (Single Physical Box)',
      nearestBuildingId: 'academic',
      position: { x: 485, y: 315 },
      roadWaypointId: 'box1',
      lastCollectionTime: 'Simulated start · 09:00',
      status: 'Operational',
      compartments: makeCompartments(SINGLE_BOX_ID, { A: 2, B: 1, C: 1 }),
    },
  };
}

export const SAMPLE_MEDICINE_SCENARIOS: SampleMedicineScenario[] = [
  {
    id: 'scen-expired-paracetamol',
    scenarioType: 'expired',
    scenarioLabel: 'Expired medicine',
    medicineId: 'paracetamol',
    medicineName: 'Paracetamol 500 mg (Expired 2024-08)',
    activeIngredients: ['Paracetamol (Acetaminophen)'],
    expiryLabel: '2024-08 (Expired)',
    isExpired: true,
    isIntact: true,
    recommendedCompartment: 'A',
    destinationName: 'Recycling & Treatment Center (Simulated)',
    handlingTitle: 'Drop into Compartment 1 — Expired Medicines',
    handlingGuidance:
      'MedCycle App flags this pack as expired and directs the student to Chute 1 (Expired Medicines). Collected items go to a Recycling & Treatment Center.',
    safetyWarnings: [
      'Expired medicines must never be donated, consumed, or used for plants or household cleaning.',
      'Keep tablets sealed inside the blister strip when dropping into the Expired chute.',
    ],
  },
  {
    id: 'scen-unused-new-vitamin-c',
    scenarioType: 'unused-new',
    scenarioLabel: 'Unused & new (unexpired, intact)',
    medicineId: 'vitamin-c',
    medicineName: 'Vitamin C 500 mg (Sealed, Unexpired, Intact)',
    activeIngredients: ['Ascorbic acid'],
    expiryLabel: '2027-09 (Unexpired & Intact)',
    isExpired: false,
    isIntact: true,
    recommendedCompartment: 'B',
    destinationName: 'Partner NGO Take-Back Hub (Simulated)',
    handlingTitle: 'Drop into Compartment 2 — Unused & New Medicines',
    handlingGuidance:
      'Unused, unexpired, and completely intact packs go to Chute 2 (Unused & New). Collected items are taken to NGOs for verified take-back and community use.',
    safetyWarnings: [
      'Only completely unused, unexpired, sealed, and intact packs qualify for NGO take-back.',
      'The demo ends at intake. Any further handling depends on authorized partner rules.',
    ],
  },
  {
    id: 'scen-loose-ibuprofen',
    scenarioType: 'loose',
    scenarioLabel: 'Loose medicines',
    medicineId: 'ibuprofen',
    medicineName: 'Ibuprofen 400 mg (Cut Strip / Loose Tablets)',
    activeIngredients: ['Ibuprofen'],
    expiryLabel: 'Unboxed / Cut strip (Loose)',
    isExpired: false,
    isIntact: false,
    recommendedCompartment: 'C',
    destinationName: 'Recycling & Recovery Center (Simulated)',
    handlingTitle: 'Drop into Compartment 3 — Loose Medicines',
    handlingGuidance:
      'Loose tablets or cut/opened strips cannot be sent to NGOs. MedCycle directs the student to Chute 3 (Loose Medicines), routed back to Recycling Centers.',
    safetyWarnings: [
      'Do not place loose or cut-strip medicines into the Unused & New NGO chute.',
      'Recycling centers safely process loose pharmaceutical materials.',
    ],
  },
];

export function createInitialDestinations(): Record<string, SimulatedDestination> {
  return {
    'dest-recycling-expired': {
      id: 'dest-recycling-expired',
      name: 'MedWaste Recycling & Treatment Center',
      category: 'recycling-expired',
      categoryLabel: 'Recycling Center — Expired Medicines (Simulated)',
      verificationStatus: 'Simulated / Not a confirmed partner',
      isSimulatedPartner: true,
      acceptedCategories: ['A'],
      acceptedLabels: ['Expired Medicines (Compartment A)'],
      lat: 12.9152,
      lon: 77.5565,
      address: 'Simulated Industrial Recycling Zone (illustrative pin)',
      proposedRouteSummary: 'Campus Box → Main Gate → South Recycling Corridor (4.8 km sim)',
      collectionStatus: 'Idle',
      itemsDelivered: 0,
      notes: 'Receives Expired Medicines from the campus box for safe pharmaceutical recycling & disposal.',
    },
    'dest-ngo-takeback': {
      id: 'dest-ngo-takeback',
      name: 'Community Health NGO Take-Back Hub',
      category: 'ngo-takeback',
      categoryLabel: 'NGO — Unused & New Medicines (Simulated)',
      verificationStatus: 'Simulated / Not a confirmed partner',
      isSimulatedPartner: true,
      acceptedCategories: ['B'],
      acceptedLabels: ['Unused, Unexpired & Intact Medicines (Compartment B)'],
      lat: 12.9455,
      lon: 77.5912,
      address: 'Simulated Community Clinic & NGO Hub (illustrative pin)',
      proposedRouteSummary: 'Campus Box → Main Gate → North NGO Avenue (3.4 km sim)',
      collectionStatus: 'Idle',
      itemsDelivered: 0,
      notes: 'Receives Unused & New intact medicines so verified patients/communities can use them.',
    },
    'dest-recycling-loose': {
      id: 'dest-recycling-loose',
      name: 'Campus-Region Pharma Recycling Facility',
      category: 'recycling-loose',
      categoryLabel: 'Recycling Center — Loose Medicines (Simulated)',
      verificationStatus: 'Simulated / Not a confirmed partner',
      isSimulatedPartner: true,
      acceptedCategories: ['C'],
      acceptedLabels: ['Loose Medicines (Compartment C)'],
      lat: 12.9272,
      lon: 77.6028,
      address: 'Simulated Recovery & Recycling Park (illustrative pin)',
      proposedRouteSummary: 'Campus Box → Main Gate → East Recycling Link (3.9 km sim)',
      collectionStatus: 'Idle',
      itemsDelivered: 0,
      notes: 'Receives Loose Medicines (unboxed tablets & cut strips) for specialized recycling & recovery.',
    },
  };
}

export function createInitialWeeklyActivity(): DailyActivityPoint[] {
  return [
    { day: 'Mon', expired: 2, unusedNew: 1, loose: 1 },
    { day: 'Tue', expired: 3, unusedNew: 2, loose: 2 },
    { day: 'Wed', expired: 1, unusedNew: 2, loose: 1 },
    { day: 'Thu', expired: 3, unusedNew: 1, loose: 2 },
    { day: 'Fri', expired: 2, unusedNew: 3, loose: 1 },
    { day: 'Sat', expired: 1, unusedNew: 1, loose: 1 },
    { day: 'Today (Sim)', expired: 2, unusedNew: 1, loose: 1 },
  ];
}

export const STUDENT_PROFILES = [
  { name: 'Simulated Student · Aarav', avatarColor: '#d9a17f', shirtColor: '#4c735b' },
  { name: 'Simulated Student · Diya', avatarColor: '#e5caa4', shirtColor: '#7e9963' },
  { name: 'Simulated Student · Kabir', avatarColor: '#c99374', shirtColor: '#54788c' },
  { name: 'Simulated Student · Meera', avatarColor: '#ebd4b0', shirtColor: '#a66b52' },
];

export function calculateOptimalPickupOrder(
  stations: CollectionStation[],
  startPos: Point2D = COLLECTOR_DEPOT_POS
): { orderedIds: string[]; totalDistancePx: number; legs: Array<{ from: string; to: string; dist: number }> } {
  const orderedIds = stations.map((s) => s.id);
  const legs = stations.map((s) => ({
    from: 'Main Gate Depot',
    to: s.id,
    dist: Math.round(Math.hypot(s.position.x - startPos.x, s.position.y - startPos.y)),
  }));
  const totalDistancePx = legs.reduce((sum, l) => sum + l.dist, 0);
  return { orderedIds, totalDistancePx, legs };
}

export function getStationFillStats(station: CollectionStation, thresholdPct: number) {
  const comps = Object.values(station.compartments);
  const totalFill = comps.reduce((sum, c) => sum + c.fillCount, 0);
  const totalCapacity = comps.reduce((sum, c) => sum + c.capacity, 0);
  const overallPct = totalCapacity > 0 ? Math.round((totalFill / totalCapacity) * 100) : 0;
  const alertedCompartments = comps
    .filter((c) => Math.round((c.fillCount / c.capacity) * 100) >= thresholdPct)
    .map((c) => c.id);
  const maxCompPct = Math.max(...comps.map((c) => Math.round((c.fillCount / c.capacity) * 100)));
  return {
    totalFill,
    totalCapacity,
    overallPct,
    maxCompPct,
    alertedCompartments,
    needsPickup: alertedCompartments.length > 0 || overallPct >= thresholdPct,
  };
}
