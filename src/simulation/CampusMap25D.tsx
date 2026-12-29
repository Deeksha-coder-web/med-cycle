import { useRef, useState } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Compass,
  Layers,
  AlertTriangle,
  QrCode,
  Sparkles,
  Focus,
  Smartphone,
  ArrowRight,
} from 'lucide-react';
import {
  CAMPUS_BUILDINGS,
  CAMPUS_GRAPH_EDGES,
  CAMPUS_TREES,
  CAMPUS_WAYPOINTS,
  SINGLE_BOX_ID,
  getStationFillStats,
} from './data';
import type { CampusBuilding, CollectionStation, CompartmentId, SimulationState } from './types';

interface CampusMap25DProps {
  state: SimulationState;
  onSelectStation: (stationId: string) => void;
  onInspectBox3D?: (boxId: CompartmentId) => void;
  onBuildingClick?: (building: CampusBuilding) => void;
  recentDepositStationId?: string | null;
}

export function CampusMap25D({
  state,
  onSelectStation,
  onInspectBox3D,
  onBuildingClick,
  recentDepositStationId,
}: CampusMap25DProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [tiltMode, setTiltMode] = useState<'iso' | 'plan'>('iso');
  const [yawDeg, setYawDeg] = useState(0);
  const [hoveredBuilding, setHoveredBuilding] = useState<CampusBuilding | null>(null);
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const stations = Object.values(state.stations);
  const singleBox = state.stations[SINGLE_BOX_ID] ?? stations[0];
  const isBoxZoomed = zoom >= 1.65;

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest('button, [data-interactive="true"]')) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPan({
      x: Math.max(-280, Math.min(280, dragRef.current.origX + dx)),
      y: Math.max(-220, Math.min(220, dragRef.current.origY + dy)),
    });
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (dragRef.current.active) {
      dragRef.current.active = false;
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }

  function zoomIntoPhysicalBox() {
    if (isBoxZoomed) {
      resetCamera();
    } else {
      setTiltMode('plan');
      setYawDeg(0);
      setZoom(2.25);
      setPan({ x: -10, y: 12 });
    }
  }

  function resetCamera() {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setTiltMode('iso');
    setYawDeg(0);
  }

  const stageTransform =
    tiltMode === 'iso'
      ? `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) perspective(1250px) rotateX(16deg) rotateZ(${yawDeg}deg)`
      : `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotateZ(${yawDeg}deg)`;

  return (
    <div className="campus-stage-shell">
      {/* Top Camera & Box Zoom HUD */}
      <div className="campus-hud-top">
        <div className="campus-hud-pill">
          <Sparkles size={14} />
          <span>Campus map</span>
        </div>
        <div className="campus-camera-controls" role="toolbar" aria-label="Campus map camera controls">
          <button
            type="button"
            className={isBoxZoomed ? 'active' : ''}
            title="Zoom close-up into the physical collection box"
            aria-label="Zoom into physical box"
            onClick={zoomIntoPhysicalBox}
          >
            <Focus size={15} />
            <span>{isBoxZoomed ? 'Full Campus' : 'Zoom to Box'}</span>
          </button>
          <button
            type="button"
            title="Zoom in"
            aria-label="Zoom in campus map"
            onClick={() => setZoom((z) => Math.min(2.6, Number((z + 0.25).toFixed(2))))}
          >
            <ZoomIn size={15} />
          </button>
          <button
            type="button"
            title="Zoom out"
            aria-label="Zoom out campus map"
            onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
          >
            <ZoomOut size={15} />
          </button>
          <button
            type="button"
            title="Rotate campus left"
            aria-label="Rotate campus left"
            onClick={() => setYawDeg((y) => Math.max(-18, y - 6))}
          >
            <Compass size={15} style={{ transform: 'rotate(-25deg)' }} />
          </button>
          <button
            type="button"
            title="Rotate campus right"
            aria-label="Rotate campus right"
            onClick={() => setYawDeg((y) => Math.min(18, y + 6))}
          >
            <Compass size={15} style={{ transform: 'rotate(25deg)' }} />
          </button>
          <button
            type="button"
            className={tiltMode === 'iso' ? 'active' : ''}
            title="Toggle 2.5D / Plan perspective"
            aria-label="Toggle 2.5D or plan view"
            onClick={() => setTiltMode((m) => (m === 'iso' ? 'plan' : 'iso'))}
          >
            <Layers size={15} />
            <span>{tiltMode === 'iso' ? '2.5D' : 'Plan'}</span>
          </button>
          <button type="button" title="Reset view" aria-label="Reset campus camera" onClick={resetCamera}>
            <RotateCcw size={15} />
          </button>
        </div>
      </div>

      {/* Hover building tooltip */}
      {hoveredBuilding && (
        <div className="campus-hover-card" role="status">
          <strong>{hoveredBuilding.name}</strong>
          <p>{hoveredBuilding.description}</p>
        </div>
      )}

      {/* Interactive Pan/Zoom/Tilt Canvas */}
      <div
        className="campus-viewport"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            setZoom((z) =>
              Math.max(0.75, Math.min(2.6, Number((z + (e.deltaY < 0 ? 0.15 : -0.15)).toFixed(2))))
            );
          }
        }}
      >
        <div className="campus-transform-layer" style={{ transform: stageTransform }}>
          <svg
            viewBox="0 0 960 590"
            className="campus-svg"
            role="img"
            aria-label="Interactive 2.5D illustrated campus map with one physical three-category medicine collection box"
          >
            <defs>
              <linearGradient id="campusGrass" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#edf3df" />
                <stop offset="55%" stopColor="#e3ebd2" />
                <stop offset="100%" stopColor="#d8e4c4" />
              </linearGradient>
              <linearGradient id="kioskBodyGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fcfcf5" />
                <stop offset="100%" stopColor="#e9eee0" />
              </linearGradient>
              <filter id="softShadow" x="-15%" y="-15%" width="140%" height="140%">
                <feDropShadow dx="4" dy="8" stdDeviation="5" floodColor="#234432" floodOpacity="0.14" />
              </filter>
              <filter id="kioskGlow" x="-40%" y="-40%" width="180%" height="180%">
                <feDropShadow dx="0" dy="5" stdDeviation="6" floodColor="#c46246" floodOpacity="0.35" />
              </filter>
            </defs>

            {/* Ground Base + Elevated Slab */}
            <rect x="26" y="34" width="908" height="528" rx="34" fill="#c7d5b2" />
            <rect x="20" y="22" width="914" height="528" rx="32" fill="url(#campusGrass)" stroke="#cfdbba" strokeWidth="2" />

            {/* Garden Zones */}
            <ellipse cx="180" cy="215" rx="88" ry="56" fill="#e0ead0" opacity="0.85" />
            <ellipse cx="785" cy="295" rx="86" ry="66" fill="#e0ead0" opacity="0.85" />

            {/* Central Quad Stone Plaza around Single Physical Box */}
            <ellipse cx="485" cy="315" rx="125" ry="78" fill="#f3efe0" stroke="#dfd8c2" strokeWidth="2.5" />
            <ellipse cx="485" cy="315" rx="82" ry="48" fill="#e9e4d1" />

            {/* Campus Road & Walkway Network */}
            <g className="campus-roads">
              {CAMPUS_GRAPH_EDGES.map(([a, b]) => {
                const p1 = CAMPUS_WAYPOINTS[a];
                const p2 = CAMPUS_WAYPOINTS[b];
                return (
                  <line
                    key={`road-base-${a}-${b}`}
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke="#e3decd"
                    strokeWidth="26"
                    strokeLinecap="round"
                  />
                );
              })}
              {CAMPUS_GRAPH_EDGES.map(([a, b]) => {
                const p1 = CAMPUS_WAYPOINTS[a];
                const p2 = CAMPUS_WAYPOINTS[b];
                return (
                  <line
                    key={`road-inner-${a}-${b}`}
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke="#f6f3e8"
                    strokeWidth="18"
                    strokeLinecap="round"
                  />
                );
              })}
              {CAMPUS_GRAPH_EDGES.map(([a, b]) => {
                const p1 = CAMPUS_WAYPOINTS[a];
                const p2 = CAMPUS_WAYPOINTS[b];
                return (
                  <line
                    key={`road-dash-${a}-${b}`}
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke="#c9c6b4"
                    strokeWidth="1.6"
                    strokeDasharray="6 7"
                    strokeLinecap="round"
                  />
                );
              })}
            </g>

            {/* Active Collector Route */}
            {state.collector.status !== 'idle' && state.collector.path.length > 0 && (
              <polyline
                points={[
                  `${state.collector.position.x},${state.collector.position.y}`,
                  ...state.collector.path.slice(state.collector.pathIndex).map((p) => `${p.x},${p.y}`),
                ].join(' ')}
                fill="none"
                stroke="#3d7357"
                strokeWidth="4"
                strokeDasharray="8 6"
                className="animated-route-line"
              />
            )}

            {/* Active Student Paths */}
            {state.students
              .filter((s) => s.status === 'walking')
              .map((stu) => (
                <polyline
                  key={`path-${stu.id}`}
                  points={[
                    `${stu.position.x},${stu.position.y}`,
                    ...stu.path.slice(stu.pathIndex).map((p) => `${p.x},${p.y}`),
                  ].join(' ')}
                  fill="none"
                  stroke="#b67e60"
                  strokeWidth="2.5"
                  strokeDasharray="4 5"
                  opacity="0.75"
                />
              ))}

            {/* Campus Trees */}
            {CAMPUS_TREES.map((t, idx) => (
              <g key={idx} transform={`translate(${t.x}, ${t.y}) scale(${t.scale})`}>
                <g className="campus-tree">
                <ellipse cx="4" cy="14" rx="16" ry="7" fill="#254c3c" opacity="0.12" />
                {t.variant === 'round' && (
                  <>
                    <rect x="-3" y="-2" width="6" height="16" rx="2" fill="#8b694f" />
                    <circle cx="-7" cy="-10" r="14" fill="#92b278" />
                    <circle cx="8" cy="-8" r="12" fill="#81a368" />
                    <circle cx="0" cy="-18" r="14" fill="#a8c688" />
                  </>
                )}
                {t.variant === 'pine' && (
                  <>
                    <rect x="-2.5" y="0" width="5" height="14" rx="2" fill="#7d5d45" />
                    <polygon points="0,-34 -16,-6 16,-6" fill="#6f9466" />
                    <polygon points="0,-44 -12,-18 12,-18" fill="#88ad78" />
                  </>
                )}
                {t.variant === 'bush' && (
                  <>
                    <circle cx="-7" cy="2" r="9" fill="#9ebc7f" />
                    <circle cx="7" cy="3" r="8" fill="#89aa6d" />
                    <circle cx="0" cy="-3" r="10" fill="#b3ce91" />
                  </>
                )}
                </g>
              </g>
            ))}

            {/* Campus Buildings */}
            {CAMPUS_BUILDINGS.map((b) => (
              <Building25D
                key={b.id}
                building={b}
                isHighlighted={hoveredBuilding?.id === b.id}
                onHover={setHoveredBuilding}
                onClick={() => {
                  onSelectStation(SINGLE_BOX_ID);
                  onBuildingClick?.(b);
                }}
              />
            ))}

            {/* Main Entrance Off-Campus Dispatch Arrow */}
            <g transform="translate(108, 495)">
              <rect x="-54" y="-15" width="108" height="30" rx="8" fill="#254c3c" opacity="0.92" />
              <text x="0" y="-1" textAnchor="middle" fill="#f8f9f0" fontSize="8" fontWeight="700">
                TO NGO &amp; RECYCLING
              </text>
              <text x="0" y="9" textAnchor="middle" fill="#cfe2bd" fontSize="7.5" fontWeight="600">
                ← OFF-CAMPUS EXIT
              </text>
            </g>

            {/* THE 3 COLOR-CODED PHYSICAL BOXES TOGETHER AT ONE HUB */}
            {singleBox && (
              <PhysicalCollectionBoxNode
                station={singleBox}
                thresholdPct={state.thresholdPct}
                justDeposited={recentDepositStationId === singleBox.id}
                activeDropChute={state.activeDropChute}
                zoomed={isBoxZoomed}
                selectedBoxId={state.inspectedBox3D ?? 'A'}
                isCollectorHere={
                  state.collector.currentStationId === singleBox.id &&
                  (state.collector.status === 'scanning-qr' || state.collector.status === 'collecting')
                }
                onSelectBox={(cid) => {
                  onSelectStation(singleBox.id);
                  onInspectBox3D?.(cid);
                }}
              />
            )}

            {/* Animated Student Avatars holding MedCycle App phone */}
            {state.students
              .filter((s) => s.status !== 'done')
              .map((stu) => (
                <g key={stu.id} transform={`translate(${stu.position.x}, ${stu.position.y})`} className="campus-student-actor">
                  <ellipse cx="0" cy="14" rx="11" ry="4.5" fill="#254c3c" opacity="0.18" />
                  <g className="student-bob">
                    <line x1="-3.5" y1="5" x2="-4.5" y2="13" stroke="#284c3c" strokeWidth="2.8" strokeLinecap="round" />
                    <line x1="3.5" y1="5" x2="4.5" y2="13" stroke="#284c3c" strokeWidth="2.8" strokeLinecap="round" />
                    <rect x="-7.5" y="-10" width="15" height="16" rx="6" fill={stu.shirtColor} stroke="#284c3c" strokeWidth="1.8" />
                    {/* Smartphone running MedCycle App */}
                    <rect x="-12" y="-7" width="5" height="8" rx="1.2" fill="#e6edbe" stroke="#284c3c" strokeWidth="1.2" />
                    {/* Medicine pack */}
                    <rect x="6" y="-5" width="7" height="7" rx="2" fill="#fffbed" stroke="#284c3c" strokeWidth="1.4" />
                    <circle cx="0" cy="-18" r="7.5" fill={stu.avatarColor} stroke="#284c3c" strokeWidth="1.8" />
                    <circle cx="-2.4" cy="-18.5" r="1.1" fill="#284c3c" />
                    <circle cx="2.4" cy="-18.5" r="1.1" fill="#284c3c" />
                  </g>
                  <g transform="translate(0, -35)">
                    <rect x="-64" y="-11" width="128" height="18" rx="9" fill="#fffef8" stroke="#d5dec5" strokeWidth="1.2" />
                    <text x="0" y="1.5" textAnchor="middle" fill="#2d4035" fontSize="8.2" fontWeight="700">
                      {stu.status === 'scanning'
                        ? 'MedCycle App QR Scan'
                        : stu.status === 'depositing'
                          ? `Dropping ${stu.scenario.recommendedCompartment === 'A' ? 'Expired' : stu.scenario.recommendedCompartment === 'B' ? 'Unused/New' : 'Loose'}`
                          : 'App Checked → Box'}
                    </text>
                  </g>
                </g>
              ))}

            {/* Animated Collector Van */}
            <g transform={`translate(${state.collector.position.x}, ${state.collector.position.y})`} className="campus-collector-actor">
              <ellipse cx="0" cy="14" rx="22" ry="7" fill="#254c3c" opacity="0.2" />
              <g filter="url(#softShadow)">
                <rect x="-20" y="-13" width="40" height="22" rx="6" fill="#2c553d" stroke="#1e3c2a" strokeWidth="1.8" />
                <rect x="-16" y="-21" width="24" height="11" rx="4" fill="#eef4e0" stroke="#2c553d" strokeWidth="1.5" />
                {/* 3 color-coded onboard bins: Expired (coral), Unused/New (green), Loose (amber) */}
                <rect x="-13" y="-18" width="5" height="6" rx="1" fill="#c46246" />
                <rect x="-6" y="-18" width="5" height="6" rx="1" fill="#3f7856" />
                <rect x="1" y="-18" width="5" height="6" rx="1" fill="#c78c36" />
                <circle cx="-11" cy="10" r="4.5" fill="#2d4035" />
                <circle cx="11" cy="10" r="4.5" fill="#2d4035" />
                <circle cx="-11" cy="10" r="1.8" fill="#dfe8cb" />
                <circle cx="11" cy="10" r="1.8" fill="#dfe8cb" />
              </g>
              <g transform="translate(0, -33)">
                <rect x="-62" y="-10" width="124" height="17" rx="8.5" fill="#254c3c" />
                <text x="0" y="1.5" textAnchor="middle" fill="#f7f9ee" fontSize="8.3" fontWeight="700">
                  {state.collector.status === 'idle'
                    ? 'Collector Van (Standby)'
                    : state.collector.status === 'scanning-qr'
                      ? 'Unlocking 3 Bins'
                      : state.collector.status === 'returning'
                        ? 'To NGO & Recycling'
                        : 'Collecting Bins'}
                </text>
              </g>
            </g>
          </svg>
        </div>
      </div>

      {/* Clear Campus → Destination Flow Strip */}
      <div className="campus-flow-strip">
        <div className="flow-step">
          <Smartphone size={15} />
          <span>1. Student checks MedCycle App</span>
        </div>
        <ArrowRight size={14} className="muted" />
        <div className="flow-step">
          <span>2. Drops in Single Box ({SINGLE_BOX_ID})</span>
        </div>
        <ArrowRight size={14} className="muted" />
        <div className="flow-destinations">
          <span className="flow-dest-pill exp">Expired → Recycling Center</span>
          <span className="flow-dest-pill new">Unused &amp; New (Intact) → NGO Take-Back</span>
          <span className="flow-dest-pill loose">Loose → Recycling Center</span>
        </div>
      </div>
    </div>
  );
}

