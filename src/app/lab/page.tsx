"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { BeforeExpiry } from "@/components/BeforeExpiry";
import { PageHeader } from "@/components/ui";

export default function LabPage() {
  return (
    <div>
      <PageHeader
        art="flask"
        title="Treatment lab"
        subtitle="Before you throw a medicine away: what else it can do, at home and in an emergency. Medicines you mark Not needed are researched automatically."
      />
      <Suspense>
        <Lab />
      </Suspense>
    </div>
  );
}

function Lab() {
  const focus = useSearchParams().get("med") ?? undefined;
  return <BeforeExpiry focus={focus} />;
}
