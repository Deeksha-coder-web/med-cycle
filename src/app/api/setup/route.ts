import { listDoctors } from "@/lib/doctors";
import { doctorAllowed } from "@/lib/db";
import { emailConfigured, sendEmail, whatsappConfigured } from "@/lib/notify";

/**
 * What the certificate workflow still needs, as yes/no only (never the values),
 * plus a test email to the sender's own inbox. Doctor console only.
 */
async function status() {
  const doctors = await listDoctors();
  const url = process.env.PUBLIC_URL ?? "";
  return {
    email: emailConfigured(),
    whatsapp: whatsappConfigured(),
    publicUrl: Boolean(url),
    publicUrlLocalOnly: !url || /localhost|127\.0\.0\.1/.test(url),
    doctors: doctors.length,
    doctorPin: Boolean(process.env.DOCTOR_PIN),
  };
}

export async function GET(req: Request) {
  if (!doctorAllowed(req)) return Response.json({ error: "PIN needed" }, { status: 401 });
  return Response.json(await status());
}

export async function POST(req: Request) {
  if (!doctorAllowed(req)) return Response.json({ error: "PIN needed" }, { status: 401 });
  const to = process.env.SMTP_USER ?? "";
  const r = await sendEmail(
    to,
    "MedCycle test email",
    "This is a test from MedCycle. If you can read it, certificate requests will reach doctors by email.",
  );
  return Response.json({ ok: r.ok, error: r.error }, { status: r.ok ? 200 : 502 });
}
