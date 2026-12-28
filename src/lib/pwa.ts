"use client";

import { useSyncExternalStore } from "react";

/** Chrome / Edge / Android "Install app" prompt (not in the DOM typings yet). */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

declare global {
  interface Window {
    __medcycleInstall?: InstallPromptEvent;
  }
}

/**
 * Runs in <head> before the app loads, so the browser's install prompt is never missed.
 * The app shows its own "Install" button instead of the browser's mini-bar.
 */
export const INSTALL_CAPTURE_SCRIPT = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__medcycleInstall=e;dispatchEvent(new Event("medcycle:pwa"))});addEventListener("appinstalled",function(){window.__medcycleInstall=undefined;dispatchEvent(new Event("medcycle:pwa"))});`;

interface PwaState {
  canInstall: boolean;
  installed: boolean;
  ios: boolean;
  updateReady: boolean;
  offline: boolean;
}

let waiting: ServiceWorker | undefined;
const listeners = new Set<() => void>();
const emit = () => {
  snapshot = read();
  listeners.forEach((l) => l());
};

function read(): PwaState {
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  return {
    canInstall: !!window.__medcycleInstall && !standalone,
    installed: standalone,
    ios,
    updateReady: !!waiting,
    offline: !navigator.onLine,
  };
}

const SERVER: PwaState = { canInstall: false, installed: false, ios: false, updateReady: false, offline: false };
let snapshot: PwaState = SERVER;

function subscribe(cb: () => void) {
  if (!listeners.size) {
    snapshot = read();
    for (const e of ["medcycle:pwa", "online", "offline"]) window.addEventListener(e, emit);
  }
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
    if (!listeners.size) for (const e of ["medcycle:pwa", "online", "offline"]) window.removeEventListener(e, emit);
  };
}

/** Install / update / offline state for the UI. */
export function usePwa() {
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => SERVER,
  );
}

/** Shows the browser's install dialog. Returns true if the user installed. */
export async function installApp() {
  const e = window.__medcycleInstall;
  if (!e) return false;
  await e.prompt();
  const { outcome } = await e.userChoice;
  window.__medcycleInstall = undefined;
  emit();
  return outcome === "accepted";
}

/** Switches to the new version that has been downloaded, then reloads. */
export function applyUpdate() {
  if (!waiting) return;
  navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
  waiting.postMessage("SKIP_WAITING");
}

/**
 * Registers the service worker (production builds only: in development it would cache files that keep changing).
 */
export async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  if (process.env.NODE_ENV !== "production") {
    // A worker left over from a production run on this address would serve stale files in development.
    for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    return;
  }
  const hadController = !!navigator.serviceWorker.controller;
  const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  const track = (w: ServiceWorker | null) => {
    if (!w) return;
    const check = () => {
      // The first install isn't an "update": only offer one when an older version is running.
      if (w.state === "installed" && hadController) {
        waiting = w;
        emit();
      }
    };
    check();
    w.addEventListener("statechange", check);
  };
  track(reg.waiting);
  reg.addEventListener("updatefound", () => track(reg.installing));
  // Look for a new version when the app comes back to the front.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") reg.update().catch(() => {});
  });
}

/** A notification that also works on Android, where `new Notification()` is not allowed. */
export async function notify(title: string, options: NotificationOptions & { url?: string }) {
  const { url, ...rest } = options;
  const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
  if (reg)
    return reg.showNotification(title, { icon: "/icon-192.png", badge: "/icon-192.png", ...rest, data: { url } });
  new Notification(title, rest);
}
