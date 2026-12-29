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
        title="Reuse & return"
        subtitle="Check what to do with leftover medicine and its packaging."
      />
      <Suspense>
        <Lab />
      </Suspense>
    </div>
  );
}

function Lab() {
  const focus = useSearchParams().get("med") ?? undefined;
  return <BeforeExpiry key={focus ?? "new"} focus={focus} />;
}
