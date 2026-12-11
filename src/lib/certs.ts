import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { findDoctor, mask } from "./doctors";
import { generate, getGemini } from "./gemini";
import { sendEmail, sendWhatsApp } from "./notify";
import type { CertRequest } from "./types";
import { formatDate } from "./utils";

/**
 * Medical certificate workflow. The AI only words the facts the student gave; the doctor
 * reviews, edits, sets the diagnosis and dates, and approves. Only approved certificates are valid.
 */

const days = (from: string, to: string) =>
  Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86_400_000) + 1;

/** Plain wording used when the AI is unavailable (busy or out of quota). */
export function templateDraft(
  c: Pick<CertRequest, "student" | "complaint" | "since" | "consultation" | "restFrom" | "restTo" | "purpose">,
) {
  const n = days(c.restFrom, c.restTo);
  return [
    `This is to certify that ${c.student.name}${c.student.usn ? ` (USN ${c.student.usn})` : ""}${c.student.course ? `, a student of ${c.student.course}` : ""}${c.student.college ? `, ${c.student.college}` : ""}, was examined by me on ${formatDate(c.consultation.date)}${c.consultation.mode === "teleconsultation" ? " by teleconsultation" : ""}.`,
    `The student reported ${c.complaint.trim().replace(/\.$/, "")}${c.since ? ` since ${formatDate(c.since)}` : ""} and is suffering from [diagnosis to be confirmed by the doctor].`,
    `In my opinion, the student was/is unfit to attend classes and is advised rest for ${n} day${n === 1 ? "" : "s"}, from ${formatDate(c.restFrom)} to ${formatDate(c.restTo)}.`,
    `This certificate is issued at the student's request for the purpose of ${c.purpose.toLowerCase()}.`,
  ].join("\n\n");
}

/** The student's leave application for the "leave" route: written by the student, backed by the prescription. */
export function leaveLetter(
  c: Pick<CertRequest, "student" | "complaint" | "restFrom" | "restTo" | "purpose" | "addressedTo">,
  rx: { doctorName?: string; clinic?: string; date?: string },
) {
  const n = days(c.restFrom, c.restTo);
  return [
    `To ${c.addressedTo},`,
    `Subject: ${c.purpose} on medical grounds, ${formatDate(c.restFrom)} to ${formatDate(c.restTo)}`,
    `Respected Sir/Madam,`,
    `I, ${c.student.name}${c.student.usn ? ` (USN ${c.student.usn})` : ""}${c.student.course ? `, ${c.student.course}` : ""}, was unwell with ${c.complaint.trim().replace(/\.$/, "")} and was treated by ${rx.doctorName ?? "a doctor"}${rx.clinic ? `, ${rx.clinic}` : ""}${rx.date ? ` on ${formatDate(rx.date)}` : ""}. On medical advice, I ${c.restTo < new Date().toISOString().slice(0, 10) ? "was" : "am"} unable to attend from ${formatDate(c.restFrom)} to ${formatDate(c.restTo)} (${n} day${n === 1 ? "" : "s"}).`,
    `I request you to kindly grant me leave for this period. The doctor's prescription is attached.`,
    `Yours faithfully,\n${c.student.name}`,
  ].join("\n\n");
}

export async function draftCertificate(
  c: Parameters<typeof templateDraft>[0],
): Promise<{ text: string; by: "ai" | "template" }> {
  const ai = getGemini();
  if (!ai) return { text: templateDraft(c), by: "template" };
  try {
    const res = await generate(
      ai,
      {
        contents: `Draft the body of a formal Indian medical (sickness) certificate for a college student, to be reviewed and signed by a registered doctor.
Use ONLY these facts. Do not invent symptoms, findings, tests or a diagnosis. Where the diagnosis goes, write exactly "[diagnosis to be confirmed by the doctor]".
- Student: ${c.student.name}${c.student.usn ? `, USN ${c.student.usn}` : ""}${c.student.course ? `, ${c.student.course}` : ""}${c.student.college ? `, ${c.student.college}` : ""}
- Seen: ${c.consultation.mode === "teleconsultation" ? "by teleconsultation" : "in person"} on ${formatDate(c.consultation.date)}
- Complaint as reported by the student: ${c.complaint.slice(0, 300)}${c.since ? ` (since ${formatDate(c.since)})` : ""}
- Rest requested: ${formatDate(c.restFrom)} to ${formatDate(c.restTo)} (${days(c.restFrom, c.restTo)} days)
- Purpose: ${c.purpose}
Write 3 to 4 short paragraphs in the first person as the doctor ("This is to certify that…"), formal and plain. No heading, no signature block, no placeholders other than the diagnosis one.`,
        config: { temperature: 0.2 },
      },
      15_000,
    );
    const text = res.text?.trim();
    if (text && text.length > 80) return { text, by: "ai" };
  } catch {
    // Fall through to the template: the doctor reviews the wording either way.
  }
  return { text: templateDraft(c), by: "template" };
}

/** Fingerprint of everything the doctor approved; any later change gives a different value. */
export function fingerprint(c: CertRequest) {
  const content = JSON.stringify({
    code: c.code,
    student: c.student,
    final: c.final,
    doctor: c.doctor,
    decidedAt: c.decidedAt,
    // Older requests had no route or prescription; leaving these out keeps their fingerprints unchanged.
    ...(c.route && { route: c.route }),
    ...(c.rx && { rx: { imageHash: c.rx.imageHash, checks: c.rx.checks.map((x) => [x.id, x.ok]) } }),
  });
  return createHash("sha256").update(content).digest("hex");
}

