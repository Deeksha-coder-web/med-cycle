"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, X } from "lucide-react";
import { syncReturns } from "@/lib/lifecycle";

/** Keeps return status (box scans, pickups, treatment) in step with the server. */
export function Sync() {
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const run = async () => {
      try {
        const { newlyVerified } = await syncReturns();
        if (alive && newlyVerified.length) {
          setToast("Return verified. Your medicines are on their way to safe treatment.");
        }
      } catch {
        // Offline: try again later.
      }
    };
    const first = setTimeout(run, 500);
    const id = setInterval(run, 30_000);
    const onFocus = () => run();
    window.addEventListener("focus", onFocus);
    return () => {
      alive = false;
      clearTimeout(first);
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  if (!toast) return null;
  return (
    <div className="fixed inset-x-4 bottom-20 z-[1100] mx-auto max-w-md md:bottom-6" role="status">
      <div className="flex items-start gap-3 rounded-sm bg-teal-800 p-4 text-sm text-white shadow-lg">
        <CheckCircle2 size={20} className="mt-0.5 shrink-0" />
        <p className="flex-1">{toast}</p>
        <button onClick={() => setToast(null)} aria-label="Dismiss" className="opacity-80 hover:opacity-100">
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
