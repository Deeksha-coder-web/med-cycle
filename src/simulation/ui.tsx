import type { ReactNode } from "react";
import { Badge as AppBadge, Modal as AppModal, Notice as AppNotice } from "@/components/ui";

export { Button, Field } from "@/components/ui";

export function Badge({ tone = "", children }: { tone?: "" | "amber" | "red" | "green" | "slate"; children: ReactNode }) {
  return <AppBadge tone={tone || "teal"}>{children}</AppBadge>;
}

export function Notice({ tone, children }: { tone?: "warning" | "error"; children: ReactNode }) {
  return <AppNotice tone={tone === "warning" ? "amber" : tone === "error" ? "red" : "slate"}>{children}</AppNotice>;
}

export function Modal({ open, onOpenChange, title, description, children }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <AppModal open={open} onClose={() => onOpenChange(false)} title={title}>
      {description && <p className="mb-4 text-sm text-slate-600">{description}</p>}
      {children}
    </AppModal>
  );
}
