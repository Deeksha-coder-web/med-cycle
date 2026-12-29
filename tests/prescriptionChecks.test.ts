import assert from "node:assert/strict";
import test from "node:test";
import { analyseItem } from "../src/lib/rxanalyse";
import { applyAnalysis, suggestionsFor } from "../src/lib/rxreview";
import { medicinesFromPatientConfirmedPrescription } from "../src/lib/medicationScheduling";
import { durationDaysFromWritten } from "../src/lib/prescriptionValidation";
import type { PrescriptionItem } from "../src/lib/types";

const review = (item: PrescriptionItem) => applyAnalysis(item, analyseItem(item));

test("an exact medicine is identified, with its ingredients and usual times offered", () => {
  const row = review({
    name: "Augmentin 625 Duo",
    nameAsWritten: "Augmentin 625 Duo",
    raw: "Tab Augmentin 625 Duo 1-0-1 x5d p/c",
    frequency: "1-0-1",
    frequencyAsWritten: "1-0-1",
    durationAsWritten: "x5d",
    durationDays: 5,
  });
  assert.equal(row.fieldStatus?.medicineName, "database-match");
  assert.match(row.ingredients?.map((i) => i.name).join(" ") ?? "", /amoxicillin|amoxycillin/i);
  assert.deepEqual(row.suggestedTimes, ["08:00", "21:00"]);
  assert.equal(row.dosage, "1 tablet");
  assert.equal(row.durationDays, 5);
});

test("a syrup's volume is the dose, not the strength", () => {
  const row = review({
    name: "Mucolite LS",
    nameAsWritten: "Mucolite LS",
    strengthAsWritten: "2.5 ml",
    raw: "Syp Mucolite LS 2.5 ml TDS x3d",
  });
  assert.equal(row.strength, undefined);
  assert.equal(row.dosage, "2.5 ml");
});

test("a brand without a strength never gets one from the database", () => {
  const row = review({ name: "Dolo", nameAsWritten: "Dolo", raw: "Tab Dolo SOS" });
  assert.equal(row.strength, undefined);
  assert.deepEqual(row.ingredients, [{ name: "paracetamol" }]);
});

test("the written name is kept when it matches the database", () => {
  assert.equal(review({ name: "Pan-D", nameAsWritten: "Pan-D", raw: "T. Pan-D 1-0-0 x5d" }).name, "Pan-D");
  const a = analyseItem({ name: "Pan-D", strength: "40 mg", raw: "T. Pan-D 40mg 1-0-0" });
  assert.match(JSON.stringify(a.ingredients), /domperidone/);
});

test("a misspelled brand is suggested, never applied on its own", () => {
  const row = review({ name: "Augmentn 625", nameAsWritten: "Augmentn 625", raw: "Tab Augmentn 625 1-0-1 x5d" });
  assert.equal(row.name, "Augmentn 625");
  assert.notEqual(row.fieldStatus?.medicineName, "database-match");
  assert.equal(row.ingredients, undefined);
  assert.ok(suggestionsFor(row).some((s) => /^augmentin/i.test(s.name)));
});

test("doctors' duration fractions become days", () => {
  assert.equal(durationDaysFromWritten("5/7"), 5);
  assert.equal(durationDaysFromWritten("2/52"), 14);
  assert.equal(durationDaysFromWritten("1/12"), 30);
  assert.equal(durationDaysFromWritten("for 10 days"), 10);
});

test("a duration misread as a strength is removed", () => {
  const row = review({
    name: "Pan 40",
    nameAsWritten: "Dolo",
    strength: "1 mg",
    strengthAsWritten: "1 mg",
    raw: "Tab Dolo OD - 1mo",
  });
  assert.notEqual(row.strength, "1 mg");
  assert.equal(row.durationDays, 30);
});

test("an antibiotic without a course length raises a danger check", () => {
  const checks = analyseItem({ name: "Azithromycin", raw: "Tab Azithromycin 500 mg OD" }).checks;
  assert.ok(checks.some((c) => c.level === "danger" && /antibiotic/i.test(c.text)));
});

test("as-needed medicines get no suggested times", () => {
  assert.deepEqual(review({ name: "Dolo 650", raw: "Tab Dolo 650 SOS" }).suggestedTimes, []);
});

test("a US brand is recognised but still has to be accepted", () => {
  const row = review({ name: "Tylenol", nameAsWritten: "Tylenol", raw: "Tylenol 500 mg BD" });
  assert.notEqual(row.fieldStatus?.medicineName, "database-match");
  assert.match(suggestionsFor(row)[0]?.composition ?? "", /paracetamol/i);
});

test("an unreadable line stays unidentified", () => {
  const row = review({ name: "Xqzvw", nameAsWritten: "Xqzvw", raw: "Xqzvw" });
  assert.notEqual(row.fieldStatus?.medicineName, "database-match");
  assert.equal(row.ingredients, undefined);
});

test("confirmed ingredients are saved with the medicine", () => {
  const [medicine] = medicinesFromPatientConfirmedPrescription(
    { medicines: [{ name: "Dolo 650", dosage: "1 tablet", frequency: "BD", durationAsWritten: "5/7" }] },
    "rx-1",
    "2026-12-29",
    [["08:00"]],
    1000,
    [[{ name: "paracetamol", mg: 650 }]],
  );
  assert.deepEqual(medicine.ingredients, [{ name: "paracetamol", mg: 650 }]);
  assert.equal(medicine.unitsPerDose, 1);
  assert.equal(medicine.endDate, "2027-01-02");
});

test("a suffix that wasn't written is never assumed (Dolo is not Dolo-T, which has tramadol)", () => {
  for (const raw of ["Tab Dolo SOS", "Dolo BD x3d", "T. Dolo 1-0-1"]) {
    const a = analyseItem({ name: "Dolo", raw });
    assert.doesNotMatch(JSON.stringify(a.ingredients ?? []), /tramadol/i, raw);
  }
  const written = analyseItem({ name: "Dolo-T", raw: "Tab Dolo-T BD x3d" });
  assert.match(JSON.stringify(written.match.best), /tramadol/i);
});

test("the written strength decides the pack: Augmentin 625 is never the 375", () => {
  for (const item of [
    { name: "Augmentin", strength: "625mg", dosage: "1-0-1", raw: "Tab. Augmentin 625mg 1-0-1 x 5 days" },
    { name: "Augmentin 625", raw: "T. Augmentin 625 1-0-1 x5d" },
  ]) {
    const row = review(item);
    assert.match(row.analysis?.match.best?.name ?? "", /625/);
    assert.deepEqual(
      row.ingredients?.map((i) => i.mg),
      [500, 125],
    );
    assert.equal(row.dosage, "1 tablet");
  }
});
