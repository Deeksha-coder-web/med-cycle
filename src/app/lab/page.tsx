"use client";

import { BeforeExpiry } from "@/components/BeforeExpiry";
import { PageHeader } from "@/components/ui";

export default function LabPage() {
  return (
    <div>
      <PageHeader
        art="flask"
        title="Treatment lab"
        subtitle="What else your logged medicines can be used for, everyday and in an emergency. Medicines you mark Not needed are researched automatically."
      />
      <BeforeExpiry />
    </div>
  );
}
