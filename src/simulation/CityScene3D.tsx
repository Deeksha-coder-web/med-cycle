"use client";

import { useEffect, useRef } from "react";
import { RotateCcw } from "lucide-react";
import { SceneButtons } from "./CampusScene3D";
import { CITY_HOME, createCity } from "./scene/city";
import { createStage, type Stage } from "./scene/stage";
import type { SimulationState } from "./types";

interface CityScene3DProps {
  state: SimulationState;
  selectedId: string;
  shownIds: string[];
  onSelect: (id: string) => void;
}

/** Vans driving the three delivery routes through an illustrative city. */
export function CityScene3D(props: CityScene3DProps) {
  const host = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Stage>(undefined);
  const latest = useRef(props);

  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    const stage = createStage(host.current!, { home: CITY_HOME, reach: 58, limit: 130 });
    const city = createCity(stage, latest.current.state, (id) => latest.current.onSelect(id));
    stage.onFrame((dt, time) => {
      const { state, selectedId, shownIds } = latest.current;
      city.update(state, selectedId, new Set(shownIds), dt, time);
    });
    stageRef.current = stage;
    return () => stage.dispose();
  }, []);

  return (
    <div className="campus-stage-shell">
      <div
        ref={host}
        className="scene-host"
        role="img"
        aria-label="3D city with streets and three delivery routes from the campus. Illustrative, not a real map."
      />
      <div className="scene-toolbar" role="toolbar" aria-label="Camera">
        <button type="button" onClick={() => stageRef.current?.lookFrom(CITY_HOME, true)}>
          <RotateCcw size={15} aria-hidden /> Whole city
        </button>
        <span className="scene-toolbar-gap" />
        <SceneButtons act={(move) => stageRef.current && move(stageRef.current)} />
      </div>
    </div>
  );
}
