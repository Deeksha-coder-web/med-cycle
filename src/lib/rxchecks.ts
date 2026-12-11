import type { CertRoute, RxCheck, RxReading } from "./types";
import { formatDate } from "./utils";

/** How many days before the leave starts the prescription may be dated (illness often starts before the visit). */
export const RX_DAYS_BEFORE = 7;

const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/\b(mr|ms|mrs|miss|master|kumari|km|smt|shri)\b\.?/g, " ")
    .replace(/[^a-z\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1);

/**
 * Does the patient name on the prescription belong to this student? Handwriting and initials vary
 * ("Asha R K" vs "Asha Rao"), so the first name must match and no other word may conflict.
 */
export function sameName(onRx: string | undefined, student: string) {
  if (!onRx) return false;
  const a = words(onRx);
  const b = words(student);
  if (!a.length || !b.length) return false;
  const close = (x: string, y: string) =>
    x === y || (x.length >= 4 && y.length >= 4 && (x.startsWith(y.slice(0, 4)) || y.startsWith(x.slice(0, 4))));
  return a.some((x) => close(x, b[0])) || b.some((y) => close(y, a[0]));
}

const dayDiff = (a: string, b: string) => Math.round((new Date(a).getTime() - new Date(b).getTime()) / 86_400_000);

/** MedCycle's checks on a prescription before it can back a request. Pure, so the form and the server agree. */
export function rxChecks(
  r: RxReading,
  o: { route: CertRoute; studentName: string; restFrom: string; restTo: string; today: string; reused?: string },
): RxCheck[] {
  const leave = o.route === "leave";
  const out: RxCheck[] = [
    {
      id: "prescription",
      ok: r.isPrescription,
      required: true,
      text: r.isPrescription ? "It's a doctor's prescription" : "This doesn't look like a prescription",
    },
    {
      id: "name",
      ok: sameName(r.patientName, o.studentName),
      required: true,
      text: !r.patientName
        ? "No patient name could be read"
        : sameName(r.patientName, o.studentName)
          ? `Patient name matches you (“${r.patientName}”)`
          : `Patient name “${r.patientName}” doesn't match your profile name`,
    },
  ];
  if (!r.date || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) {
    out.push({ id: "date", ok: false, required: leave, text: "No date could be read" });
  } else if (r.date > o.today) {
    out.push({ id: "date", ok: false, required: true, text: `Dated in the future (${formatDate(r.date)})` });
  } else {
    const before = dayDiff(o.restFrom, r.date);
    const ok = before <= RX_DAYS_BEFORE && r.date <= o.restTo;
    out.push({
      id: "date",
      ok,
      required: leave,
      text: ok
        ? `Dated ${formatDate(r.date)}, within your leave dates`
        : `Dated ${formatDate(r.date)}: must be no more than ${RX_DAYS_BEFORE} days before the leave starts, and not after it ends`,
    });
  }
  out.push({
    id: "doctor",
    ok: Boolean(r.doctorName),
    required: true,
    text: r.doctorName ? `Doctor: ${r.doctorName}${r.clinic ? `, ${r.clinic}` : ""}` : "No doctor's name could be read",
  });
  out.push({
    id: "reg",
    ok: Boolean(r.reg),
    required: false,
    text: r.reg ? `Registration number printed: ${r.reg}` : "No registration number printed",
  });
  if (o.route === "rx-doctor") {
    const c = r.email || r.phone;
    out.push({
      id: "contact",
      ok: Boolean(c),
      required: true,
      text: c
        ? "The doctor's contact is printed on it"
        : "No email or phone number printed, so the doctor can't be reached",
    });
  }
  if (o.reused) out.push({ id: "unused", ok: false, required: true, text: o.reused });
  return out;
}

export const blocking = (checks: RxCheck[]) => checks.filter((c) => c.required && !c.ok);
