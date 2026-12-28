"use client";

import { useState } from "react";
import { HeartPulse, Printer } from "lucide-react";
import { Button, Card, Field, Input, Notice, PageHeader, Select, Textarea } from "@/components/ui";
import { useHydrated, useStore } from "@/lib/store";
import type { Profile } from "@/lib/types";

const BLOOD = ["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export default function ProfilePage() {
  const hydrated = useHydrated();
  const [profile, setProfile] = useStore("profile");
  const [medicines] = useStore("medicines");
  const [saved, setSaved] = useState(false);

  if (!hydrated) return null;
  return (
    <ProfileForm
      initial={profile}
      onSave={(p) => {
        setProfile(p);
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
      }}
      saved={saved}
      meds={medicines.filter((m) => m.status === "active").map((m) => m.name)}
    />
  );
}

function ProfileForm({
  initial,
  onSave,
  saved,
  meds,
}: {
  initial: Profile;
  onSave: (p: Profile) => void;
  saved: boolean;
  meds: string[];
}) {
  const [p, setP] = useState(initial);
  const up = (patch: Partial<Profile>) => setP((prev) => ({ ...prev, ...patch }));

  return (
    <div>
      <PageHeader
        art="idcard"
        title="Health profile"
        subtitle="Used for your emergency card, leave letters and (if you allow it) the AI assistant. Stored only on this device."
      />
      <div className="grid gap-5 lg:grid-cols-5">
        <Card className="no-print lg:col-span-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSave(p);
            }}
            className="space-y-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Full name">
                <Input value={p.name} onChange={(e) => up({ name: e.target.value })} />
              </Field>
              <Field label="USN / Roll number">
                <Input value={p.studentId} onChange={(e) => up({ studentId: e.target.value })} />
              </Field>
              <Field label="College">
                <Input value={p.college} onChange={(e) => up({ college: e.target.value })} />
              </Field>
              <Field label="Course & semester">
                <Input
                  value={p.course}
                  onChange={(e) => up({ course: e.target.value })}
                  placeholder="e.g. B.E. CSE, 3rd semester"
                />
              </Field>
              <Field label="Phone number">
                <Input
                  type="tel"
                  value={p.phone}
                  onChange={(e) => up({ phone: e.target.value })}
                  placeholder="10-digit mobile"
                />
              </Field>
              <Field label="Hostel / block" hint="Used for pickups and the hostel challenge.">
                <Input
                  value={p.hostel}
                  onChange={(e) => up({ hostel: e.target.value })}
                  placeholder="e.g. Girls' Hostel 1, Day scholar"
                />
              </Field>
              <Field label="Room">
                <Input value={p.room} onChange={(e) => up({ room: e.target.value })} />
              </Field>
              <Field label="Blood group">
                <Select value={p.bloodGroup} onChange={(e) => up({ bloodGroup: e.target.value })}>
                  {BLOOD.map((b) => (
                    <option key={b} value={b}>
                      {b || "Not sure"}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Allergies" hint="Medicines (e.g. penicillin, sulfa), foods, or anything else.">
              <Textarea rows={2} value={p.allergies} onChange={(e) => up({ allergies: e.target.value })} />
            </Field>
            <Field label="Medical conditions">
              <Textarea
                rows={2}
                value={p.conditions}
                onChange={(e) => up({ conditions: e.target.value })}
                placeholder="e.g. Asthma, diabetes, epilepsy"
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Emergency contact name">
                <Input
                  value={p.emergencyName}
                  onChange={(e) => up({ emergencyName: e.target.value })}
                  placeholder="e.g. Parent / guardian"
                />
              </Field>
              <Field label="Emergency contact phone">
                <Input
                  type="tel"
                  value={p.emergencyPhone}
                  onChange={(e) => up({ emergencyPhone: e.target.value })}
                  placeholder="10-digit mobile"
                />
              </Field>
            </div>
            <div className="flex items-center justify-end gap-3">
              {saved && <span className="text-sm text-teal-700">Saved</span>}
              <Button type="submit">Save profile</Button>
            </div>
          </form>
        </Card>

        <div className="lg:col-span-2">
          <div className="rounded-sm bg-emergency p-5">
            <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide">
              <HeartPulse size={18} /> Emergency medical card
            </p>
            <p className="mt-3 text-xl font-bold">{p.name || "Your name"}</p>
            <p className="text-sm opacity-90">
              {[p.college, p.studentId].filter(Boolean).join(" · ") || "College · USN"}
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <CardItem label="Blood group" value={p.bloodGroup || "—"} />
              <CardItem label="Phone" value={p.phone || "—"} />
              <CardItem
                label="Emergency contact"
                value={p.emergencyPhone ? `${p.emergencyName || "Contact"}\n${p.emergencyPhone}` : "—"}
              />
              <CardItem label="Allergies" value={p.allergies || "None known"} wide />
              <CardItem label="Conditions" value={p.conditions || "None"} wide />
              <CardItem label="Current medicines" value={meds.join(", ") || "None"} wide />
            </dl>
          </div>
          <div className="no-print mt-3 space-y-2">
            <Button variant="secondary" className="w-full" onClick={() => window.print()}>
              <Printer size={16} /> Print card
            </Button>
            <Notice>
              Tip: take a screenshot of this card and set it as your lock screen so first responders can see it.
            </Notice>
          </div>
        </div>
      </div>
    </div>
  );
}

function CardItem({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={wide ? "col-span-2" : ""}>
      <dt className="text-xs uppercase tracking-wide opacity-75">{label}</dt>
      <dd className="whitespace-pre-line font-medium">{value}</dd>
    </div>
  );
}
