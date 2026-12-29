import { useEffect, useState } from "react";
import { ArrowRight, Check, Navigation, PackageCheck, QrCode, Truck } from "lucide-react";
import { Badge, Button, Modal } from "./ui";
import { DemoQr } from "./DemoQr";
import { SINGLE_BOX_ID, getStationFillStats } from "./data";
import type { SimulationState } from "./types";

interface CollectorConsoleProps {
  state: SimulationState;
  automatic?: boolean;
  onAcceptAssignment: (assignmentId: string) => void;
  onNavigateToBox: (stationId: string) => void;
  onConfirmCollection: (stationId: string) => void;
  onDispatchDestinations: () => void;
}

export function CollectorConsole({
  state,
  automatic = false,
  onAcceptAssignment,
  onNavigateToBox,
  onConfirmCollection,
  onDispatchDestinations,
}: CollectorConsoleProps) {
  const [qrOpen, setQrOpen] = useState(false);
  const [scan, setScan] = useState<"ready" | "scanning" | "verified">("ready");

  const station = state.stations[SINGLE_BOX_ID];
  const stats = getStationFillStats(station, state.thresholdPct);
  const onboard = Object.values(state.collector.onboardQuantities).reduce((sum, count) => sum + count, 0);
  const assignment = state.assignments.find((item) => item.status !== "collected");
  const history = state.assignments.filter((item) => item.status === "collected");
  const transit = state.shipments.some((item) => item.quantity > 0 && item.status === "in-transit");
  const qr = `MEDCYCLE-SIM://${station.id}`;

  useEffect(() => {
    if (!qrOpen || scan !== "scanning") return;
    const timeout = window.setTimeout(() => setScan("verified"), 1050);
    return () => window.clearTimeout(timeout);
  }, [qrOpen, scan]);

  function openQr() {
    setScan("ready");
    setQrOpen(true);
  }

  return (
    <div className="space-y-4">
      <section className="panel space-y-4" aria-labelledby="pickup-heading">
        <div className="flex flex-wrap items-center gap-3">
          <span className="medbox-pickup-icon">
            <Truck size={23} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="pickup-heading" className="text-xl">
              Collect from {station.id}
            </h2>
            <p className="text-sm text-slate-600">
              {stats.totalFill} packs in the box · {onboard} loaded in the van
            </p>
          </div>
          <Badge tone={assignment ? "amber" : "green"}>
            {assignment ? "Pickup requested" : transit ? "Delivery in transit" : "Box online"}
          </Badge>
        </div>
        {automatic ? (
          <div className="medbox-collector-qr">
            <div className={state.collector.status === "scanning-qr" ? "medbox-scan-frame" : "medbox-collector-qr-frame"}>
              <DemoQr payload={qr} size={108} label={`Pickup QR for ${station.id}`} />
              {state.collector.status === "scanning-qr" && <span />}
            </div>
            <p role="status">{state.collector.status === "scanning-qr" ? "Scanning collector QR…" : onboard ? "QR verified. The van has collected all three bins." : "QR verified. Loading the bins…"}</p>
          </div>
        ) : <>
        <p className="text-sm text-slate-700">
          {onboard
            ? "The bins are loaded. Send the van to the delivery routes."
            : stats.totalFill
              ? "Scan the station QR to verify pickup and load the separated bins."
              : "The bins are empty. Make a drop-off to try another pickup."}
        </p>
        <div className="button-row">
          {onboard > 0 ? (
            state.guidedStep === 4 ? (
              <p className="text-sm text-slate-600">Continue the walkthrough to dispatch the van.</p>
            ) : (
              <Button type="button" onClick={onDispatchDestinations}>
                <PackageCheck size={17} aria-hidden /> Dispatch van
              </Button>
            )
          ) : (
            <Button type="button" onClick={openQr} disabled={stats.totalFill === 0}>
              <QrCode size={17} aria-hidden /> Scan QR and collect
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            onClick={() => onNavigateToBox(station.id)}
            disabled={stats.totalFill === 0 || state.collector.status !== "idle"}
          >
            <Navigation size={17} aria-hidden /> Animate van to box
          </Button>
          {assignment?.status === "pending" && (
            <Button type="button" size="sm" variant="ghost" onClick={() => onAcceptAssignment(assignment.id)}>
              Accept pickup
            </Button>
          )}
        </div>
        </>}
      </section>

      <details className="sim-advanced">
        <summary>Routes and pickup history</summary>
        <ul className="route-legs-list">
          {Object.values(station.compartments).map((chute) => (
            <li key={chute.id} className="route-leg-row">
              <div>
                <strong>{chute.shortLabel}</strong>
                <small>{chute.destinationLabel}</small>
              </div>
              <Badge>{chute.fillCount} in bin</Badge>
            </li>
          ))}
        </ul>
        {history.length > 0 && (
          <ul className="space-y-2 text-sm text-slate-700">
            {history.map((item) => (
              <li key={item.id}>
                <strong>{item.stationId}</strong> · Collected {item.collectedAt}
                {item.qrVerified && " · QR verified"}
              </li>
            ))}
          </ul>
        )}
      </details>

      <Modal title="Verify collector pickup" open={qrOpen} onOpenChange={setQrOpen}>
        <div className="space-y-4">
          <div className="medbox-collector-qr">
            <div className={scan === "scanning" ? "medbox-scan-frame" : "medbox-collector-qr-frame"}>
              <DemoQr payload={qr} size={108} label={`Pickup QR for ${station.id}`} />
              {scan === "scanning" && <span />}
            </div>
            <div>
              <strong>{station.id}</strong>
              <p role="status" className="text-sm text-slate-600">
                {scan === "verified"
                  ? "QR matched. The bins are unlocked."
                  : scan === "scanning"
                    ? "Reading station QR…"
                    : "Scan the station label."}
              </p>
            </div>
          </div>

          {scan === "verified" && (
            <dl className="qr-quantities-grid">
              {Object.values(station.compartments).map((chute) => (
                <div key={chute.id} className="qr-qty-card">
                  <dt>{chute.shortLabel}</dt>
                  <dd>
                    <strong>{chute.fillCount} packs</strong>
                  </dd>
                </div>
              ))}
            </dl>
          )}

          <div className="button-row">
            {scan === "verified" ? (
              <Button
                type="button"
                disabled={stats.totalFill === 0}
                onClick={() => {
                  onConfirmCollection(station.id);
                  setQrOpen(false);
                }}
              >
                <Check size={17} aria-hidden /> Load van <ArrowRight size={15} aria-hidden />
              </Button>
            ) : (
              <Button type="button" disabled={scan === "scanning"} onClick={() => setScan("scanning")}>
                <QrCode size={17} aria-hidden /> {scan === "scanning" ? "Scanning…" : "Scan pickup QR"}
              </Button>
            )}
            <Button type="button" variant="ghost" onClick={() => setQrOpen(false)}>
              Cancel
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
