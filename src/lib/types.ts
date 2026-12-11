export type MedForm = "tablet" | "capsule" | "syrup" | "drops" | "cream" | "inhaler" | "injection" | "other";

export type MedCategory = "general" | "antibiotic" | "painkiller" | "chronic" | "controlled" | "supplement" | "other";

export type MedStatus = "active" | "not-needed" | "disposed";

export interface Ingredient {
  name: string;
  /** Amount per unit (tablet/capsule), mg. */
  mg?: number;
}

export type LifecycleEventType =
  "added" | "not-needed" | "expired" | "pass-created" | "pickup-requested" | "returned" | "collected" | "treated";

export interface LifecycleEvent {
  type: LifecycleEventType;
  at: number;
  detail?: string;
  /** True when a box scan or staff member confirmed it (the return is confirmed). */
  verified?: boolean;
}

export interface Medicine {
  id: string;
  name: string;
  strength?: string;
  form: MedForm;
  category: MedCategory;
  quantity?: number;
  /** ISO date (YYYY-MM-DD). "MM/YYYY" on packs means the last day of that month. */
  expiry?: string;
  batch?: string;
  barcode?: string;
  /** Dose times as "HH:MM". Empty means "as needed". */
  times: string[];
  instructions?: string;
  startDate?: string;
  endDate?: string;
  status: MedStatus;
  source: "manual" | "barcode" | "photo" | "prescription";
  addedAt: number;
  ingredients?: Ingredient[];
  ingredientsSource?: "database" | "ai" | "manual";
  /** Tablets/capsules taken per dose (default 1). */
  unitsPerDose?: number;
  /** The saved prescription (record id) this medicine came from. */
  prescriptionId?: string;
  events?: LifecycleEvent[];
  /** AI research into other household uses, run when marked "not needed" (see lib/reuse.ts). */
  research?: import("./reuse").Research;
}

export interface Profile {
  name: string;
  college: string;
  studentId: string;
  course: string;
  bloodGroup: string;
  allergies: string;
  conditions: string;
  emergencyName: string;
  emergencyPhone: string;
  hostel: string;
  room: string;
}

export interface Identity {
  /** Random, anonymous id for this device, used for returns and pickups. */
  userId: string;
  nickname: string;
}

export interface ReturnItem {
  medId?: string;
  name: string;
  form: MedForm;
  quantity?: number;
  /** Estimated active ingredient mass, mg. */
  apiMg?: number;
}

export type PassStatus = "pending" | "verified" | "collected" | "treated" | "expired";

export interface ReturnPass {
  id: string;
  code: string;
  userId: string;
  nickname: string;
  hostel: string;
  items: ReturnItem[];
  status: PassStatus;
  createdAt: number;
  boxId?: string;
  boxName?: string;
  verifiedAt?: number;
  collectedAt?: number;
  treatedAt?: number;
}

export type PickupStatus = "requested" | "scheduled" | "collected" | "treated" | "cancelled";

export interface Pickup {
  id: string;
  userId: string;
  nickname: string;
  hostel: string;
  room: string;
  phone?: string;
  date: string;
  slot: string;
  items: ReturnItem[];
  status: PickupStatus;
  createdAt: number;
  scheduledNote?: string;
  collectedAt?: number;
  treatedAt?: number;
  weightG?: number;
}

export interface TreatmentBatch {
  id: string;
  at: number;
  passIds: string[];
  pickupIds: string[];
  weightG: number;
  note?: string;
}

export type RecordType = "certificate" | "prescription" | "report" | "vaccination" | "other";

export interface HealthRecord {
  id: string;
  title: string;
  type: RecordType;
  issuer?: string;
  issueDate?: string;
  validFrom?: string;
  validTo?: string;
  notes?: string;
  fileKey?: string;
  fileName?: string;
  mime?: string;
  /** Structured data extracted from a prescription photo. */
  extracted?: PrescriptionData;
  createdAt: number;
}

export interface PrescriptionItem {
  name: string;
  /** The whole line exactly as handwritten, e.g. "T. Augmentin 625 1-0-1 x5d p/c". */
  raw?: string;
  strength?: string;
  form?: string;
  dosage?: string;
  frequency?: string;
  timesPerDay?: number;
  durationDays?: number;
  instructions?: string;
}

export interface PrescriptionData {
  doctorName?: string;
  clinic?: string;
  date?: string;
  patientName?: string;
  diagnosis?: string;
  medicines: PrescriptionItem[];
  advice?: string;
  unreadable?: string;
}

