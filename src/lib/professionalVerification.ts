import type { HealthRecord, PrescriptionData, PrescriptionReview } from "./types";

export interface ReviewerIdentity {
  name: string;
  registration: string;
}

export function startPrescriptionReview(at = Date.now()): PrescriptionReview {
  return {
    status: "awaiting-professional-review",
    audit: [{ at, actor: "patient", action: "Saved original prescription and transcription as pending review" }],
  };
}

export function recordProfessionalVerification(
  original: PrescriptionData,
  reviewed: PrescriptionData,
  identity: ReviewerIdentity,
  at = Date.now(),
): PrescriptionReview {
  return {
    status: "professionally-verified",
    reviewedData: structuredClone(reviewed),
    reviewer: { name: identity.name.trim(), registration: identity.registration.trim(), verifiedAt: at },
    audit: [
      { at, actor: "reviewer", action: `Professional reviewer ${identity.name.trim()} verified/corrected the transcription` },
      { at, actor: "system", action: `Original extraction retained for ${original.medicines.length} medicine line(s)` },
    ],
  };
}

export function rejectPrescriptionReview(record: HealthRecord, at = Date.now()): PrescriptionReview {
  const review = record.prescriptionReview ?? startPrescriptionReview(record.createdAt);
  return {
    ...review,
    status: "rejected",
    audit: [...review.audit, { at, actor: "reviewer", action: "Reviewer rejected this prescription reading" }],
  };
}

export const ProfessionalVerificationService = {
  start: startPrescriptionReview,
  verify: recordProfessionalVerification,
  reject: rejectPrescriptionReview,
};
