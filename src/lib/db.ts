import "server-only";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { BoxState, CertRequest, Pickup, ReturnPass, TreatmentBatch } from "./types";

/**
 * Shared campus data (boxes, return passes, pickups, treatment batches) in a JSON file.
 * Suitable for a single server. For real use, swap this for a database
 * (e.g. Postgres/Supabase). Health data never comes here — it stays on the phone.
 */
export interface Db {
  boxes: BoxState[];
  passes: ReturnPass[];
  pickups: Pickup[];
  batches: TreatmentBatch[];
  /** Medical certificate requests (student → doctor → student). */
  certs: CertRequest[];
}

const FILE = path.join(process.cwd(), ".data", "medcycle-db.json");
const g = globalThis as unknown as { __db?: Db; __dbLock?: Promise<unknown> };

async function load(): Promise<Db> {
  if (g.__db) {
    g.__db.certs ??= []; // databases created before certificates existed
    return g.__db;
  }
  try {
    g.__db = JSON.parse(await readFile(FILE, "utf8")) as Db;
    g.__db.certs ??= [];
  } catch {
    g.__db = { boxes: [], passes: [], pickups: [], batches: [], certs: [] };
  }
  return g.__db;
}

async function save(db: Db) {
  await mkdir(path.dirname(FILE), { recursive: true });
  const tmp = FILE + ".tmp";
  await writeFile(tmp, JSON.stringify(db));
  await rename(tmp, FILE);
}

/** Read-only access. */
export async function readDb(): Promise<Db> {
  await g.__dbLock;
  return load();
}

/** Serialised read-modify-write, so two requests can't clobber each other. */
export async function updateDb<T>(fn: (db: Db) => T | Promise<T>): Promise<T> {
  const run = async () => {
    const db = await load();
    const result = await fn(db);
    await save(db);
    return result;
  };
  const next = (g.__dbLock ?? Promise.resolve()).then(run, run);
  g.__dbLock = next.catch(() => {});
  return next;
}

export function shortCode(prefix: string) {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `${prefix}-${s}`;
}

/** Staff actions are protected by STAFF_PIN when it's set (open to anyone otherwise). */
export function staffAllowed(req: Request) {
  const pin = process.env.STAFF_PIN;
  return !pin || req.headers.get("x-staff-pin") === pin;
}

/** Doctor actions (approving certificates) are protected by DOCTOR_PIN when it's set. */
export function doctorAllowed(req: Request) {
  const pin = process.env.DOCTOR_PIN;
  return !pin || req.headers.get("x-doctor-pin") === pin;
}
