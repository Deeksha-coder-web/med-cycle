import {
  draftCertificate,
  fingerprint,
  forStudent,
  hashToken,
  leaveLetter,
  notifyStudent,
  publicOrigin,
  reviewerFor,
  sendToDoctor,
} from "@/lib/certs";
import { doctorAllowed, readDb, shortCode, updateDb } from "@/lib/db";
import { findDoctor, listDoctors, publicDoctor } from "@/lib/doctors";
import { emailConfigured, whatsappConfigured } from "@/lib/notify";
import { parseImage, readRx, rxImageUrl, saveRxImage } from "@/lib/rxcert";
import { blocking, rxChecks } from "@/lib/rxchecks";
import { errorMessage } from "@/lib/gemini";
import type { CertRequest, CertRoute } from "@/lib/types";
import { isoDate, uid } from "@/lib/utils";
import { mask } from "@/lib/doctors";

const bad = (error: string, status = 400) => Response.json({ error }, { status });
const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const RESEND_GAP = 10 * 60_000;
const ROUTES: CertRoute[] = ["health-centre", "rx-doctor", "leave"];

/** A prescription can back only one request at a time: not another student's, and not two overlapping leaves. */
async function reusedBy(hash: string, userId: string, restFrom: string, restTo: string) {
  const other = (await readDb()).certs.find(
    (c) =>
      c.rx?.imageHash === hash &&
      (c.status === "pending" || c.status === "approved") &&
      (c.userId !== userId || (c.restFrom <= restTo && restFrom <= c.restTo)),
  );
  if (!other) return undefined;
  return other.userId !== userId
    ? "This prescription was already used by another student"
    : `You already used this prescription for ${other.code}`;
}

/** Find the request a doctor's review link belongs to. */
async function byToken(token: unknown) {
  if (typeof token !== "string" || token.length < 20) return null;
  const hash = hashToken(token);
  return (await readDb()).certs.find((c) => c.reviewTokenHash === hash) ?? null;
}

/**
 * GET ?doctors=1        → the health centre's doctors (names only) and which channels work
 * GET ?review=<token>   → the request behind a doctor's review link
 * GET ?userId=…         → a student's own requests
 * GET ?role=doctor      → everything, for the PIN-protected health-centre console
 */
export async function GET(req: Request) {
  const url = new URL(req.url);

  if (url.searchParams.get("doctors")) {
    return Response.json({
      doctors: (await listDoctors()).map(publicDoctor),
      email: emailConfigured(),
      whatsapp: whatsappConfigured(),
    });
  }

  const token = url.searchParams.get("review");
  if (token) {
    const c = await byToken(token);
    if (!c) return bad("This link is not valid. It has either been used already or replaced by a newer one.", 404);
    if (Date.now() > (c.reviewExpires ?? 0))
      return bad("This link has expired. Ask the student to resend the request.", 410);
    const doctor = await reviewerFor(c);
    return Response.json({
      cert: forStudent(c),
      doctor: doctor && {
        name: doctor.name,
        reg: doctor.reg,
        clinic: doctor.clinic,
        fromPrescription: doctor.fromPrescription,
      },
      rxImage: await rxImageUrl(c.rx?.imageFile),
    });
  }

  const db = await readDb();
  if (url.searchParams.get("role") === "doctor") {
    if (!doctorAllowed(req)) return bad("Doctor PIN required.", 401);
    const certs = [...db.certs]
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 100)
      .map(forStudent);
    return Response.json({ certs, pinRequired: Boolean(process.env.DOCTOR_PIN) });
  }
  const userId = url.searchParams.get("userId");
  if (!userId) return bad("userId missing.");
  return Response.json({
    certs: db.certs
      .filter((c) => c.userId === userId)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(forStudent),
  });
}

