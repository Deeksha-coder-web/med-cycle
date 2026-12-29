"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useHydrated } from "@/lib/store";
import "./simulation.css";
import {
  Play,
  Pause,
  RotateCcw,
  UserPlus,
  PackagePlus,
  AlertTriangle,
  Truck,
  CheckCircle2,
  Map as MapIcon,
  BarChart3,
  ScanLine,
  SlidersHorizontal,
  Maximize,
} from "lucide-react";
import { PageHeader } from "@/components/ui";
import { Badge, Button } from "@/simulation/ui";
import { Box3DViewer } from "@/simulation/Box3DViewer";
import { StationInspector } from "@/simulation/StationInspector";
import { StudentJourneyPanel } from "@/simulation/StudentJourneyPanel";
import { CollectorConsole } from "@/simulation/CollectorConsole";
import { ImpactAnalyticsPanel } from "@/simulation/ImpactAnalyticsPanel";
import { GuidedScenarioBar } from "@/simulation/GuidedScenarioBar";
import { SAMPLE_MEDICINE_SCENARIOS, SINGLE_BOX_ID } from "@/simulation/data";
import {
  advanceSimulationTick,
  applyDepositToState,
  collectAtStation,
  completeFullJourneyNow,
  createInitialSimulationState,
  createTrackingId,
  dispatchDestinationShipments,
  loadSimulationState,
  openDemoChute,
  saveSimulationState,
  spawnSimulatedStudent,
  startCollectorRoute,
  toggleBoxLid,
  triggerThresholdAlert,
} from "@/simulation/engine";
import type { CompartmentId, SampleMedicineScenario, SimulationState } from "@/simulation/types";

const DestinationMapPanel = dynamic(
  () => import("@/simulation/DestinationMapPanel").then((mod) => mod.DestinationMapPanel),
  {
    ssr: false,
    loading: () => <p role="status">Loading the route map…</p>,
  },
);

const VIEWS = [
  { id: "box", label: "Drop-off", icon: ScanLine },
  { id: "campus", label: "Campus", icon: MapIcon },
  { id: "collector", label: "Pickup", icon: Truck },
  { id: "destinations", label: "Delivery", icon: MapIcon },
  { id: "impact", label: "Impact", icon: BarChart3 },
] as const;
type SimTab = (typeof VIEWS)[number]["id"];

const CampusScene3D = dynamic(() => import("@/simulation/CampusScene3D").then((module) => module.CampusScene3D), {
  ssr: false,
  loading: () => <div className="campus-stage-shell scene-host scene-loading">Building the campus…</div>,
});

export default function CampusSimulationPage() {
  return useHydrated() ? <CampusSimulation /> : <PageHeader title="MedBox simulation" />;
}

