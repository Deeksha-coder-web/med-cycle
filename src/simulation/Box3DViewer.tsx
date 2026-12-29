import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, PointerEvent } from "react";
import {
  ArrowRight,
  Check,
  Cpu,
  DoorClosed,
  DoorOpen,
  PackagePlus,
  Radar,
  RotateCcw,
  ScanLine,
  Wifi,
} from "lucide-react";
import { Button } from "./ui";
import { DemoQr } from "./DemoQr";
import { SAMPLE_MEDICINE_SCENARIOS } from "./data";
import type { CollectionStation, CompartmentId } from "./types";

const VIEW = { pitch: -18, yaw: -29, zoom: 1 };
const CHUTES = ["A", "B", "C"] as const;
const STEPS = ["Scan QR", "Drop pack", "Sensor update"] as const;
type Phase = "ready" | "scanning" | "open" | "dropping" | "done";

interface Box3DViewerProps {
  station: CollectionStation;
  activeBoxId: CompartmentId;
  thresholdPct: number;
  onSelectBox: (id: CompartmentId) => void;
  onScan: (id: CompartmentId, payload: string) => boolean;
  onDrop: (id: CompartmentId) => string | null;
  onCancelScan: () => void;
  onToggleLid: (id: CompartmentId) => void;
  onViewPickup: () => void;
  onAutoAdvance?: (id: CompartmentId) => boolean;
}