type Final = NonNullable<CertRequest["final"]>;
type Body =
  | {
      action: "request";
      userId: string;
      route?: CertRoute;
      /** Health-centre route only. */
      doctorId?: string;
      /** Prescription photo (data URL) for the rx-doctor and leave routes. */
      image?: string;
      student: CertRequest["student"];
      studentContact?: CertRequest["studentContact"];
      complaint: string;
      since?: string;
      consultation: CertRequest["consultation"];
      restFrom: string;
      restTo: string;
      addressedTo: string;
      purpose: string;
    }
  | { action: "withdraw" | "submitted" | "resend"; userId: string; id: string }
  | { action: "rx-read"; userId: string; image: string; restFrom?: string; restTo?: string }
  // From the doctor's review link (token) or the PIN-protected console (id + doctor details).
  | { action: "approve"; token?: string; id?: string; doctor?: CertRequest["doctor"]; final: Final; attested: boolean }
  | { action: "reject"; token?: string; id?: string; doctor?: CertRequest["doctor"]; reason: string };

function checkFinal(final: Final | undefined, attested: boolean) {
  if (!attested) return "Confirm that you have assessed the student.";
  if (!final?.body?.trim() || !final.diagnosis?.trim()) return "Add the diagnosis and check the wording.";
  if (final.body.includes("[diagnosis to be confirmed")) return "Replace the diagnosis placeholder in the wording.";
  if (!isDate(final.restFrom) || !isDate(final.restTo) || final.restTo < final.restFrom) return "Check the rest dates.";
  return null;
}

