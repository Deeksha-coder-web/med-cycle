"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Circle, Mail } from "lucide-react";
import { Button, Card } from "@/components/ui";

type Status = {
  email: boolean;
  whatsapp: boolean;
  publicUrl: boolean;
  publicUrlLocalOnly: boolean;
  doctors: number;
  doctorPin: boolean;
};

/** Checklist for sending approval links to doctors, with a test email. Values never leave the server. */
export function MessageSetup({ pin }: { pin: string }) {
  const [s, setS] = useState<Status | null>(null);
  const [test, setTest] = useState<string>("");
  const headers = { "x-doctor-pin": pin };

  useEffect(() => {
    let live = true;
    fetch("/api/setup", { headers: { "x-doctor-pin": pin } })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => live && setS(j));
    return () => {
      live = false;
    };
  }, [pin]);
  if (!s) return null;

  const items: { ok: boolean; label: string; how: string }[] = [
    {
      ok: s.email || s.whatsapp,
      label: "A way to message doctors",
      how: "In .env.local set SMTP_HOST=smtp.gmail.com, SMTP_PORT=465, SMTP_USER (the Gmail address) and SMTP_PASS (a Gmail App Password: Google Account → Security → 2-Step Verification → App passwords). Or the TWILIO_* values for WhatsApp.",
    },
    {
      ok: s.doctors > 0,
      label: `Doctors to send to${s.doctors ? ` (${s.doctors})` : ""}`,
      how: "Copy doctors.example.json to .data/doctors.json and fill in each doctor's name, registration number, and email or WhatsApp.",
    },
    {
      ok: s.publicUrl && !s.publicUrlLocalOnly,
      label: "A link phones can open",
      how: "Set PUBLIC_URL to this laptop's Wi-Fi address (e.g. http://192.168.x.x:3000) for a demo on the same Wi-Fi, or the deployed URL.",
    },
    {
      ok: s.doctorPin,
      label: "This console locked with a PIN",
      how: "Set DOCTOR_PIN in .env.local.",
    },
  ];
  if (items.every((i) => i.ok) && test.startsWith("Sent")) return null;

  async function sendTest() {
    setTest("Sending…");
    const r = await fetch("/api/setup", { method: "POST", headers });
    const j = await r.json().catch(() => ({}));
    setTest(r.ok ? "Sent. Check the sender's inbox." : `Failed: ${j.error ?? "unknown error"}`);
  }

  return (
    <Card className="mb-6">
      <h2 className="mb-1 font-semibold">Sending approval links to doctors</h2>
      <p className="mb-3 text-sm text-slate-600">Restart the app after editing .env.local.</p>
      <ul className="space-y-2">
        {items.map((i) => (
          <li key={i.label} className="flex gap-2 text-sm">
            {i.ok ? (
              <CheckCircle2 size={18} className="mt-px shrink-0 text-teal-700" />
            ) : (
              <Circle size={18} className="mt-px shrink-0 text-slate-400" />
            )}
            <div>
              <p className="font-medium text-slate-900">{i.label}</p>
              {!i.ok && <p className="text-slate-600">{i.how}</p>}
            </div>
          </li>
        ))}
      </ul>
      {s.email && (
        <div className="mt-3 flex items-center gap-3">
          <Button size="sm" variant="secondary" onClick={sendTest}>
            <Mail size={14} /> Send test email
          </Button>
          {test && <span className="text-sm text-slate-600">{test}</span>}
        </div>
      )}
    </Card>
  );
}