function Building25D({
  building,
  isHighlighted,
  onHover,
  onClick,
}: {
  building: CampusBuilding;
  isHighlighted: boolean;
  onHover: (b: CampusBuilding | null) => void;
  onClick: () => void;
}) {
  const { x, y } = building.position;
  const { w, h, d } = building.size;
  const halfW = w / 2;
  const halfH = h / 2;

  return (
    <g
      transform={`translate(${x}, ${y})`}
      className="campus-building-group"
      data-interactive="true"
      onMouseEnter={() => onHover(building)}
      onMouseLeave={() => onHover(null)}
      onClick={onClick}
      style={{ cursor: 'pointer' }}
    >
      <rect x={-halfW + 8} y={-halfH + 10} width={w} height={h} rx="12" fill="#234432" opacity="0.14" />
      <rect
        x={-halfW}
        y={-halfH}
        width={w}
        height={h}
        rx="10"
        fill={building.wallColor}
        stroke={isHighlighted ? '#254c3c' : '#cfcbb8'}
        strokeWidth={isHighlighted ? 2.5 : 1.5}
      />
      <rect
        x={-halfW - 4}
        y={-halfH - d * 0.45}
        width={w + 8}
        height={h * 0.72}
        rx="10"
        fill={building.roofColor}
        stroke="#284c3c"
        strokeOpacity="0.22"
        strokeWidth="1.5"
      />
      <rect x={-halfW + 10} y={-halfH - d * 0.45 + 10} width={w - 20} height={h * 0.42} rx="6" fill="#ffffff" opacity="0.16" />
      {Array.from({ length: Math.max(2, Math.floor(w / 34)) }).map((_, idx) => (
        <rect
          key={idx}
          x={-halfW + 16 + idx * 32}
          y={halfH - 22}
          width="16"
          height="12"
          rx="3"
          fill={building.accentColor}
          opacity="0.32"
        />
      ))}
      <g transform={`translate(0, ${halfH + 17})`}>
        <rect
          x={-Math.max(54, building.shortName.length * 3.8)}
          y="-11"
          width={Math.max(108, building.shortName.length * 7.6)}
          height="20"
          rx="10"
          fill="#fffef9"
          stroke={isHighlighted ? '#254c3c' : '#d8decb'}
          strokeWidth={isHighlighted ? 1.8 : 1.1}
        />
        <text x="0" y="3" textAnchor="middle" fill="#284c3c" fontSize="10" fontWeight="700">
          {building.shortName}
        </text>
      </g>
    </g>
  );
}

