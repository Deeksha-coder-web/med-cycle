import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * The health centre's doctors, set up by the health centre in .data/doctors.json (see doctors.example.json).
 * Students only pick a doctor by name; the contact details and registration numbers come from here,
 * so a student can't route a request to their own inbox and approve it themselves.
 */
export interface Doctor {
  id: string;
  name: string;
  reg: string;
  clinic: string;
  email?: string;
  whatsapp?: string;
}

const FILE = path.join(process.cwd(), ".data", "doctors.json");

export async function listDoctors(): Promise<Doctor[]> {
  try {
    const list = JSON.parse(await readFile(FILE, "utf8")) as Doctor[];
    return list.filter((d) => d.id && d.name && d.reg && (d.email || d.whatsapp));
  } catch {
    return [];
  }
}

export async function findDoctor(id: string) {
  return (await listDoctors()).find((d) => d.id === id);
}

/** What students may see. */
export const publicDoctor = (d: Doctor) => ({
  id: d.id,
  name: d.name,
  clinic: d.clinic,
  via: [d.email && "email", d.whatsapp && "WhatsApp"].filter(Boolean) as string[],
});

/** "d•••@gmail.com" / "+91•••••45" — enough to recognise, not to copy. */
export function mask(contact: string) {
  if (contact.includes("@")) {
    const [u, d] = contact.split("@");
    return `${u[0]}•••@${d}`;
  }
  return contact.slice(0, 3) + "•••••" + contact.slice(-2);
}
