"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { DisposalLog, Identity, HealthRecord, Medicine, PackData, Profile, Settings } from "./types";

/**
 * Everything the app knows about the student lives in this browser (localStorage).
 * Files (certificates, prescription photos) live in IndexedDB — see files.ts.
 */
const DEFAULTS = {
  medicines: [] as Medicine[],
  records: [] as HealthRecord[],
  disposals: [] as DisposalLog[],
  /** Key "YYYY-MM-DD|medId|HH:MM" → timestamp the dose was taken. */
  doses: {} as Record<string, number>,
  /** Barcode → medicine details learned from earlier scans. */
  barcodes: {} as Record<string, PackData & { form?: string }>,
  profile: {
    name: "",
    college: "",
    studentId: "",
    course: "",
    phone: "",
    bloodGroup: "",
    allergies: "",
    conditions: "",
    emergencyName: "",
    emergencyPhone: "",
    hostel: "",
    room: "",
  } as Profile,
  settings: {
    remindersOn: false,
    shareContextWithAI: false,
    theme: "light",
    textSize: "normal",
    motion: "system",
  } as Settings,
  identity: { userId: "", nickname: "" } as Identity,
};

export type StoreKey = keyof typeof DEFAULTS;
type Value<K extends StoreKey> = (typeof DEFAULTS)[K];

const PREFIX = "medcycle:";
const cache = new Map<StoreKey, unknown>();
const listeners = new Set<() => void>();

function read<K extends StoreKey>(key: K): Value<K> {
  if (cache.has(key)) return cache.get(key) as Value<K>;
  let value: Value<K> = DEFAULTS[key];
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw) {
      const parsed = JSON.parse(raw);
      value = DEFAULTS[key] && !Array.isArray(DEFAULTS[key]) ? { ...DEFAULTS[key], ...parsed } : parsed;
    }
  } catch {
    // Private mode or corrupt data: fall back to defaults.
  }
  cache.set(key, value);
  return value;
}

export function write<K extends StoreKey>(key: K, value: Value<K>) {
  cache.set(key, value);
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage full or unavailable; keep the in-memory value for this session.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key?.startsWith(PREFIX)) {
      cache.delete(e.key.slice(PREFIX.length) as StoreKey);
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useStore<K extends StoreKey>(
  key: K,
): [Value<K>, (next: Value<K> | ((prev: Value<K>) => Value<K>)) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => DEFAULTS[key],
  );
  const set = useCallback(
    (next: Value<K> | ((prev: Value<K>) => Value<K>)) => {
      const resolved = typeof next === "function" ? (next as (p: Value<K>) => Value<K>)(read(key)) : next;
      write(key, resolved);
    },
    [key],
  );
  return [value, set];
}

/** True once the component is running in the browser with real stored data. */
export function useHydrated() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

/** The anonymous device identity, created on first use. */
export function ensureIdentity(): Identity {
  const current = read("identity");
  if (current.userId) return current;
  const profile = read("profile");
  const next: Identity = {
    userId: (typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2)) as string,
    nickname: current.nickname || profile.name.split(" ")[0] || "",
  };
  write("identity", next);
  return next;
}

export function readStore<K extends StoreKey>(key: K): Value<K> {
  return read(key);
}

/** Who is making a return or pickup request (anonymous id plus display name and hostel). */
export function who() {
  const { userId, nickname } = ensureIdentity();
  const profile = readStore("profile");
  return {
    userId,
    nickname: nickname || profile.name.split(" ")[0] || "Student",
    hostel: profile.hostel || "Unassigned",
  };
}