function PhysicalCollectionBoxNode({
  station,
  thresholdPct,
  justDeposited,
  activeDropChute,
  zoomed,
  selectedBoxId,
  isCollectorHere,
  onSelectBox,
}: {
  station: CollectionStation;
  thresholdPct: number;
  justDeposited: boolean;
  activeDropChute: CompartmentId | null;
  zoomed: boolean;
  selectedBoxId: CompartmentId;
  isCollectorHere: boolean;
  onSelectBox: (cid: CompartmentId) => void;
}) {
  const { x, y } = station.position;
  const stats = getStationFillStats(station, thresholdPct);
  const compA = station.compartments.A; // Expired
  const compB = station.compartments.B; // Unused & New
  const compC = station.compartments.C; // Loose
  const alert = stats.needsPickup;

  const boxes: Array<{
    id: CompartmentId;
    dx: number;
    short: string;
    fillCount: number;
    capacity: number;
    lidOpen: boolean;
    color: string;
    bg: string;
  }> = [
    { id: 'A', dx: -42, short: 'EXPIRED', fillCount: compA.fillCount, capacity: compA.capacity, lidOpen: compA.lidOpen, color: '#c46246', bg: '#f8e6df' },
    { id: 'B', dx: 0, short: 'NEW/INTACT', fillCount: compB.fillCount, capacity: compB.capacity, lidOpen: compB.lidOpen, color: '#3f7856', bg: '#e3f0e7' },
    { id: 'C', dx: 42, short: 'LOOSE', fillCount: compC.fillCount, capacity: compC.capacity, lidOpen: compC.lidOpen, color: '#c78c36', bg: '#fbf1db' },
  ];

  return (
    <g transform={`translate(${x}, ${y})`} data-interactive="true" className="campus-station-node">
      {/* Shared Campus Hub Platform */}
      <ellipse cx="0" cy="24" rx="82" ry="26" fill="#d9e2c7" stroke="#9eb389" strokeWidth="2" />
      {alert && <circle cx="0" cy="-12" r="78" fill="#c46246" opacity="0.14" className="pulse-alert-ring" />}
      {justDeposited && <circle cx="0" cy="-12" r="82" fill="none" stroke="#3f7856" strokeWidth="3.5" className="deposit-ripple" />}

      {/* Central ESP32 Wi-Fi Telemetry Mast behind the 3 boxes */}
      <g transform="translate(0, -68)">
        <rect x="-3" y="0" width="6" height="30" fill="#254c3c" />
        <rect x="-24" y="-12" width="48" height="15" rx="4" fill="#1f3d2f" stroke="#9eb686" strokeWidth="1.2" />
        <text x="0" y="-2" textAnchor="middle" fill="#e6f2d3" fontSize="6" fontWeight="800">
          ESP32 HUB
        </text>
      </g>

      {/* 3 Distinct Color-Coded 3D Physical Boxes Together in One Place */}
      {boxes.map((bx) => {
        const pct = Math.min(1, bx.fillCount / bx.capacity);
        const fillH = Math.round(pct * 34);
        const isOpen = bx.lidOpen || activeDropChute === bx.id;
        const isSelected = selectedBoxId === bx.id;
        return (
          <g
            key={bx.id}
            transform={`translate(${bx.dx}, 0)`}
            style={{ cursor: 'pointer' }}
            onClick={() => onSelectBox(bx.id)}
          >
            {isSelected && (
              <ellipse cx="0" cy="18" rx="22" ry="8" fill="none" stroke="#254c3c" strokeWidth="2" strokeDasharray="3 2" />
            )}
            <g filter={alert ? 'url(#kioskGlow)' : 'url(#softShadow)'}>
              {/* 3D Side Depth */}
              <polygon points="15,-34 22,-39 22,12 15,17" fill={bx.color} opacity="0.72" stroke="#254c3c" strokeWidth="1" />
              {/* Box Front */}
              <rect x="-17" y="-34" width="32" height="51" rx="4" fill={bx.bg} stroke={bx.color} strokeWidth={isSelected ? 2.6 : 1.8} />
              {/* Color Header Band + ESP32 LED */}
              <rect x="-17" y="-34" width="32" height="11" rx="3" fill={bx.color} />
              <circle cx="10" cy="-28.5" r="2.2" fill={isOpen ? '#ffe066' : '#c8f7c5'} />
              {/* Acrylic Cutaway Bin */}
              <rect x="-12" y="-19" width="22" height="34" rx="2.5" fill="#fffef9" stroke="#859684" strokeWidth="1" />
              {fillH > 0 && (
                <rect x="-11" y={15 - fillH} width="20" height={fillH} rx="1.5" fill={bx.color} opacity="0.85" />
              )}
              {/* Hinged Top Lid (tilts open when student uses it!) */}
              <polygon
                points={isOpen ? '-19,-46 15,-52 23,-44 -11,-38' : '-18,-36 16,-36 22,-41 -12,-41'}
                fill={bx.color}
                stroke="#254c3c"
                strokeWidth="1.2"
              />
              {/* Label */}
              <text x="-1" y="27" textAnchor="middle" fill="#254c3c" fontSize={zoomed ? '5.2' : '4.6'} fontWeight="800">
                {bx.short}
              </text>
            </g>
          </g>
        );
      })}

      {/* QR Scan Laser when Collector is scanning */}
      {isCollectorHere && (
        <g>
          <rect x="-56" y="-28" width="112" height="3.5" fill="#49b675" className="qr-laser-scan" />
          <g transform="translate(64, -46)">
            <circle cx="0" cy="0" r="11" fill="#254c3c" />
            <QrCode size={12} x="-6" y="-6" color="#f5f8ea" />
          </g>
        </g>
      )}

      {/* Alert Badge */}
      {alert && (
        <g transform="translate(62, -52)">
          <circle cx="0" cy="0" r="11" fill="#c46246" stroke="#fffef9" strokeWidth="2" />
          <AlertTriangle size={12} x="-6" y="-6.5" color="#fffbed" />
        </g>
      )}

      {/* Hub Tag */}
      <g transform="translate(0, 42)">
        <rect x="-82" y="-10" width="164" height="20" rx="10" fill="#254c3c" stroke={alert ? '#c46246' : '#254c3c'} strokeWidth="1.5" />
        <text x="0" y="3.5" textAnchor="middle" fill="#fffbed" fontSize="8.8" fontWeight="800">
          {station.id} · {stats.totalFill}/{stats.totalCapacity} packs
        </text>
      </g>
    </g>
  );
}