function CampusSimulation() {
  const [state, setState] = useState<SimulationState>(() => ({ ...loadSimulationState(), running: false }));
  const [message, notify] = useState("");
  const [paused, setPaused] = useState(false);
  const [presentation, setPresentation] = useState(false);
  const pageRef = useRef<HTMLDivElement>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [selectedTab, setActiveTab] = useState<SimTab>("box");
  const [autoStage, setAutoStage] = useState<"off" | "fill" | "pickup">("off");
  const [heldChute, setHeldChute] = useState<CompartmentId>();
  const [revision, setRevision] = useState(0);
  const [recentDepositStationId, setRecentDepositStationId] = useState<string | null>(null);
  const deliveryStarted = state.shipments.some((shipment) => shipment.quantity > 0);
  const delivered = deliveryStarted && state.shipments.every((shipment) => shipment.status === "delivered");
  const autoActive = autoStage !== "off" && !delivered;
  const activeTab: SimTab = autoStage === "fill" ? "box" : autoStage === "pickup"
    ? delivered ? "impact" : deliveryStarted ? "destinations"
      : state.collector.status === "en-route" ? "campus" : "collector"
    : selectedTab;

  useEffect(() => {
    saveSimulationState(state);
  }, [state]);

  const hasActiveMotion =
    state.running ||
    state.students.some(
      (student) => student.status !== "done" && !(state.guidedStep === 1 && student.status === "scanning"),
    ) ||
    (state.collector.status !== "idle" && !(state.collector.status === "returning" && state.guidedStep === 4)) ||
    state.shipments.some((s) => s.status === "in-transit") ||
    // Keep ticking until the lid has closed behind the last student
    (activeTab === "campus" &&
      !heldChute &&
      Object.values(state.stations[SINGLE_BOX_ID].compartments).some((chute) => chute.lidOpen));

  useEffect(() => {
    if (paused || !hasActiveMotion) return;
    const timer = setInterval(() => {
      setState((prev) => advanceSimulationTick(prev, heldChute));
    }, 220);
    return () => clearInterval(timer);
  }, [hasActiveMotion, heldChute, paused]);

  useEffect(() => () => clearTimeout(flashTimer.current), []);
  useEffect(() => {
    // Fetch the 3D scenes early so the first switch is quick
    void import("@/simulation/CampusScene3D");
    void import("@/simulation/CityScene3D");
  }, []);
  useEffect(() => {
    if (autoStage !== "off" && (presentation || document.fullscreenElement === pageRef.current)) {
      pageRef.current?.scrollTo({ top: 0 });
    }
  }, [activeTab, autoStage, presentation]);
  useEffect(() => {
    if (!presentation) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPresentation(false);
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [presentation]);

  function flashStation(stationId = SINGLE_BOX_ID) {
    setRecentDepositStationId(stationId);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setRecentDepositStationId(null), 1100);
  }

  function handleQuickDeposit(stationId: string, compartmentId: CompartmentId) {
    const scen =
      compartmentId === "A"
        ? SAMPLE_MEDICINE_SCENARIOS[0]
        : compartmentId === "B"
          ? SAMPLE_MEDICINE_SCENARIOS[1]
          : SAMPLE_MEDICINE_SCENARIOS[2];
    const tracking = createTrackingId();
    const preview = applyDepositToState(state, {
      stationId,
      compartmentId,
      medicineName: scen.medicineName,
      actor: "Quick Drop (Sim)",
      trackingId: tracking,
    });
    setState(
      (prev) =>
        applyDepositToState(prev, {
          stationId,
          compartmentId,
          medicineName: scen.medicineName,
          actor: "Quick Drop (Sim)",
          trackingId: tracking,
        }).state,
    );
    if (!preview.trackingId) {
      notify("This chute is full. Collect the box before adding more.");
      return;
    }
    flashStation(stationId);
    notify(
      `Dropped ${scen.scenarioLabel} (${tracking}).${preview.alertTriggered ? " Box reached pickup threshold!" : ""}`,
    );
  }

  function releaseChute() {
    if (!heldChute) return;
    setHeldChute(undefined);
    setState((prev) => toggleBoxLid(prev, heldChute, false));
  }

  function showView(view: SimTab) {
    if (autoActive) return;
    if (autoStage !== "off") {
      setAutoStage("off");
      setActiveTab(view);
      return;
    }
    if (view === activeTab) return;
    releaseChute();
    setActiveTab(view);
    notify("");
  }

  function toggleFullscreen() {
    if (presentation) {
      setPresentation(false);
    } else if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      const action = pageRef.current?.requestFullscreen?.();
      if (action) void action.catch(() => setPresentation(true));
      else setPresentation(true);
    }
  }

  function handleReset() {
    setAutoStage("off");
    clearTimeout(flashTimer.current);
    setRecentDepositStationId(null);
    setPaused(false);
    setHeldChute(undefined);
    setRevision((current) => current + 1);
    setActiveTab("box");
    setState(createInitialSimulationState(state.thresholdPct));
    notify("Simulation reset to initial single-box state.");
  }

  function runSimulation() {
    if (autoActive) {
      releaseChute();
      setRevision((prev) => prev + 1);
      setAutoStage("off");
      setActiveTab(activeTab);
      setPaused(true);
      notify("Automatic run stopped.");
      return;
    }
    handleReset();
    const initial = createInitialSimulationState(state.thresholdPct);
    const next = Object.values(initial.stations[SINGLE_BOX_ID].compartments)
      .find((chute) => Math.round(chute.fillCount / chute.capacity * 100) < initial.thresholdPct);
    setState({ ...initial, speed: state.speed, inspectedBox3D: next?.id ?? "A" });
    setAutoStage("fill");
    notify("");
  }

  function handleGenerateSampleDeposit() {
    const scen = SAMPLE_MEDICINE_SCENARIOS[state.totalDeposited % SAMPLE_MEDICINE_SCENARIOS.length];
    const tracking = createTrackingId();
    setState(
      (prev) =>
        applyDepositToState(prev, {
          stationId: SINGLE_BOX_ID,
          compartmentId: scen.recommendedCompartment,
          medicineName: scen.medicineName,
          actor: "Sample Student Drop",
          trackingId: tracking,
        }).state,
    );
    flashStation(SINGLE_BOX_ID);
    notify(`Dropped ${scen.medicineName} (${tracking}) → ${scen.destinationName}.`);
  }

  function handleRunGuidedStep(nextStepIdx: number) {
    const targetTab: SimTab =
      nextStepIdx <= 1
        ? "campus"
        : nextStepIdx === 4
          ? "collector"
          : nextStepIdx === 5
            ? "destinations"
            : nextStepIdx === 6
              ? "impact"
              : "box";
    showView(targetTab);
    setPaused(false);

    if (nextStepIdx === 0) {
      const base = createInitialSimulationState(75);
      setState({ ...base, guidedStep: 0 });
      notify("Step 1: Student checked expired Paracetamol on MedCycle App.");
      return;
    }

    if (nextStepIdx === 3) flashStation(SINGLE_BOX_ID);
    setState((prev) => {
      let next: SimulationState = { ...prev, guidedStep: nextStepIdx };
      if (nextStepIdx === 1) {
        next = spawnSimulatedStudent(next, {
          scenario: SAMPLE_MEDICINE_SCENARIOS[0],
          stationId: SINGLE_BOX_ID,
          startFromBuilding: "hostelWalk",
        });
      } else if (nextStepIdx === 2) {
        next = { ...next, inspectedBox3D: "A", students: [] };
      } else if (nextStepIdx === 3) {
        next = triggerThresholdAlert(next, SINGLE_BOX_ID);
      } else if (nextStepIdx === 5) {
        next = dispatchDestinationShipments(next);
      } else if (nextStepIdx === 6) {
        const completed = advanceSimulationTick({
          ...next,
          shipments: next.shipments.map((s) => (s.status === "in-transit" ? { ...s, progress: 0.99 } : s)),
        });
        next = { ...completed, guidedStep: 6 };
      }
      return next;
    });
  }

  function handleRunUnusedNewDemo() {
    const scen = SAMPLE_MEDICINE_SCENARIOS[1]; // Unused & new intact -> NGO
    const tracking = createTrackingId();
    setState((prev) => {
      const res = applyDepositToState(prev, {
        stationId: SINGLE_BOX_ID,
        compartmentId: "B",
        medicineName: scen.medicineName,
        actor: "Student (Unused & New Demo)",
        trackingId: tracking,
      });
      return res.state;
    });
    flashStation(SINGLE_BOX_ID);
    notify("Unused & New intact pack dropped into NGO Take-Back chute!");
  }

  function handleRunLooseDemo() {
    const scen = SAMPLE_MEDICINE_SCENARIOS[2]; // Loose medicines -> Recycling
    const tracking = createTrackingId();
    setState((prev) => {
      const res = applyDepositToState(prev, {
        stationId: SINGLE_BOX_ID,
        compartmentId: "C",
        medicineName: scen.medicineName,
        actor: "Student (Loose Demo)",
        trackingId: tracking,
      });
      return res.state;
    });
    flashStation(SINGLE_BOX_ID);
    notify("Loose tablets dropped into Loose Medicines chute (routed to Recycling Center)!");
  }

  const singleStation = state.stations[SINGLE_BOX_ID] ?? Object.values(state.stations)[0];
  const openAlerts = state.assignments.filter((a) => a.status !== "collected").length;
  const canContinueWalkthrough =
    state.guidedStep === 2
      ? state.history.some((event) => event.kind === "deposit" && event.actor === "Student drop-off")
      : state.guidedStep !== 4 || state.assignments.some((assignment) => assignment.qrVerified);

  const walkthrough = (
    <GuidedScenarioBar
      step={state.guidedStep}
      canContinue={canContinueWalkthrough}
      onStartGuided={() => handleRunGuidedStep(0)}
      onNextStep={() => handleRunGuidedStep((state.guidedStep ?? 0) + 1)}
      onCloseGuided={() => setState((prev) => ({ ...prev, guidedStep: null }))}
      onRunUnusedNewDemo={handleRunUnusedNewDemo}
      onRunLooseDemo={handleRunLooseDemo}
    />
  );

  return (
    <div ref={pageRef} className={`campus-sim-page${presentation ? " medbox-presentation" : ""}`}>
      <header className="medbox-page-header">
        <h1>MedBox simulation</h1>
        <div className="medbox-run-actions">
          <Button type="button" size="sm" onClick={runSimulation}>
            {autoActive ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
            {autoActive ? "Stop simulation" : "Run simulation"}
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={toggleFullscreen} aria-label="Toggle fullscreen" title="Toggle fullscreen">
            <Maximize size={16} aria-hidden /> <span>Fullscreen</span>
          </Button>
        </div>
        <p>Try a campus drop-off and follow the pack through pickup and delivery.</p>
      </header>

      <div
        className="medbox-nav"
        role="tablist"
        aria-label="Simulation views"
        onKeyDown={(event) => {
          if (autoActive) return;
          const index = VIEWS.findIndex(({ id }) => id === activeTab);
          const next =
            event.key === "ArrowRight"
              ? (index + 1) % VIEWS.length
              : event.key === "ArrowLeft"
                ? (index + VIEWS.length - 1) % VIEWS.length
                : event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? VIEWS.length - 1
                    : -1;
          if (next < 0) return;
          event.preventDefault();
          const target = VIEWS[next].id;
          showView(target);
          document.getElementById(`sim-tab-${target}`)?.focus();
        }}
      >
        {VIEWS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            id={`sim-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            aria-controls="sim-view"
            tabIndex={activeTab === id ? 0 : -1}
            disabled={autoActive && activeTab !== id}
            onClick={() => showView(id)}
          >
            <Icon size={17} aria-hidden /> {label}
            {id === "collector" && openAlerts > 0 && (
              <span className="medbox-nav-alert" aria-label={`${openAlerts} pending pickup`} />
            )}
          </button>
        ))}
      </div>

      {state.guidedStep !== null && walkthrough}
      {autoStage !== "off" && <p role="status" className="medbox-toast">
        {autoStage === "fill" ? "1 / 4 · Scan, drop and fill the three chutes"
          : delivered ? "4 / 4 · Complete. The demo packs reached their destinations."
          : deliveryStarted ? "4 / 4 · Delivering to take-back and treatment partners"
          : state.collector.status === "en-route" ? "2 / 4 · ESP32 pickup alert sent. The van is on its way."
          : "3 / 4 · Collector scans the station QR and loads the bins."}
      </p>}
      {message && (
        <p role="status" className="medbox-toast">
          {message}
        </p>
      )}

      <div id="sim-view" role="tabpanel" aria-labelledby={`sim-tab-${activeTab}`} className="space-y-4">
        {activeTab === "box" && (
          <Box3DViewer
            key={revision}
            station={singleStation}
            activeBoxId={state.inspectedBox3D ?? "A"}
            thresholdPct={state.thresholdPct}
            onAutoAdvance={autoStage === "fill" ? (current) => {
              const next = Object.values(singleStation.compartments)
                .find((chute) => Math.round(chute.fillCount / chute.capacity * 100) < state.thresholdPct);
              if (next?.id === current) return true;
              if (next) {
                setState((prev) => ({ ...prev, inspectedBox3D: next.id }));
                setRevision((prev) => prev + 1);
              } else {
                setState((prev) => startCollectorRoute(prev, SINGLE_BOX_ID));
                setAutoStage("pickup");
              }
              return false;
            } : undefined}
            onSelectBox={(id) => setState((prev) => ({ ...prev, inspectedBox3D: id }))}
            onScan={(id, payload) => {
              const target = singleStation.compartments[id];
              if (target.qrCode !== payload || target.fillCount >= target.capacity) return false;
              setHeldChute(id);
              setState((prev) => openDemoChute(prev, id, payload));
              return true;
            }}
            onDrop={(id) => {
              const target = singleStation.compartments[id];
              if (heldChute !== id || !target.lidOpen || target.fillCount >= target.capacity) {
                releaseChute();
                return null;
              }
              const sample = SAMPLE_MEDICINE_SCENARIOS.find((item) => item.recommendedCompartment === id)!;
              const trackingId = createTrackingId();
              setState((prev) => {
                const deposit = applyDepositToState(prev, {
                  compartmentId: id,
                  medicineName: sample.medicineName,
                  actor: "Student drop-off",
                  trackingId,
                });
                return toggleBoxLid(deposit.state, id, false);
              });
              setHeldChute(undefined);
              flashStation();
              return trackingId;
            }}
            onCancelScan={releaseChute}
            onToggleLid={(id) => setState((prev) => toggleBoxLid(prev, id))}
            onViewPickup={() => showView("collector")}
          />
        )}

        {/* One scene for both tabs, so the van carries on without a reload */}
        {(activeTab === "campus" || activeTab === "collector") && (
          <CampusScene3D
            followVan={activeTab === "collector"}
            state={state}
            recentDepositStationId={recentDepositStationId}
            onSelectStation={(sid) => setState((prev) => ({ ...prev, selectedStationId: sid }))}
            onInspectBox3D={(cid) => {
              if (autoActive) return;
              setState((prev) => ({ ...prev, inspectedBox3D: cid }));
              showView("box");
            }}
            onBuildingClick={(b) => notify(`${b.name}: ${b.description}`)}
          />
        )}
        {activeTab === "campus" && (
          <>
            <section className="gap-4 grid">

              <details className="sim-advanced">
                <summary>Station telemetry</summary>
                <StationInspector
                  station={singleStation}
                  thresholdPct={state.thresholdPct}
                  onQuickDeposit={handleQuickDeposit}
                  onTriggerAlert={(sid) => {
                    setState((prev) => triggerThresholdAlert(prev, sid));
                    flashStation(sid);
                    notify(`Pickup alert triggered at ${sid}.`);
                  }}
                  onStartPickup={(sid) => {
                    setState((prev) => startCollectorRoute(prev, sid));
                    notify(`Collector van dispatched to ${sid}.`);
                  }}
                />
              </details>
            </section>

            <details className="sim-advanced" open={state.guidedStep === 0 ? true : undefined}>
              <summary>Student scenarios</summary>
              <StudentJourneyPanel
                stations={state.stations}
                selectedStationId={state.selectedStationId}
                onSimulateWalkDeposit={(scenario: SampleMedicineScenario, stationId, startBuilding) => {
                  setState((prev) =>
                    spawnSimulatedStudent(prev, { scenario, stationId, startFromBuilding: startBuilding }),
                  );
                  notify(`Student walking from ${startBuilding} to drop in ${stationId}!`);
                }}
                onDirectDeposit={({ stationId, compartmentId, medicineName, actor }) => {
                  const trackingId = createTrackingId();
                  const preview = applyDepositToState(state, {
                    stationId,
                    compartmentId,
                    medicineName,
                    actor,
                    trackingId,
                  });
                  setState(
                    (prev) =>
                      applyDepositToState(prev, {
                        stationId,
                        compartmentId,
                        medicineName,
                        actor,
                        trackingId,
                      }).state,
                  );
                  if (!preview.trackingId) {
                    notify("This chute is full. Collect the box before adding more.");
                    return { trackingId: "", alertTriggered: false };
                  }
                  flashStation(stationId);
                  notify(`Dropped ${medicineName} (${trackingId}).`);
                  return { trackingId, alertTriggered: preview.alertTriggered };
                }}
              />
            </details>
          </>
        )}
        {activeTab === "collector" && (
          <CollectorConsole
            state={state}
            automatic={autoActive}
            onAcceptAssignment={(assignmentId) => {
              setState((prev) => ({
                ...prev,
                assignments: prev.assignments.map((a) =>
                  a.id === assignmentId
                    ? { ...a, status: "accepted", acceptedAt: new Date().toLocaleTimeString("en-IN") }
                    : a,
                ),
              }));
              notify("Collector accepted pickup task.");
            }}
            onNavigateToBox={(stationId) => {
              setPaused(false);
              setState((prev) => startCollectorRoute(prev, stationId));
              notify(`Collector van driving to ${stationId}.`);
            }}
            onConfirmCollection={(stationId) => {
              setState((prev) => collectAtStation(prev, stationId));
              notify(`Bins collected from ${stationId} and loaded into van.`);
            }}
            onDispatchDestinations={() => {
              setPaused(false);
              setState((prev) => dispatchDestinationShipments(prev));
              showView("destinations");
              notify("Dispatched Expired & Loose to Recycling Centers and Unused & New to NGO!");
            }}
          />
        )}

        {activeTab === "destinations" && (
          <DestinationMapPanel
            state={state}
            onAnimateTransit={(destId, compartment) => {
              setPaused(false);
              setState((prev) => {
                const dest = prev.destinations[destId];
                if (!dest) return prev;
                return {
                  ...prev,
                  shipments: [
                    {
                      id: createTrackingId(),
                      destinationId: destId,
                      destinationName: dest.name,
                      compartment,
                      quantity: 0,
                      progress: 0.1,
                      status: "in-transit",
                      reason: "Route preview only.",
                      startedAt: new Date().toLocaleTimeString("en-IN"),
                    },
                    ...prev.shipments,
                  ],
                };
              });
              notify("Van on its way to the destination.");
            }}
            onCompleteJourney={() => {
              setPaused(false);
              setState((prev) => completeFullJourneyNow(prev));
              notify("Collected physical box & dispatched all 3 routes!");
            }}
          />
        )}

        {activeTab === "impact" && <ImpactAnalyticsPanel state={state} />}
      </div>

      <details className="sim-advanced" hidden={autoActive}>
        <summary>More simulation tools</summary>
        <p className="muted">
          Demo activity and proposed facilities are simulated.{" "}
          <Link href="/disposal?tab=boxes" className="font-semibold underline">
            View live MedBoxes
          </Link>
        </p>
        {state.guidedStep === null && walkthrough}
        {/* Simulation Control Bar */}
        <section className="panel sim-control-bar" aria-label="Simulation controls">
          <div className="sim-controls-buttons">
            <Button type="button" variant="secondary" onClick={handleReset}>
              <RotateCcw size={16} /> Reset Simulation
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setState((prev) => spawnSimulatedStudent(prev));
                notify("Simulated student walking to MEDBOX-01.");
              }}
            >
              <UserPlus size={16} /> Add Sample Student
            </Button>
            <Button type="button" variant="secondary" onClick={handleGenerateSampleDeposit}>
              <PackagePlus size={16} /> Generate Sample Deposit
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setState((prev) => triggerThresholdAlert(prev, SINGLE_BOX_ID));
                flashStation(SINGLE_BOX_ID);
                notify(`Filled Expired bin at ${SINGLE_BOX_ID} to trigger pickup alert.`);
              }}
            >
              <AlertTriangle size={16} /> Quick Fill &amp; Alert
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setState((prev) => startCollectorRoute(prev, SINGLE_BOX_ID));
                notify("Collector van driving to physical campus box.");
              }}
            >
              <Truck size={16} /> Start Collector Pickup
            </Button>
            <Button
              type="button"
              onClick={() => {
                setState((prev) => completeFullJourneyNow(prev));
                showView("destinations");
                notify("Collected all 3 bins and dispatched to NGO & Recycling Centers!");
              }}
            >
              <CheckCircle2 size={16} /> Complete Collection Journey
            </Button>
          </div>

          <div className="sim-controls-sliders">
            <label className="threshold-control">
              <SlidersHorizontal size={14} />
              <span>
                Pickup Threshold: <strong>{state.thresholdPct}%</strong>
              </span>
              <input
                type="range"
                min={50}
                max={100}
                step={25}
                value={state.thresholdPct}
                aria-label="Collection alert threshold percentage"
                onChange={(e) => setState((prev) => ({ ...prev, thresholdPct: Number(e.target.value) }))}
              />
            </label>
            <button
              type="button"
              className="speed-toggle"
              onClick={() => setState((prev) => ({ ...prev, speed: prev.speed === 1 ? 2 : 1 }))}
            >
              Speed: {state.speed}x
            </button>
          </div>
        </section>
      </details>
      <details className="sim-advanced">
        <summary>Activity log</summary>
        <section className="panel">
          <div className="live-feed-list">
            {state.history.slice(0, 14).map((evt) => (
              <div key={evt.id} className={`live-feed-item kind-${evt.kind}`}>
                <div className="feed-time">{evt.timestamp}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <strong>{evt.title}</strong>
                    <Badge tone={evt.kind === "alert" ? "red" : evt.kind === "collector" ? "" : "amber"}>
                      {evt.actor}
                    </Badge>
                  </div>
                  <p>{evt.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </details>
    </div>
  );
}