export function Box3DViewer({
  station,
  activeBoxId,
  thresholdPct,
  onSelectBox,
  onScan,
  onDrop,
  onCancelScan,
  onToggleLid,
  onViewPickup,
  onAutoAdvance,
}: Box3DViewerProps) {
  const [view, setView] = useState(VIEW);
  const [phase, setPhase] = useState<Phase>("ready");
  const [receipt, setReceipt] = useState("");
  const [error, setError] = useState("");
  const drag = useRef<{ x: number; y: number; pitch: number; yaw: number }>(null);

  const chute = station.compartments[activeBoxId];
  const percent = Math.round((chute.fillCount / chute.capacity) * 100);
  const isFull = chute.fillCount >= chute.capacity;
  const pickupDue = percent >= thresholdPct;
  const activeStep = phase === "open" || phase === "dropping" ? 1 : phase === "done" ? 2 : 0;
  const busy = phase === "scanning" || phase === "dropping";
  const sample = SAMPLE_MEDICINE_SCENARIOS.find((item) => item.recommendedCompartment === activeBoxId)!;

  const finishAction = useEffectEvent(() => {
    if (phase === "scanning") {
      const accepted = onScan(activeBoxId, chute.qrCode);
      setPhase(accepted ? "open" : "ready");
      if (!accepted) setError("This chute is unavailable. Choose another chute or view pickup.");
      return;
    }
    const trackingId = onDrop(activeBoxId);
    if (!trackingId) {
      setPhase("ready");
      setError("The chute could not accept the pack. Scan again or view pickup.");
      return;
    }
    setReceipt(trackingId);
    setPhase("done");
  });

  useEffect(() => {
    if (phase !== "scanning" && phase !== "dropping") return;
    const timer = window.setTimeout(() => finishAction(), phase === "scanning" ? 1150 : 850);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const autoPlay = Boolean(onAutoAdvance);
  const playNext = useEffectEvent(() => {
    if (phase === "ready") scan();
    else if (phase === "open") drop();
    else if (phase === "done" && onAutoAdvance?.(activeBoxId)) scan();
  });

  useEffect(() => {
    if (!autoPlay || error || (phase !== "ready" && phase !== "open" && phase !== "done")) return;
    const timer = window.setTimeout(() => playNext(), phase === "done" ? 650 : 420);
    return () => window.clearTimeout(timer);
  }, [autoPlay, error, phase]);

  function chooseChute(id: CompartmentId) {
    if (id === activeBoxId || busy || autoPlay) return;
    onCancelScan();
    setPhase("ready");
    setReceipt("");
    setError("");
    onSelectBox(id);
  }

  function scan() {
    setError("");
    setReceipt("");
    setView({ pitch: -6, yaw: 0, zoom: 1 });
    setPhase("scanning");
  }

  function drop() {
    setView(VIEW);
    setPhase("dropping");
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (busy || event.button !== 0) return;
    drag.current = { x: event.clientX, y: event.clientY, pitch: view.pitch, yaw: view.yaw };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function rotateByKey(event: KeyboardEvent<HTMLDivElement>) {
    if (busy || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    const vertical = event.key === "ArrowUp" ? -8 : event.key === "ArrowDown" ? 8 : 0;
    const horizontal = event.key === "ArrowLeft" ? -12 : event.key === "ArrowRight" ? 12 : 0;
    setView((prev) => ({
      ...prev,
      pitch: Math.max(-55, Math.min(25, prev.pitch + vertical)),
      yaw: prev.yaw + horizontal,
    }));
  }

  const headline = {
    ready: "Scan the code on the selected chute.",
    scanning: "Reading the chute QR…",
    open: "QR matched. The ESP32 opened the lid.",
    dropping: "Pack dropping into the chute…",
    done: "Drop recorded. The lid is closed.",
  }[phase];

  return (
    <section className="medbox-demo" aria-label="Interactive 3D MedBox">
      <div className="medbox-demo-grid">
        <div className="medbox-stage">
          <div className="medbox-stage-top">
            <span className="medbox-unit">
              <Cpu size={16} aria-hidden /> {station.id} <span>ESP32</span>
            </span>
            <button
              type="button"
              className="medbox-reset-view"
              disabled={busy}
              onClick={() => setView(VIEW)}
              aria-label="Reset 3D angle"
              title="Reset 3D angle"
            >
              <RotateCcw size={17} aria-hidden />
            </button>
          </div>

          <div
            className="box3d-viewport medbox-viewport"
            role="region"
            aria-label="3D box. Drag or use arrow keys to rotate."
            tabIndex={0}
            onKeyDown={rotateByKey}
            onPointerDown={startDrag}
            onPointerUp={() => {
              drag.current = null;
            }}
            onPointerCancel={() => {
              drag.current = null;
            }}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
            onPointerMove={(event) => {
              const start = drag.current;
              if (!start) return;
              setView((prev) => ({
                ...prev,
                pitch: Math.max(-55, Math.min(25, start.pitch - (event.clientY - start.y) * 0.36)),
                yaw: start.yaw + (event.clientX - start.x) * 0.55,
              }));
            }}
          >
            <div className="medbox-plinth" aria-hidden="true" />
            <div
              className="box3d-cube"
              aria-hidden="true"
              style={
                {
                  transform: `scale(${view.zoom}) rotateX(${view.pitch}deg) rotateY(${view.yaw}deg)`,
                  "--box-accent": chute.color,
                  "--box-tint": chute.bgColor,
                } as CSSProperties
              }
            >
              <div className="box3d-face box3d-back">
                <div className="box3d-back-vent" />
                <span>ESP32 MODULE</span>
              </div>
              <div className="box3d-face box3d-left">
                <span>{chute.shortLabel}</span>
              </div>
              <div className="box3d-face box3d-right">
                <span>{chute.code}</span>
              </div>
              <div className="box3d-face box3d-bottom" />
              <div className={`box3d-face box3d-lid ${chute.lidOpen ? "open" : ""}`}>
                <div className="lid-handle" />
                <div className="ultrasonic-module">
                  <span className="sonar-eye" />
                  <span className="sonar-eye" />
                  <small>HC-SR04</small>
                </div>
              </div>
              <div className="box3d-face box3d-front">
                <div className="box3d-bezel-top">
                  <div className="esp32-pcb">
                    <span className="esp32-chip">
                      <Cpu size={12} /> ESP32
                    </span>
                    <span className={`esp32-led ${pickupDue ? "alert" : chute.lidOpen ? "active" : "ok"}`} />
                  </div>
                  <div className="medbox-qr-sticker">
                    <DemoQr payload={chute.qrCode} size={44} label={`QR for ${chute.code}`} />
                  </div>
                </div>
                <div className="box3d-window">
                  <div className="hall-sensor-dot">{chute.lidOpen ? "LID OPEN" : "LID CLOSED"}</div>
                  {chute.lidOpen && (
                    <div className="sonar-waves">
                      <span />
                      <span />
                    </div>
                  )}
                  <div className="box3d-fill-mass" style={{ height: `${percent}%`, background: chute.color }}>
                    <div className="box3d-items-stack">
                      {Array.from({ length: chute.fillCount }, (_, index) => (
                        <span key={index} className={`sim-item-token kind-${activeBoxId}`} />
                      ))}
                    </div>
                  </div>
                </div>
                <div className="box3d-front-footer">
                  <span>{chute.shortLabel}</span>
                  <strong>{percent}%</strong>
                </div>
              </div>
              {phase === "dropping" && (
                <div className="medbox-falling-pack">
                  <i />
                  <i />
                  <i />
                  <i />
                </div>
              )}
            </div>
            {phase === "scanning" && (
              <div className="medbox-scan-screen" role="img" aria-label="Simulated phone camera scanning the chute QR">
                <div className="medbox-scan-frame">
                  <DemoQr payload={chute.qrCode} size={108} label={`QR for ${chute.code}`} />
                  <span />
                </div>
                <span>Reading QR</span>
              </div>
            )}
            <span className="medbox-orbit-hint">Drag to rotate</span>
          </div>

          <div className="medbox-chutes" role="group" aria-label="Choose a chute">
            {CHUTES.map((id) => {
              const option = station.compartments[id];
              return (
                <button
                  type="button"
                  key={id}
                  aria-pressed={id === activeBoxId}
                  disabled={busy || autoPlay}
                  style={{ "--chute-tint": option.bgColor, "--chute-color": option.color } as CSSProperties}
                  onClick={() => chooseChute(id)}
                >
                  <span className="medbox-chute-dot" />
                  <span>{option.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="medbox-instructions">
          <h2>Try a drop-off</h2>
          <ol className="medbox-stepper" aria-label="Drop-off steps">
            {STEPS.map((label, index) => (
              <li
                key={label}
                aria-current={index === activeStep ? "step" : undefined}
                data-completed={index < activeStep || (index === 2 && phase === "done")}
              >
                <span aria-hidden="true">
                  {index < activeStep || (index === 2 && phase === "done") ? <Check size={13} /> : index + 1}
                </span>
                {label}
              </li>
            ))}
          </ol>

          <div className="medbox-action">
            <p className="text-xs text-slate-600">{sample.medicineName}</p>
            <p role="status" className="medbox-step-message">
              {error || (isFull && phase === "ready" ? "This chute is full. Choose another or view pickup." : headline)}
            </p>
            {phase === "done" && (
              <p className="text-sm text-slate-600">
                Receipt <span className="font-mono">{receipt}</span>
              </p>
            )}
            {!autoPlay && <div className="flex flex-wrap items-center gap-2">
              {phase === "open" || phase === "dropping" ? (
                <Button type="button" onClick={drop} disabled={busy}>
                  <PackagePlus size={18} aria-hidden /> {busy ? "Dropping pack…" : "Drop medicine pack"}
                </Button>
              ) : (
                <Button type="button" onClick={scan} disabled={busy || isFull}>
                  <ScanLine size={18} aria-hidden />{" "}
                  {phase === "scanning" ? "Scanning…" : phase === "done" ? "Scan another pack" : "Scan box QR"}
                </Button>
              )}
              {phase === "scanning" || phase === "open" ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    onCancelScan();
                    setPhase("ready");
                  }}
                >
                  Cancel
                </Button>
              ) : null}
              {pickupDue && !busy && phase !== "open" && (
                <Button type="button" size="sm" variant="ghost" onClick={onViewPickup}>
                  View pickup <ArrowRight size={15} aria-hidden />
                </Button>
              )}
            </div>}
          </div>

          <section className="medbox-sensor" aria-label="ESP32 sensor readings" data-updated={phase === "done"}>
            <div className="medbox-sensor-title">
              <span>
                <Cpu size={17} aria-hidden /> ESP32 readings
              </span>
              <Wifi size={16} aria-label="Simulated Wi-Fi connected" />
            </div>
            <dl>
              <div>
                <dt>Lid</dt>
                <dd>{chute.lidOpen ? "Open" : "Closed"}</dd>
              </div>
              <div>
                <dt>Fill</dt>
                <dd>{percent}%</dd>
              </div>
              <div>
                <dt>Clearance</dt>
                <dd>{chute.ultrasonicCm} cm</dd>
              </div>
            </dl>
            <progress
              className="medbox-fill-progress"
              aria-label={`${chute.shortLabel} chute fill`}
              value={percent}
              max={100}
            />
            {pickupDue && <p className="medbox-pickup-note">Pickup alert sent</p>}
          </section>

          <details className="medbox-hardware" hidden={autoPlay}>
            <summary>
              <Radar size={16} aria-hidden /> Hardware details
            </summary>
            <dl>
              <div>
                <dt>ESP32-WROOM</dt>
                <dd>Controls the lid and reports readings over Wi-Fi.</dd>
              </div>
              <div>
                <dt>Magnetic switch</dt>
                <dd>Reports whether the lid is open or closed.</dd>
              </div>
              <div>
                <dt>HC-SR04</dt>
                <dd>Measures the gap above the packs. The model uses that gap to estimate fill.</dd>
              </div>
            </dl>
            <div className="button-row">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={phase !== "ready" && phase !== "done"}
                onClick={() => onToggleLid(activeBoxId)}
              >
                {chute.lidOpen ? <DoorClosed size={15} aria-hidden /> : <DoorOpen size={15} aria-hidden />}
                {chute.lidOpen ? "Close 3D lid" : "Open 3D lid"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => setView({ pitch: -32, yaw: 18, zoom: 1.08 })}
              >
                Show sensors
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => setView((prev) => ({ ...prev, zoom: prev.zoom > 1 ? 1 : 1.15 }))}
              >
                Toggle zoom
              </Button>
            </div>
          </details>
        </div>
      </div>
    </section>
  );
}
