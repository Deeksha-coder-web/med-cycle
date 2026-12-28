import "server-only";
import { readFileSync } from "fs";
import path from "path";
import { bannedMatch, nsqMatch, type BannedRow, type CdscoResult, type NsqRow } from "./cdscomatch";

interface Data<R> {
  meta: { source: string; count: number; months?: string[]; asOf?: string; fetched?: string };
  rows: R[];
}

const g = globalThis as unknown as { __cdsco?: { banned: Data<BannedRow>; nsq: Data<NsqRow> } };

function load() {
  if (!g.__cdsco) {
    const read = (f: string) => JSON.parse(readFileSync(path.join(process.cwd(), "data", f), "utf8"));
    g.__cdsco = { banned: read("cdsco-banned-fdc.json"), nsq: read("cdsco-nsq.json") };
  }
  return g.__cdsco;
}

/** What the student sees under "Checked against": the period and size of each list. */
export function cdscoCoverage() {
  const { banned, nsq } = load();
  const months = nsq.meta.months ?? [];
  const order = (m: string) => {
    const [mon, y] = m.split("-");
    return Number(y) * 12 + "JANFEBMARAPRMAYJUNJULAUGSEPOCTNOVDEC".indexOf(mon.slice(0, 3)) / 3;
  };
  const sorted = [...months].sort((a, b) => order(a) - order(b));
  return {
    bannedCount: banned.meta.count,
    bannedAsOf: banned.meta.asOf,
    alertCount: nsq.meta.count,
    alertsFrom: sorted[0],
    alertsTo: sorted[sorted.length - 1],
  };
}

export function cdscoCheck(med: {
  name: string;
  batch?: string;
  form?: string;
  ingredients: string[];
  mg?: number[];
}): CdscoResult {
  const { banned, nsq } = load();
  return { banned: bannedMatch(med.ingredients, banned.rows, med), ...nsqMatch(med, nsq.rows) };
}