export interface PackData {
  name?: string;
  strength?: string;
  form?: string;
  manufacturer?: string;
  batch?: string;
  expiry?: string;
  category?: string;
  ingredients?: Ingredient[];
}

export interface DisposalLog {
  id: string;
  medicineName: string;
  form: MedForm;
  quantity?: number;
  apiMg?: number;
  pointId: string;
  pointName: string;
  date: string;
}

export interface Place {
  id: string;
  name: string;
  lat: number;
  lng: number;
  distanceKm: number;
  durationMin?: number;
  phone?: string;
  emergency?: boolean;
  address?: string;
  kind: string;
}

export interface BoxState {
  boxId: string;
  name: string;
  lat: number;
  lng: number;
  fillPct: number;
  weightG: number;
  itemCount: number;
  locked: boolean;
  online: boolean;
  lastSeen: number;
  history: { at: number; event: string; detail?: string }[];
}

export interface Settings {
  remindersOn: boolean;
  shareContextWithAI: boolean;
  theme: "system" | "light" | "dark";
  textSize: "normal" | "large" | "xl";
  motion: "system" | "reduce" | "full";
}

/** A medical certificate request: drafted by AI, reviewed and approved (or rejected) by a doctor, then submitted by the student. */
export type CertStatus = "pending" | "approved" | "rejected" | "withdrawn";

/**
 * How a certificate request is handled:
 * - "health-centre": a doctor from the health centre's list signs it.
 * - "rx-doctor": the doctor whose contact is printed on the student's prescription signs it.
 * - "leave": no doctor signs; a leave application backed by the prescription, after MedCycle's checks.
 */
export type CertRoute = "health-centre" | "rx-doctor" | "leave";

export interface RxCheck {
  id: "prescription" | "name" | "date" | "doctor" | "reg" | "contact" | "unused";
  ok: boolean;
  /** Required for this route (a failed required check blocks the request). */
  required: boolean;
  text: string;
}

/** What MedCycle read from the prescription a request is based on. */
export interface RxReading {
  isPrescription: boolean;
  doctorName?: string;
  reg?: string;
  clinic?: string;
  /** Contacts printed on the prescription (masked when shown to the student). */
  email?: string;
  phone?: string;
  date?: string;
  patientName?: string;
  diagnosis?: string;
}

export interface CertRequest {
  id: string;
  /** Public verification code printed on the certificate (e.g. MC-7KQ2XD). */
  code: string;
  userId: string;
  student: { name: string; usn?: string; course?: string; college?: string };
  /** What the student reports. */
  complaint: string;
  since?: string;
  consultation: { mode: "in-person" | "teleconsultation"; date: string };
  restFrom: string;
  restTo: string;
  addressedTo: string;
  purpose: string;
  /** AI-drafted wording, before the doctor's review. */
  draft: string;
  draftedBy: "ai" | "template";
  /** Final wording and details as approved by the doctor. */
  final?: { body: string; diagnosis: string; restFrom: string; restTo: string; remarks?: string };
  doctor?: { name: string; reg: string; clinic: string };
  status: CertStatus;
  rejectReason?: string;
  /** SHA-256 of the approved content, shown on the certificate and checked by the verify page. */
  fingerprint?: string;
  submittedAt?: number;
  createdAt: number;
  decidedAt?: number;
  history: { at: number; by: "student" | "ai" | "doctor" | "system"; action: string }[];
  /** The health-centre doctor the request was sent to (from the server's doctors list). */
  doctorId?: string;
  doctorName?: string;
  /** SHA-256 of the one-time review link token sent to the doctor. The token itself is never stored or shown to the student. */
  reviewTokenHash?: string;
  reviewExpires?: number;
  /** Email/WhatsApp messages sent for this request (contacts masked when shown to the student). */
  deliveries?: {
    channel: "email" | "whatsapp";
    to: string;
    ok: boolean;
    error?: string;
    at: number;
    kind: "to-doctor" | "to-student";
  }[];
  /** Where the student wants the signed certificate sent back. */
  studentContact?: { email?: string; whatsapp?: string };
  /** Missing on older requests, which all went to the health centre. */
  route?: CertRoute;
  /** The prescription the request is based on: what was read, the checks, and a hash of the photo (the photo is kept in .data/rx). */
  rx?: { reading: RxReading; checks: RxCheck[]; imageHash: string; imageFile: string; model?: string };
}
