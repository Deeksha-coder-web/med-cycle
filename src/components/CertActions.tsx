"use client";

import { useState } from "react";
import { CheckCircle2, Mail, Printer, Share2 } from "lucide-react";
import { Button } from "./ui";
import { useHydrated, who } from "@/lib/store";

/** Print / share / submit buttons on an approved certificate. Submitting is only offered on the student's own device. */
export function CertActions({
  id,
  userId,
  code,
  verifyUrl,
  addressedTo,
  submitted,
}: {
  id: string;
  userId: string;
  code: string;
  verifyUrl: string;
  addressedTo: string;
  submitted: boolean;
}) {
  const hydrated = useHydrated();
  const mine = hydrated && who().userId === userId;
  const [done, setDone] = useState(submitted);
  const [msg, setMsg] = useState<string | null>(null);

  const text = `Medical certificate ${code}. View and verify it here: ${verifyUrl.replace("/verify/", "/certificate/").replace(code, id)}\nCheck it is genuine: ${verifyUrl}`;

  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: `Medical certificate ${code}`, text });
      else {
        await navigator.clipboard.writeText(text);
        setMsg("Link copied. Paste it into WhatsApp or email.");
      }
    } catch {
      /* cancelled */
    }
  }

  async function markSubmitted() {
    const res = await fetch("/api/certs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "submitted", id, userId }),
    });
    if (res.ok) setDone(true);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant="secondary" onClick={() => window.print()}>
        <Printer size={14} /> Print / save PDF
      </Button>
      <Button size="sm" variant="secondary" onClick={share}>
        <Share2 size={14} /> Share
      </Button>
      <a
        href={`mailto:?subject=${encodeURIComponent(`Medical certificate ${code}`)}&body=${encodeURIComponent(`Dear ${addressedTo.replace(/^The /, "")},\n\nPlease find my medical certificate below.\n\n${text}\n\nRegards`)}`}
        className="inline-flex min-h-9 items-center gap-1.5 border border-slate-900 px-3 text-sm font-medium hover:bg-slate-100"
      >
        <Mail size={14} /> Email
      </a>
      {mine &&
        (done ? (
          <span className="flex items-center gap-1 font-mono text-xs uppercase text-teal-700">
            <CheckCircle2 size={14} /> Submitted to {addressedTo}
          </span>
        ) : (
          <Button size="sm" onClick={markSubmitted}>
            Mark as submitted
          </Button>
        ))}
      {msg && <span className="text-xs text-slate-600">{msg}</span>}
    </div>
  );
}
