"use client";

import { useEffect } from "react";
import { useStore } from "@/lib/store";

/** Keeps <html data-theme / data-text / data-motion> in sync with Settings. */
export function Appearance() {
  const [settings] = useStore("settings");
  useEffect(() => {
    const el = document.documentElement;
    const set = (k: string, v: string | undefined) => (v ? el.setAttribute(k, v) : el.removeAttribute(k));
    set("data-theme", settings.theme === "dark" ? "dark" : undefined);
    set("data-text", settings.textSize === "normal" ? undefined : settings.textSize);
    set("data-motion", settings.motion === "system" ? undefined : settings.motion);
  }, [settings.theme, settings.textSize, settings.motion]);
  return null;
}

/** Runs before first paint so there's no flash of the wrong theme or text size. */
export const APPEARANCE_SCRIPT = `(function(){try{var s=JSON.parse(localStorage.getItem("medcycle:settings")||"{}"),e=document.documentElement;if(s.theme==="dark")e.setAttribute("data-theme","dark");if(s.textSize&&s.textSize!=="normal")e.setAttribute("data-text",s.textSize);if(s.motion&&s.motion!=="system")e.setAttribute("data-motion",s.motion)}catch(_){}})()`;
