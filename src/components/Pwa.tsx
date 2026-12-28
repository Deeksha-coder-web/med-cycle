"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { Download, RefreshCw, Share, SquarePlus, WifiOff, X } from "lucide-react";
import { applyUpdate, installApp, registerServiceWorker, usePwa } from "@/lib/pwa";
import { Button, Card } from "./ui";

/** Registers the service worker and shows the "offline" and "new version" bars. Mounted once, in the layout. */
export function Pwa() {
  const { offline, updateReady } = usePwa();

  useEffect(() => {
    registerServiceWorker().catch(() => {});
  }, []);

  if (!offline && !updateReady) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-[950] mx-auto flex max-w-md items-center gap-3 rounded-sm border border-slate-900 bg-white px-4 py-3 text-sm shadow-lg md:bottom-6"
    >
      {updateReady ? (
        <>
          <RefreshCw size={18} aria-hidden className="shrink-0 text-teal-700" />
          <span className="flex-1">A new version of MedCycle is ready.</span>
          <Button size="sm" onClick={applyUpdate}>
            Update
          </Button>
        </>
      ) : (
        <>
          <WifiOff size={18} aria-hidden className="shrink-0 text-slate-700" />
          <span className="flex-1">
            You&apos;re offline. Your medicines and reminders still work; reading photos and the AI need internet.
          </span>
        </>
      )}
    </div>
  );
}

/** "Install MedCycle" card: one tap on Android / Chrome / Edge, step-by-step on iPhone. Hidden once installed. */
export function InstallCard({ dismissible = false }: { dismissible?: boolean }) {
  const { canInstall, installed, ios } = usePwa();
  const [hidden, setHidden] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    // Read after mount so the server and first client render agree.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (dismissible && localStorage.getItem("medcycle:install-dismissed")) setHidden(true);
  }, [dismissible]);

  if (installed || hidden || (!canInstall && !ios)) return null;

  const dismiss = () => {
    localStorage.setItem("medcycle:install-dismissed", "1");
    setHidden(true);
  };

  return (
    <Card className="relative">
      {dismissible && (
        <button
          onClick={dismiss}
          aria-label="Hide install suggestion"
          className="absolute right-2 top-2 rounded-sm p-2 text-slate-500 hover:bg-slate-100"
        >
          <X size={18} aria-hidden />
        </button>
      )}
      <div className="flex items-start gap-4 pr-8">
        <Image src="/icon-192.png" alt="" width={48} height={48} unoptimized className="shrink-0 rounded-[11px]" />
        <div className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold">Install MedCycle</h2>
            <p className="text-sm text-slate-600">
              Opens from your home screen like an app, works offline, and reminds you about doses.
            </p>
          </div>
          {canInstall ? (
            <Button onClick={() => installApp()}>
              <Download size={16} aria-hidden /> Install app
            </Button>
          ) : helpOpen ? (
            <ol className="list-decimal space-y-1.5 pl-5 text-sm">
              <li>
                Open this page in <b>Safari</b>.
              </li>
              <li>
                Tap <Share size={15} aria-label="Share" className="inline align-[-2px]" /> <b>Share</b> at the bottom.
              </li>
              <li>
                Choose <SquarePlus size={15} aria-hidden className="inline align-[-2px]" /> <b>Add to Home Screen</b>,
                then <b>Add</b>.
              </li>
            </ol>
          ) : (
            <Button variant="secondary" onClick={() => setHelpOpen(true)}>
              <Download size={16} aria-hidden /> How to install on iPhone
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