/** What the student's device may see: no review-link hash, and the doctor's contacts masked. */
export function forStudent(c: CertRequest): CertRequest {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { reviewTokenHash, ...rest } = c;
  return {
    ...rest,
    deliveries: c.deliveries?.map((d) => (d.kind === "to-doctor" ? { ...d, to: mask(d.to) } : d)),
    ...(c.rx && {
      rx: {
        ...c.rx,
        reading: {
          ...c.rx.reading,
          email: c.rx.reading.email && mask(c.rx.reading.email),
          phone: c.rx.reading.phone && mask(c.rx.reading.phone),
        },
      },
    }),
  };
}

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Public address of the app, for links in messages. Set PUBLIC_URL so phones can open them. */
export function publicOrigin(req: Request) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, "");
  const h = req.headers;
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
}

const REVIEW_DAYS = 7;

/**
 * Create a fresh one-time review link and send it to the doctor by email and/or WhatsApp.
 * Mutates the request (token hash, expiry, deliveries, history); the caller saves it.
 */
/** Who reviews a request: a health-centre doctor from the list, or the doctor printed on the prescription. */
export async function reviewerFor(c: CertRequest) {
  if (c.route === "rx-doctor") {
    const r = c.rx?.reading;
    if (!r?.doctorName || !(r.email || r.phone)) return undefined;
    return {
      name: r.doctorName,
      reg: r.reg ?? "",
      clinic: r.clinic ?? "",
      email: r.email,
      whatsapp: r.phone,
      fromPrescription: true,
    };
  }
  const d = c.doctorId ? await findDoctor(c.doctorId) : undefined;
  return d && { ...d, fromPrescription: false };
}

export async function sendToDoctor(c: CertRequest, origin: string) {
  const doctor = await reviewerFor(c);
  if (!doctor)
    return {
      sent: false,
      error:
        c.route === "rx-doctor"
          ? "The prescription has no contact for the doctor."
          : "That doctor is no longer on the health centre's list.",
    };
  const token = randomBytes(24).toString("base64url");
  c.reviewTokenHash = hashToken(token);
  c.reviewExpires = Date.now() + REVIEW_DAYS * 86_400_000;
  const link = `${origin}/review/${token}`;
  const period = `${formatDate(c.restFrom)} to ${formatDate(c.restTo)}`;
  const text = `Medical certificate request ${c.code}

${c.student.name}${c.student.usn ? ` (${c.student.usn})` : ""} has asked you for a medical certificate.
Reported: ${c.complaint}
Seen: ${c.consultation.mode === "teleconsultation" ? "teleconsultation" : "in person"}, ${formatDate(c.consultation.date)}
Rest requested: ${period}${doctor.fromPrescription ? `\nBased on your prescription${c.rx?.reading.date ? ` dated ${formatDate(c.rx.reading.date)}` : ""} (shown on the review page). Your contact was taken from it. If it isn't your prescription, please decline.` : ""}

Review, edit and approve or decline (no login needed, link valid ${REVIEW_DAYS} days):
${link}

Please approve only if you have assessed the student. Do not forward this link: anyone with it can sign as you.
— MedCycle${doctor.fromPrescription ? "" : `, ${doctor.clinic || "Campus Health Centre"}`}`;

  const jobs = [];
  if (doctor.email) jobs.push(sendEmail(doctor.email, `Certificate request: ${c.student.name}, ${period}`, text));
  if (doctor.whatsapp) jobs.push(sendWhatsApp(doctor.whatsapp, text));
  const results = await Promise.all(jobs);
  c.deliveries = [...(c.deliveries ?? []), ...results.map((r) => ({ ...r, kind: "to-doctor" as const }))];
  const ok = results.filter((r) => r.ok);
  c.history.push({
    at: Date.now(),
    by: "system",
    action: ok.length
      ? `Sent to ${doctor.name} by ${ok.map((r) => r.channel).join(" and ")}`
      : `Couldn't reach ${doctor.name}`,
  });
  if (!ok.length) console.warn(`[certs] could not message ${doctor.name}; review link for ${c.code}: ${link}`);
  return { sent: ok.length > 0, error: ok.length ? undefined : results.map((r) => r.error).join(" ") };
}

/** Send the signed certificate (or the doctor's decision) back to the student, if they left a contact. */
export async function notifyStudent(c: CertRequest, origin: string) {
  const to = c.studentContact;
  if (!to?.email && !to?.whatsapp) return;
  const approved = c.status === "approved";
  const link = `${origin}/certificate/${c.id}`;
  const text = approved
    ? `Your medical certificate ${c.code} has been signed by ${c.doctor?.name}.\n\nOpen, download and submit it here:\n${link}\n\nYour college can verify it at ${origin}/verify/${c.code}`
    : `Your medical certificate request ${c.code} was not approved.\nReason: ${c.rejectReason}\n\nDetails: ${link}`;
  const jobs = [];
  if (to.email)
    jobs.push(
      sendEmail(
        to.email,
        approved ? `Your medical certificate ${c.code} is signed` : `Certificate request ${c.code} not approved`,
        text,
      ),
    );
  if (to.whatsapp) jobs.push(sendWhatsApp(to.whatsapp, text));
  const results = await Promise.all(jobs);
  c.deliveries = [...(c.deliveries ?? []), ...results.map((r) => ({ ...r, kind: "to-student" as const }))];
}
