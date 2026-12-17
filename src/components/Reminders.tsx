"use client";

import { useEffect, useRef } from "react";
import { notify } from "@/lib/pwa";
import { useStore } from "@/lib/store";
import { formatTime, isoDate } from "@/lib/utils";

/**
 * Shows a browser notification when a dose is due. Works while MedCycle is open in a tab
 * (or installed as an app). Background push would need a server and is out of scope for the demo.
 */
export function Reminders() {
  const [settings] = useStore("settings");
  const [medicines] = useStore("medicines");
  const [doses] = useStore("doses");
  const notified = useRef(new Set<string>());

  useEffect(() => {
    if (!settings.remindersOn || typeof Notification === "undefined") return;
    const check = () => {
      if (Notification.permission !== "granted") return;
      const now = new Date();
      const today = isoDate(now);
      const minutes = now.getHours() * 60 + now.getMinutes();
      for (const med of medicines) {
        if (med.status !== "active") continue;
        if (med.endDate && med.endDate < today) continue;
        for (const t of med.times) {
          const [h, m] = t.split(":").map(Number);
          const due = h * 60 + m;
          const key = `${today}|${med.id}|${t}`;
          if (minutes >= due && minutes - due <= 30 && !doses[key] && !notified.current.has(key)) {
            notified.current.add(key);
            notify(`Time for ${med.name}`, {
              body: `${formatTime(t)} dose${med.instructions ? ` · ${med.instructions}` : ""}`,
              tag: key,
              url: "/",
            }).catch(() => {});
          }
        }
      }
    };
    check();
    const id = setInterval(check, 30_000);
    return () => clearInterval(id);
  }, [settings.remindersOn, medicines, doses]);

  return null;
}