export async function POST(req: Request) {
  const b = (await req.json()) as Body;
  const origin = publicOrigin(req);

  if (b.action === "rx-read") {
    const img = parseImage(b.image);
    if (!img) return bad("Send a photo of the prescription (JPEG or PNG, under 6 MB).");
    try {
      const { reading, model } = await readRx(img);
      const reused =
        isDate(b.restFrom) && isDate(b.restTo) ? await reusedBy(img.hash, b.userId, b.restFrom, b.restTo) : undefined;
      return Response.json({
        reading: {
          ...reading,
          email: reading.email && mask(reading.email),
          phone: reading.phone && mask(reading.phone),
        },
        model,
        reused,
      });
    } catch (err) {
      return bad(
        err instanceof Error && err.message.startsWith("The AI")
          ? err.message
          : `Couldn't read the prescription: ${errorMessage(err)}`,
        502,
      );
    }
  }

  if (b.action === "request") {
    const route: CertRoute = ROUTES.includes(b.route as CertRoute) ? (b.route as CertRoute) : "health-centre";
    if (!b.userId || !b.student?.name?.trim()) return bad("Add your name in your Health profile first.");
    if (!b.complaint?.trim()) return bad("Describe what you were unwell with.");
    if (!isDate(b.restFrom) || !isDate(b.restTo) || b.restTo < b.restFrom) return bad("Check the rest dates.");

    const doctor = route === "health-centre" && b.doctorId ? await findDoctor(b.doctorId) : undefined;
    if (route === "health-centre" && !doctor) return bad("Choose a doctor from the health centre's list.");

    // The prescription routes: read the photo here (never trust what the browser says it contains) and run the checks.
    let rx: CertRequest["rx"];
    const certId = uid();
    if (route !== "health-centre") {
      const img = parseImage(b.image);
      if (!img) return bad("Attach a photo of the prescription.");
      let read;
      try {
        read = await readRx(img);
      } catch (err) {
        return bad(`Couldn't read the prescription: ${errorMessage(err)}`, 502);
      }
      const checks = rxChecks(read.reading, {
        route,
        studentName: b.student.name,
        restFrom: b.restFrom,
        restTo: b.restTo,
        today: isoDate(),
        reused: await reusedBy(img.hash, b.userId, b.restFrom, b.restTo),
      });
      const failed = blocking(checks);
      if (failed.length) return bad(`The prescription can't be used: ${failed.map((c) => c.text).join("; ")}.`);
      rx = {
        reading: read.reading,
        checks,
        imageHash: img.hash,
        imageFile: await saveRxImage(certId, img),
        model: read.model,
      };
      if (route === "leave" || !isDate(b.consultation?.date))
        b.consultation = { mode: "in-person", date: read.reading.date ?? b.restFrom };
    }
    if (!isDate(b.consultation?.date)) return bad("Add the date you saw the doctor.");
    const facts = {
      student: {
        name: b.student.name.trim().slice(0, 80),
        usn: b.student.usn?.slice(0, 20),
        course: b.student.course?.slice(0, 80),
        college: b.student.college?.slice(0, 120),
      },
      complaint: b.complaint.trim().slice(0, 400),
      since: isDate(b.since) ? b.since : undefined,
      consultation: {
        mode: b.consultation.mode === "teleconsultation" ? ("teleconsultation" as const) : ("in-person" as const),
        date: b.consultation.date,
      },
      restFrom: b.restFrom,
      restTo: b.restTo,
      purpose: (b.purpose || "Leave from classes").slice(0, 80),
    };
    const now = Date.now();
    const addressedTo = (b.addressedTo || "The Proctor").slice(0, 80);
    const studentContact = {
      email: b.studentContact?.email?.trim().slice(0, 120) || undefined,
      whatsapp: b.studentContact?.whatsapp?.replace(/[\s-]/g, "").slice(0, 16) || undefined,
    };

    if (route === "leave") {
      // Issued straight away: no doctor signs, MedCycle's checks on the prescription back it.
      const letter = leaveLetter({ ...facts, addressedTo }, rx!.reading);
      const cert: CertRequest = {
        id: certId,
        code: shortCode("LV"),
        userId: b.userId,
        ...facts,
        addressedTo,
        draft: letter,
        draftedBy: "template",
        final: { body: letter, diagnosis: rx!.reading.diagnosis ?? "", restFrom: facts.restFrom, restTo: facts.restTo },
        status: "approved",
        createdAt: now,
        decidedAt: now,
        route,
        rx,
        studentContact,
        history: [
          { at: now, by: "student", action: "Applied for leave with a prescription" },
          {
            at: now,
            by: "system",
            action: `Prescription checked (${rx!.checks.filter((c) => c.ok).length}/${rx!.checks.length} checks passed) and leave application issued`,
          },
        ],
      };
      cert.fingerprint = fingerprint(cert);
      await updateDb((db) => void db.certs.push(cert));
      return Response.json({ cert: forStudent(cert), issued: true });
    }

    const draft = await draftCertificate(facts);
    const reviewer =
      route === "rx-doctor" ? { id: undefined, name: rx!.reading.doctorName! } : { id: doctor!.id, name: doctor!.name };
    const cert: CertRequest = {
      id: certId,
      code: shortCode("MC"),
      userId: b.userId,
      ...facts,
      addressedTo,
      draft: draft.text,
      draftedBy: draft.by,
      status: "pending",
      createdAt: now,
      doctorId: reviewer.id,
      doctorName: reviewer.name,
      route,
      rx,
      studentContact,
      history: [
        {
          at: now,
          by: "student",
          action: `Requested a certificate from ${reviewer.name}${route === "rx-doctor" ? " (contact from their prescription)" : ""}`,
        },
        {
          at: now,
          by: "ai",
          action: draft.by === "ai" ? "Drafted the wording" : "AI unavailable: standard wording used",
        },
      ],
    };
    const sent = await sendToDoctor(cert, origin);
    await updateDb((db) => void db.certs.push(cert));
    return Response.json({ cert: forStudent(cert), sent: sent.sent, sendError: sent.error });
  }

  if (b.action === "resend") {
    const c = (await readDb()).certs.find((x) => x.id === b.id && x.userId === b.userId);
    if (!c || c.status !== "pending") return bad("Request not found.", 404);
    const last = Math.max(0, ...(c.deliveries ?? []).filter((d) => d.kind === "to-doctor" && d.ok).map((d) => d.at));
    if (Date.now() - last < RESEND_GAP)
      return bad("Sent recently. You can resend 10 minutes after the last message.", 429);
    const copy = structuredClone(c);
    const sent = await sendToDoctor(copy, origin); // replaces the review link; the old one stops working
    const saved = await updateDb((db) => {
      const cur = db.certs.find((x) => x.id === c.id);
      if (!cur || cur.status !== "pending") return null;
      Object.assign(cur, {
        reviewTokenHash: copy.reviewTokenHash,
        reviewExpires: copy.reviewExpires,
        deliveries: copy.deliveries,
        history: copy.history,
      });
      return cur;
    });
    return saved
      ? Response.json({ cert: forStudent(saved), sent: sent.sent, sendError: sent.error })
      : bad("Request not found.", 404);
  }

  if (b.action === "withdraw" || b.action === "submitted") {
    const cert = await updateDb((db) => {
      const c = db.certs.find((x) => x.id === b.id && x.userId === b.userId);
      if (!c) return null;
      if (b.action === "withdraw" && c.status === "pending") {
        c.status = "withdrawn";
        c.reviewTokenHash = undefined;
        c.history.push({ at: Date.now(), by: "student", action: "Withdrew the request" });
      }
      if (b.action === "submitted" && c.status === "approved") {
        c.submittedAt = Date.now();
        c.history.push({ at: c.submittedAt, by: "student", action: `Submitted to ${c.addressedTo}` });
      }
      return c;
    });
    return cert ? Response.json({ cert: forStudent(cert) }) : bad("Request not found.", 404);
  }

  if (b.action !== "approve" && b.action !== "reject") return bad("Unknown action.");

  // Who is deciding: the doctor holding the review link, or the PIN-protected console.
  let target: CertRequest | null = null;
  let doctor: CertRequest["doctor"];
  if (b.token) {
    target = await byToken(b.token);
    if (!target) return bad("This link is not valid.", 404);
    if (Date.now() > (target.reviewExpires ?? 0)) return bad("This link has expired.", 410);
    const d = await reviewerFor(target);
    if (!d) return bad("This doctor is no longer on the health centre's list.", 403);
    doctor = { name: d.name, reg: d.reg, clinic: d.clinic };
    // A doctor reached through their prescription confirms their own name and registration number.
    if (d.fromPrescription && b.action === "approve") {
      doctor = {
        name: (b.doctor?.name || d.name).trim().slice(0, 80),
        reg: (b.doctor?.reg ?? "").trim().slice(0, 40),
        clinic: (b.doctor?.clinic || d.clinic).trim().slice(0, 120),
      };
      if (!doctor.name || !doctor.reg) return bad("Add your name and registration number.");
    }
  } else {
    if (!doctorAllowed(req)) return bad("Doctor PIN required.", 401);
    target = (await readDb()).certs.find((x) => x.id === b.id) ?? null;
    doctor = b.doctor && {
      name: (b.doctor.name ?? "").trim().slice(0, 80),
      reg: (b.doctor.reg ?? "").trim().slice(0, 40),
      clinic: (b.doctor.clinic ?? "").trim().slice(0, 120),
    };
    if (b.action === "approve" && (!doctor?.name || !doctor.reg)) return bad("Add your name and registration number.");
  }
  if (!target) return bad("Request not found.", 404);

  if (b.action === "approve") {
    const problem = checkFinal(b.final, b.attested);
    if (problem) return bad(problem);
  } else if (!b.reason?.trim()) return bad("Give the student a reason.");

  const cert = await updateDb((db) => {
    const c = db.certs.find((x) => x.id === target!.id);
    if (!c || c.status !== "pending") return null;
    c.decidedAt = Date.now();
    c.reviewTokenHash = undefined; // the link works once
    if (b.action === "approve") {
      c.status = "approved";
      c.doctor = doctor;
      c.final = {
        body: b.final.body.trim().slice(0, 3000),
        diagnosis: b.final.diagnosis.trim().slice(0, 200),
        restFrom: b.final.restFrom,
        restTo: b.final.restTo,
        remarks: b.final.remarks?.trim().slice(0, 300) || undefined,
      };
      c.fingerprint = fingerprint(c);
      c.history.push({
        at: c.decidedAt,
        by: "doctor",
        action: `Approved and signed by ${doctor!.name}${b.token ? " from the link sent to them" : ""}`,
      });
    } else {
      c.status = "rejected";
      c.rejectReason = b.reason.trim().slice(0, 300);
      c.history.push({
        at: c.decidedAt,
        by: "doctor",
        action: `Not approved${doctor?.name ? ` by ${doctor.name}` : ""}`,
      });
    }
    return structuredClone(c);
  });
  if (!cert) return bad("This request is no longer waiting for a decision.", 409);

  // Send the result back to the student, then record the delivery.
  await notifyStudent(cert, origin);
  if (cert.deliveries?.length) {
    await updateDb((db) => {
      const c = db.certs.find((x) => x.id === cert.id);
      if (c) c.deliveries = cert.deliveries;
    });
  }
  return Response.json({ cert: forStudent(cert) });
}
