"use client";

import { useEffect, useRef, useState } from "react";
import { Focus, RotateCcw, RotateCw, Truck, ZoomIn, ZoomOut, Undo2 } from "lucide-react";
import { CampusMap25D } from "./CampusMap25D";
import { BOX_VIEW, CAMPUS_HOME, createCampus } from "./scene/campus";
import { createStage, supports3D, type Stage } from "./scene/stage";
import type { CampusBuilding, CompartmentId, SimulationState } from "./types";

interface CampusScene3DProps {
  state: SimulationState;
  recentDepositStationId?: string | null;
  /** Keep the camera with the van, as on the Pickup tab. */
  followVan?: boolean;
  onSelectStation: (stationId: string) => void;
  onInspectBox3D?: (boxId: CompartmentId) => void;
  onBuildingClick?: (building: CampusBuilding) => void;
}

type CameraMode = "campus" | "box" | "van" | "free";

export function CampusScene3D(props: CampusScene3DProps) {
  const [available] = useState(supports3D);
  return available ? <Scene {...props} /> : <CampusMap25D {...props} />;
}

function Scene(props: CampusScene3DProps) {
  const host = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Stage>(undefined);
  const latest = useRef(props);
  const [mode, setMode] = useState<CameraMode>(props.followVan ? "van" : "campus");
  const modeRef = useRef(mode);
  const [following, setFollowing] = useState(props.followVan);
  if (following !== props.followVan) {
    setFollowing(props.followVan);
    setMode(props.followVan ? "van" : "campus");
  }

  useEffect(() => {
    latest.current = props;
    modeRef.current = mode;
  });

  useEffect(() => {
    const stage = createStage(host.current!, { home: CAMPUS_HOME, reach: 52, limit: 130 });
    const campus = createCampus(stage, latest.current.state, () => ({
      onChute: latest.current.onInspectBox3D,
      onBuilding: latest.current.onBuildingClick,
    }));
    stage.onFrame((dt, time) => {
      campus.update(latest.current.state, Boolean(latest.current.recentDepositStationId), dt, time);
      if (modeRef.current === "van") {
        const [x, z] = campus.van();
        stage.lookFrom({ position: [x + 5, 11, z + 20], target: [x, 1, z] });
      }
    });
    stage.controls.addEventListener("start", () => setMode("free"));
    stageRef.current = stage;
    return () => stage.dispose();
  }, []);

  useEffect(() => {
    if (mode === "campus") stageRef.current?.lookFrom(CAMPUS_HOME, true);
    if (mode === "box") stageRef.current?.lookFrom(BOX_VIEW);
  }, [mode]);

  function free(move: (stage: Stage) => void) {
    setMode("free");
    modeRef.current = "free";
    if (stageRef.current) move(stageRef.current);
  }

  return (
    <div className="campus-stage-shell">
      <div
        ref={host}
        className={props.followVan ? "scene-host compact" : "scene-host"}
        role="img"
        aria-label="3D campus with an academic block, library, canteen, hostel, roads, footpaths and the MedBox"
      />
      <div className="scene-toolbar" role="toolbar" aria-label="Camera">
        <button type="button" aria-pressed={mode === "campus"} onClick={() => setMode("campus")}>
          <RotateCcw size={15} aria-hidden /> Campus
        </button>
        <button type="button" aria-pressed={mode === "box"} onClick={() => setMode("box")}>
          <Focus size={15} aria-hidden /> MedBox
        </button>
        <button type="button" aria-pressed={mode === "van"} onClick={() => setMode("van")}>
          <Truck size={15} aria-hidden /> Follow van
        </button>
        <span className="scene-toolbar-gap" />
        <SceneButtons act={free} />
      </div>
    </div>
  );
}

export function SceneButtons({ act }: { act: (move: (stage: Stage) => void) => void }) {
  return (
    <>
      <button type="button" aria-label="Turn left" onClick={() => act((s) => s.rotate(-0.4))}>
        <Undo2 size={15} aria-hidden />
      </button>
      <button type="button" aria-label="Turn right" onClick={() => act((s) => s.rotate(0.4))}>
        <RotateCw size={15} aria-hidden />
      </button>
      <button type="button" aria-label="Zoom in" onClick={() => act((s) => s.zoom(0.78))}>
        <ZoomIn size={15} aria-hidden />
      </button>
      <button type="button" aria-label="Zoom out" onClick={() => act((s) => s.zoom(1.28))}>
        <ZoomOut size={15} aria-hidden />
      </button>
    </>
  );
}
