import {
  CAMPUS_WAYPOINTS,
  COLLECTOR_DEPOT_POS,
  SAMPLE_MEDICINE_SCENARIOS,
  SINGLE_BOX_ID,
  STUDENT_PROFILES,
  calcUltrasonicCm,
  createInitialDestinations,
  createInitialStations,
  createInitialWeeklyActivity,
  findCampusPath,
  getStationFillStats,
} from './data';
import type {
  CollectionStation,
  CompartmentId,
  SampleMedicineScenario,
  SimulationEvent,
  SimulationState,
  StudentAgent,
  TransitShipment,
} from './types';

const STORAGE_KEY = 'medcycle_campus_sim_v2';

let idCounter = 100;
function nextSimId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${idCounter}`;
}

export function createTrackingId(): string {
  idCounter += 1;
  return `SIM-TRK-${1000 + idCounter}`;
}

export function simTimeLabel(): string {
  return new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function makeEvent(
  kind: SimulationEvent['kind'],
  actor: string,
  title: string,
  detail: string,
  extra?: Partial<SimulationEvent>
): SimulationEvent {
  return {
    id: nextSimId('evt'),
    timestamp: simTimeLabel(),
    kind,
    actor,
    title,
    detail,
    ...extra,
  };
}

function refreshStationStatus(station: CollectionStation, thresholdPct: number): CollectionStation {
  const comps = { ...station.compartments };
  (['A', 'B', 'C'] as CompartmentId[]).forEach((cid) => {
    const c = comps[cid];
    const pct = Math.round((c.fillCount / c.capacity) * 100);
    const status = pct >= 100 ? 'full' : pct >= thresholdPct ? 'threshold-alert' : 'normal';
    comps[cid] = {
      ...c,
      status,
      ultrasonicCm: calcUltrasonicCm(c.fillCount, c.capacity),
      esp32Status: c.lidOpen
        ? 'Lid Open · Sensing'
        : pct >= thresholdPct
          ? 'Threshold Alert'
          : 'Online · WiFi OK',
    };
  });
  const stats = getStationFillStats({ ...station, compartments: comps }, thresholdPct);
  const status: CollectionStation['status'] =
    station.status === 'Collection In Progress'
      ? 'Collection In Progress'
      : stats.needsPickup
        ? 'Collection Alert'
        : 'Operational';

  return { ...station, compartments: comps, status };
}

export function createInitialSimulationState(thresholdPct = 75): SimulationState {
  const rawStations = createInitialStations();
  const stations: Record<string, CollectionStation> = {};
  for (const [id, st] of Object.entries(rawStations)) {
    stations[id] = refreshStationStatus(st, thresholdPct);
  }

  const initialDeposited = Object.values(stations).reduce(
    (sum, s) =>
      sum + s.compartments.A.depositedCount + s.compartments.B.depositedCount + s.compartments.C.depositedCount,
    0
  );

  return {
    running: false,
    speed: 1,
    thresholdPct,
    tickCount: 0,
    stations,
    students: [],
    collector: {
      accountName: 'demo-collector@campus-sim.local',
      accountLabel: 'SIMULATED COLLECTOR',
      status: 'idle',
      position: { ...COLLECTOR_DEPOT_POS },
      path: [],
      pathIndex: 0,
      currentStationId: null,
      activeAssignmentId: null,
      routeQueue: [],
      visitedStations: [],
      onboardQuantities: { A: 0, B: 0, C: 0 },
      qrScanProgress: 0,
      statusMessage: 'Standing by at Main Entrance Dispatch Gate (Simulated).',
    },
    assignments: [],
    destinations: createInitialDestinations(),
    shipments: [],
    history: [
      makeEvent(
        'system',
        'Simulation Engine',
        'Single physical campus box ready (MEDBOX-01)',
        '3 compartments: Expired (Recycling), Unused & New Intact (NGO), and Loose Medicines (Recycling).'
      ),
    ],
    weeklyActivity: createInitialWeeklyActivity(),
    completedTrips: 0,
    totalDeposited: initialDeposited,
    totalCollected: 0,
    guidedStep: null,
    selectedStationId: SINGLE_BOX_ID,
    activeDropChute: null,
    inspectedBox3D: 'A',
  };
}

export function loadSimulationState(): SimulationState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialSimulationState();
    const parsed = JSON.parse(raw) as SimulationState;
    if (!parsed || !parsed.stations?.[SINGLE_BOX_ID] || !parsed.destinations?.['dest-ngo-takeback']) {
      return createInitialSimulationState();
    }
    // Resume above existing IDs so React keys and tracking IDs stay unique after reload.
    for (const entry of [...parsed.history, ...parsed.assignments, ...parsed.students, ...parsed.shipments]) {
      idCounter = Math.max(idCounter, Number(entry.id.split('-').at(-1)) || 0);
    }
    return parsed;
  } catch {
    return createInitialSimulationState();
  }
}

export function saveSimulationState(state: SimulationState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues
  }
}

export function applyDepositToState(
  state: SimulationState,
  params: {
    stationId?: string;
    compartmentId: CompartmentId;
    medicineName: string;
    actor: string;
    quantity?: number;
    trackingId?: string;
  }
): { state: SimulationState; trackingId: string; alertTriggered: boolean } {
  const stationId = params.stationId ?? SINGLE_BOX_ID;
  const station = state.stations[stationId];
  if (!station) {
    return { state, trackingId: '', alertTriggered: false };
  }
  const prevStats = getStationFillStats(station, state.thresholdPct);
  const comp = station.compartments[params.compartmentId];
  const qty = Math.min(params.quantity ?? 1, comp.capacity - comp.fillCount);
  if (qty <= 0) return { state, trackingId: '', alertTriggered: false };
  const trackingId = params.trackingId ?? createTrackingId();
  const newFill = comp.fillCount + qty;

  const updatedStation = refreshStationStatus(
    {
      ...station,
      compartments: {
        ...station.compartments,
        [params.compartmentId]: {
          ...comp,
          fillCount: newFill,
          depositedCount: comp.depositedCount + qty,
          lidOpen: true,
        },
      },
    },
    state.thresholdPct
  );

  const nextStats = getStationFillStats(updatedStation, state.thresholdPct);
  const newlyAlerted =
    nextStats.needsPickup &&
    (!prevStats.needsPickup ||
      nextStats.alertedCompartments.some((c) => !prevStats.alertedCompartments.includes(c)));

  const assignments = state.assignments.map((assignment) => ({ ...assignment }));
  let alertTriggered = false;
  const history = [
    makeEvent(
      'deposit',
      params.actor,
      `Dropped ${params.medicineName} into ${comp.shortLabel} chute`,
      `Tracking ID: ${trackingId} · Bin now ${newFill}/${comp.capacity} (${Math.round((newFill / comp.capacity) * 100)}%). Destination: ${comp.destinationLabel}.`,
      { stationId: station.id, compartment: params.compartmentId, trackingId }
    ),
    ...state.history,
  ];

  const existingOpenAssignment = assignments.find(
    (a) => a.stationId === station.id && a.status !== 'collected'
  );

  if (nextStats.needsPickup && !existingOpenAssignment) {
    alertTriggered = true;
    assignments.unshift({
      id: nextSimId('assign'),
      stationId: station.id,
      stationName: station.name,
      locationName: station.locationName,
      triggeredCategories: nextStats.alertedCompartments.length
        ? nextStats.alertedCompartments
        : [params.compartmentId],
      fillPercent: nextStats.maxCompPct,
      status: 'pending',
      createdAt: simTimeLabel(),
    });
    history.unshift(
      makeEvent(
        'alert',
        'Box Sensor (Simulated)',
        `Pickup ready at ${station.id} (${nextStats.maxCompPct}%)`,
        `Compartment ${nextStats.alertedCompartments.join(', ')} reached threshold (${state.thresholdPct}%). Ready for collector dispatch.`,
        { stationId: station.id }
      )
    );
  } else if (existingOpenAssignment && newlyAlerted) {
    alertTriggered = true;
    existingOpenAssignment.triggeredCategories = Array.from(
      new Set([...existingOpenAssignment.triggeredCategories, ...nextStats.alertedCompartments])
    );
    existingOpenAssignment.fillPercent = nextStats.maxCompPct;
  } else if (existingOpenAssignment) {
    existingOpenAssignment.fillPercent = nextStats.maxCompPct;
  }

  const weeklyActivity = state.weeklyActivity.map((d, idx) =>
    idx === state.weeklyActivity.length - 1
      ? {
          ...d,
          expired: d.expired + (params.compartmentId === 'A' ? qty : 0),
          unusedNew: d.unusedNew + (params.compartmentId === 'B' ? qty : 0),
          loose: d.loose + (params.compartmentId === 'C' ? qty : 0),
        }
      : d
  );

  return {
    trackingId,
    alertTriggered,
    state: {
      ...state,
      stations: { ...state.stations, [station.id]: updatedStation },
      assignments,
      history: history.slice(0, 60),
      weeklyActivity,
      totalDeposited: state.totalDeposited + qty,
      activeDropChute: params.compartmentId,
      inspectedBox3D: params.compartmentId,
    },
  };
}

export function spawnSimulatedStudent(
  state: SimulationState,
  options?: {
    scenario?: SampleMedicineScenario;
    stationId?: string;
    startFromBuilding?: 'gate' | 'hostelWalk' | 'canteenPlaza' | 'northAcademic';
  }
): SimulationState {
  const profile = STUDENT_PROFILES[state.tickCount % STUDENT_PROFILES.length];
  const scenario =
    options?.scenario ??
    SAMPLE_MEDICINE_SCENARIOS[
      (state.students.length + state.tickCount) % SAMPLE_MEDICINE_SCENARIOS.length
    ];
  const targetStationId = options?.stationId ?? SINGLE_BOX_ID;
  const targetStation = state.stations[targetStationId];
  const startKey = options?.startFromBuilding ?? 'hostelWalk';
  const startPos = { ...CAMPUS_WAYPOINTS[startKey] };
  const path = findCampusPath(startPos, targetStation.roadWaypointId);

  const student: StudentAgent = {
    id: nextSimId('stu'),
    name: profile.name,
    avatarColor: profile.avatarColor,
    shirtColor: profile.shirtColor,
    position: startPos,
    path,
    pathIndex: 0,
    targetStationId,
    scenario,
    status: 'walking',
    statusText: `Using MedCycle App → ${scenario.recommendedCompartment === 'A' ? 'Expired' : scenario.recommendedCompartment === 'B' ? 'Unused & New' : 'Loose'} chute`,
    createdAt: Date.now(),
  };

  return {
    ...state,
    students: [...state.students.filter((s) => s.status !== 'done').slice(-4), student],
    history: [
      makeEvent(
        'system',
        student.name,
        `Checked MedCycle App & walking to ${targetStationId}`,
        `Item: ${scenario.medicineName} → Chute ${scenario.recommendedCompartment} (${scenario.destinationName}).`,
        { stationId: targetStationId, compartment: scenario.recommendedCompartment }
      ),
      ...state.history,
    ].slice(0, 60),
  };
}

export function triggerThresholdAlert(state: SimulationState, stationId = SINGLE_BOX_ID): SimulationState {
  const station = state.stations[stationId];
  if (!station) return state;

  const compA = station.compartments.A;
  const targetFill = Math.max(compA.fillCount + 1, Math.ceil((compA.capacity * state.thresholdPct) / 100));
  const delta = Math.max(1, targetFill - compA.fillCount);

  return applyDepositToState(state, {
    stationId,
    compartmentId: 'A',
    medicineName: 'Expired Paracetamol Batch',
    actor: 'Quick Fill (Expired)',
    quantity: delta,
  }).state;
}

export function startCollectorRoute(state: SimulationState, preferredStationId = SINGLE_BOX_ID): SimulationState {
  const station = state.stations[preferredStationId];
  if (!station) return state;
  const path = findCampusPath(state.collector.position, station.roadWaypointId);

  const assignments = state.assignments.map((a) =>
    a.stationId === station.id && a.status === 'pending'
      ? { ...a, status: 'accepted' as const, acceptedAt: simTimeLabel() }
      : a
  );

  return {
    ...state,
    assignments,
    stations: {
      ...state.stations,
      [station.id]: { ...station, status: 'Collection In Progress' },
    },
    collector: {
      ...state.collector,
      status: 'en-route',
      path,
      pathIndex: 0,
      currentStationId: station.id,
      routeQueue: [],
      visitedStations: [],
      qrScanProgress: 0,
      statusMessage: `Collector van driving to ${station.id} to pick up Expired, Unused/New & Loose bins…`,
    },
    history: [
      makeEvent(
        'collector',
        state.collector.accountLabel,
        `Collector van dispatched to ${station.id}`,
        'Driving from Main Gate to scan physical box QR and load separated bins.',
        { stationId: station.id }
      ),
      ...state.history,
    ].slice(0, 60),
  };
}

export function collectAtStation(state: SimulationState, stationId = SINGLE_BOX_ID): SimulationState {
  const station = state.stations[stationId];
  if (!station) return state;

  const collectedQuantities: Record<CompartmentId, number> = {
    A: station.compartments.A.fillCount,
    B: station.compartments.B.fillCount,
    C: station.compartments.C.fillCount,
  };
  const totalHere = collectedQuantities.A + collectedQuantities.B + collectedQuantities.C;

  const emptiedStation = refreshStationStatus(
    {
      ...station,
      lastCollectionTime: `Simulated · ${simTimeLabel()}`,
      status: 'Serviced',
      compartments: {
        A: { ...station.compartments.A, fillCount: 0 },
        B: { ...station.compartments.B, fillCount: 0 },
        C: { ...station.compartments.C, fillCount: 0 },
      },
    },
    state.thresholdPct
  );

  const assignments = state.assignments.map((a) =>
    a.stationId === stationId && a.status !== 'collected'
      ? {
          ...a,
          status: 'collected' as const,
          collectedAt: simTimeLabel(),
          collectedQuantities,
          qrVerified: true,
        }
      : a
  );

  const onboardQuantities = {
    A: state.collector.onboardQuantities.A + collectedQuantities.A,
    B: state.collector.onboardQuantities.B + collectedQuantities.B,
    C: state.collector.onboardQuantities.C + collectedQuantities.C,
  };

  return {
    ...state,
    stations: { ...state.stations, [stationId]: emptiedStation },
    assignments,
    collector: {
      ...state.collector,
      status: 'returning',
      path: findCampusPath(station.position, 'gate'),
      pathIndex: 0,
      currentStationId: null,
      routeQueue: [],
      visitedStations: [stationId],
      onboardQuantities,
      qrScanProgress: 0,
      statusMessage: `Loaded ${totalHere} items (Expired: ${collectedQuantities.A}, Unused/New: ${collectedQuantities.B}, Loose: ${collectedQuantities.C}). Heading out Main Gate to NGO & Recycling Centers!`,
    },
    totalCollected: state.totalCollected + totalHere,
    activeDropChute: null,
    history: [
      makeEvent(
        'collector',
        state.collector.accountLabel,
        `Collected 3 bins from ${stationId} (${totalHere} items)`,
        `Expired: ${collectedQuantities.A} → Recycling · Unused/New: ${collectedQuantities.B} → NGO · Loose: ${collectedQuantities.C} → Recycling.`,
        { stationId }
      ),
      ...state.history,
    ].slice(0, 60),
  };
}

export function dispatchDestinationShipments(state: SimulationState): SimulationState {
  const onboard = state.collector.onboardQuantities;
  if (onboard.A + onboard.B + onboard.C === 0) {
    return { ...state, collector: { ...state.collector, status: 'idle', statusMessage: 'No items loaded to dispatch.' } };
  }
  const shipments: TransitShipment[] = [...state.shipments];
  const destinations = { ...state.destinations };
  const history = [...state.history];

  const routeMap: Array<{ comp: CompartmentId; destId: string; qty: number }> = [
    { comp: 'A', destId: 'dest-recycling-expired', qty: onboard.A },
    { comp: 'B', destId: 'dest-ngo-takeback', qty: onboard.B },
    { comp: 'C', destId: 'dest-recycling-loose', qty: onboard.C },
  ];

  routeMap.forEach(({ comp, destId, qty }) => {
    if (qty <= 0) return;
    const dest = destinations[destId];
    destinations[destId] = { ...dest, collectionStatus: 'In Transit' };
    shipments.unshift({
      id: nextSimId('ship'),
      destinationId: destId,
      destinationName: dest.name,
      compartment: comp,
      quantity: qty,
      progress: 0.08,
      status: 'in-transit',
      reason:
        comp === 'B'
          ? `Taking ${qty} Unused & New intact pack(s) to the proposed partner for intake.`
          : comp === 'A'
            ? `Taking ${qty} Expired medicine(s) to Recycling & Treatment Center.`
            : `Taking ${qty} Loose medicine(s) to Recycling Center.`,
      startedAt: simTimeLabel(),
    });
    history.unshift(
      makeEvent(
        'transit',
        'Destination Dispatch (Sim)',
        `Dispatched ${qty} ${comp === 'B' ? 'Unused/New' : comp === 'A' ? 'Expired' : 'Loose'} item(s) → ${dest.name}`,
        dest.proposedRouteSummary,
        { compartment: comp }
      )
    );
  });

  return {
    ...state,
    destinations,
    shipments,
    collector: {
      ...state.collector,
      status: 'idle',
      position: { ...COLLECTOR_DEPOT_POS },
      path: [],
      onboardQuantities: { A: 0, B: 0, C: 0 },
      statusMessage: 'Dispatched bins off-campus to NGO & Recycling Centers. Ready at Main Gate.',
    },
    completedTrips: state.completedTrips + 1,
    history: history.slice(0, 60),
  };
}

export function completeFullJourneyNow(state: SimulationState): SimulationState {
  const station = state.stations[SINGLE_BOX_ID];
  if (!station) return state;
  const stocked = SAMPLE_MEDICINE_SCENARIOS.reduce((current, scenario) => {
    const compartmentId = scenario.recommendedCompartment;
    if (current.stations[SINGLE_BOX_ID].compartments[compartmentId].fillCount > 0) return current;
    return applyDepositToState(current, {
      compartmentId, medicineName: scenario.medicineName, actor: 'Presentation sample',
    }).state;
  }, state);
  return dispatchDestinationShipments(collectAtStation(stocked, SINGLE_BOX_ID));
}

function stepPointTowards(current: { x: number; y: number }, target: { x: number; y: number }, stepPx: number) {
  const dx = target.x - current.x;
  const dy = target.y - current.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= stepPx) {
    return { point: { ...target }, arrived: true };
  }
  return {
    point: { x: current.x + (dx / dist) * stepPx, y: current.y + (dy / dist) * stepPx },
    arrived: false,
  };
}

export function toggleBoxLid(
  state: SimulationState,
  compId: CompartmentId,
  open?: boolean
): SimulationState {
  const station = state.stations[SINGLE_BOX_ID];
  if (!station) return state;
  const target = station.compartments[compId];
  const nextLid = open ?? !target.lidOpen;
  const updated = refreshStationStatus(
    {
      ...station,
      compartments: {
        ...station.compartments,
        [compId]: { ...target, lidOpen: nextLid },
      },
    },
    state.thresholdPct
  );
  return {
    ...state,
    stations: { ...state.stations, [SINGLE_BOX_ID]: updated },
    history: [
      makeEvent(
        'system',
        'ESP32 Hall Sensor',
        `${target.shortLabel} Box Lid ${nextLid ? 'OPENED' : 'CLOSED'}`,
        nextLid
          ? `ESP32 GPIO14 reed switch triggered: student accessing ${target.shortLabel} box.`
          : `Lid closed & locked; HC-SR04 ultrasonic reading ${target.ultrasonicCm} cm.`,
        { stationId: SINGLE_BOX_ID, compartment: compId }
      ),
      ...state.history,
    ].slice(0, 60),
  };
}

export function openDemoChute(state: SimulationState, compId: CompartmentId, scannedQr: string): SimulationState {
  const target = state.stations[SINGLE_BOX_ID]?.compartments[compId];
  if (!target || target.qrCode !== scannedQr || target.fillCount >= target.capacity) return state;
  const scanned = makeEvent(
    'system',
    'Student QR scan',
    `QR matched · ${target.code}`,
    'Demo station and chute confirmed. ESP32 unlocks this lid.',
    { stationId: SINGLE_BOX_ID, compartment: compId }
  );
  return toggleBoxLid({ ...state, history: [scanned, ...state.history] }, compId, true);
}

export function advanceSimulationTick(state: SimulationState, openChute?: CompartmentId): SimulationState {
  let next: SimulationState = { ...state, tickCount: state.tickCount + 1, activeDropChute: null };
  // Auto-close animated student lids after deposit tick if no student is currently depositing into that box
  const activeDepComps = new Set(
    next.students
      .filter((s) => s.status === 'scanning' || s.status === 'depositing')
      .map((s) => s.scenario.recommendedCompartment)
  );
  const st = next.stations[SINGLE_BOX_ID];
  if (st && next.tickCount % 5 === 0) {
    let changed = false;
    const comps = { ...st.compartments };
    (['A', 'B', 'C'] as CompartmentId[]).forEach((cid) => {
      if (comps[cid].lidOpen && cid !== openChute && !activeDepComps.has(cid)) {
        comps[cid] = { ...comps[cid], lidOpen: false };
        changed = true;
      }
    });
    if (changed) {
      next = {
        ...next,
        stations: {
          ...next.stations,
          [SINGLE_BOX_ID]: refreshStationStatus({ ...st, compartments: comps }, next.thresholdPct),
        },
      };
    }
  }
  const speedMult = next.speed;

  // Auto-spawn student quickly every 10 ticks when running
  if (next.running && st && !getStationFillStats(st, next.thresholdPct).needsPickup &&
      next.tickCount % 10 === 0 && next.students.filter((s) => s.status !== 'done').length < 2) {
    next = spawnSimulatedStudent(next);
  }

  // Advance walking students fast so deposits complete smoothly in ~2 seconds
  const updatedStudents: StudentAgent[] = [];
  for (const stu of next.students) {
    if (stu.status === 'done') continue;
    if (stu.status === 'walking') {
      const targetPt = stu.path[stu.pathIndex] ?? next.stations[stu.targetStationId]?.position ?? stu.position;
      const moved = stepPointTowards(stu.position, targetPt, 9 * speedMult);
      if (moved.arrived) {
        if (stu.pathIndex + 1 < stu.path.length) {
          updatedStudents.push({ ...stu, position: moved.point, pathIndex: stu.pathIndex + 1 });
        } else {
          const compId = stu.scenario.recommendedCompartment;
          const stNow = next.stations[SINGLE_BOX_ID];
          if (stNow && next.guidedStep !== 1) {
            next = {
              ...next,
              inspectedBox3D: compId,
              stations: {
                ...next.stations,
                [SINGLE_BOX_ID]: refreshStationStatus(
                  {
                    ...stNow,
                    compartments: {
                      ...stNow.compartments,
                      [compId]: { ...stNow.compartments[compId], lidOpen: true },
                    },
                  },
                  next.thresholdPct
                ),
              },
            };
          }
          updatedStudents.push({
            ...stu,
            position: moved.point,
            status: 'scanning',
            statusText: next.guidedStep === 1 ? 'At MedBox · ready to scan' : 'Scanning the chute QR…',
          });
        }
      } else {
        updatedStudents.push({ ...stu, position: moved.point });
      }
    } else if (stu.status === 'scanning') {
      if (next.guidedStep === 1) {
        updatedStudents.push(stu);
        continue;
      }
      updatedStudents.push({
        ...stu,
        status: 'depositing',
        statusText: `Dropping into ${stu.scenario.recommendedCompartment === 'A' ? 'Expired' : stu.scenario.recommendedCompartment === 'B' ? 'Unused & New' : 'Loose'} chute`,
      });
    } else if (stu.status === 'depositing') {
      const res = applyDepositToState(next, {
        stationId: stu.targetStationId,
        compartmentId: stu.scenario.recommendedCompartment,
        medicineName: stu.scenario.medicineName,
        actor: stu.name,
        quantity: 1,
      });
      next = res.state;
      updatedStudents.push({
        ...stu,
        status: 'done',
        trackingId: res.trackingId || undefined,
        statusText: res.trackingId ? `Dropped (${res.trackingId})` : 'Chute full. Deposit declined.',
      });
    }
  }
  next = { ...next, students: updatedStudents };

  // Advance collector van
  const col = next.collector;
  if (col.status === 'en-route') {
    const targetPt = col.path[col.pathIndex];
    if (targetPt) {
      const moved = stepPointTowards(col.position, targetPt, 13 * speedMult);
      if (moved.arrived) {
        if (col.pathIndex + 1 < col.path.length) {
          next = { ...next, collector: { ...col, position: moved.point, pathIndex: col.pathIndex + 1 } };
        } else {
          next = {
            ...next,
            collector: {
              ...col,
              position: moved.point,
              status: 'scanning-qr',
              qrScanProgress: 0,
              statusMessage: `Scanning ${col.currentStationId} QR & unlocking 3 bins…`,
            },
          };
        }
      } else {
        next = { ...next, collector: { ...col, position: moved.point } };
      }
    }
  } else if (col.status === 'scanning-qr') {
    const qrScanProgress = Math.min(100, col.qrScanProgress + 20);
    next = {
      ...next,
      collector: {
        ...col,
        qrScanProgress,
        status: qrScanProgress === 100 ? 'collecting' : 'scanning-qr',
        statusMessage: qrScanProgress === 100 ? 'QR verified. Loading all three bins…' : col.statusMessage,
      },
    };
  } else if (col.status === 'collecting' && col.currentStationId) {
    // Hold for a moment so the open lids can be seen
    if (next.tickCount % 10 === 0) next = collectAtStation(next, col.currentStationId);
  } else if (col.status === 'returning') {
    const targetPt = col.path[col.pathIndex];
    if (targetPt) {
      const moved = stepPointTowards(col.position, targetPt, 14 * speedMult);
      if (moved.arrived && col.pathIndex + 1 < col.path.length) {
        next = { ...next, collector: { ...col, position: moved.point, pathIndex: col.pathIndex + 1 } };
      } else if (moved.arrived) {
        next = dispatchDestinationShipments(next);
      } else {
        next = { ...next, collector: { ...col, position: moved.point } };
      }
    }
  }

  // Advance off-campus shipments
  if (next.shipments.some((s) => s.status === 'in-transit')) {
    const destinations = { ...next.destinations };
    const history = [...next.history];
    const shipments = next.shipments.map((s) => {
      if (s.status !== 'in-transit') return s;
      const nextProg = Math.min(1, s.progress + 0.03 * speedMult);
      if (nextProg < 1) {
        return { ...s, progress: nextProg };
      }
      const dest = destinations[s.destinationId];
      if (s.quantity === 0) return { ...s, progress: 1, status: 'delivered' as const, completedAt: simTimeLabel() };
      destinations[s.destinationId] = {
        ...dest,
        collectionStatus: 'Delivered (Simulated)',
        itemsDelivered: dest.itemsDelivered + s.quantity,
      };
      history.unshift(
        makeEvent(
          'transit',
          dest.name,
          `Delivered ${s.quantity} ${s.compartment === 'B' ? 'Unused & New' : s.compartment === 'A' ? 'Expired' : 'Loose'} item(s)`,
          s.compartment === 'B'
            ? 'Received at the proposed partner for intake assessment (Simulated).'
            : 'Received at Recycling Center for safe pharmaceutical recycling & recovery (Simulated).',
          { compartment: s.compartment }
        )
      );
      return {
        ...s,
        progress: 1,
        status: 'delivered' as const,
        completedAt: simTimeLabel(),
        reason:
          s.compartment === 'B'
            ? `Delivered ${s.quantity} intact pack(s) to NGO for reuse (Simulated).`
            : `Delivered ${s.quantity} item(s) to Recycling Center (Simulated).`,
      };
    });
    next = { ...next, destinations, shipments, history: history.slice(0, 60) };
  }

  return next;
}
