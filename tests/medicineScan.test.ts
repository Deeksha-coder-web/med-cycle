import assert from "node:assert/strict";
import test from "node:test";
import { matchPackMedicine } from "../src/lib/medicineMatching";
import { pubchemChemicalReference } from "../src/lib/pubchem";
import { planFor, APPLICATION_EVIDENCE } from "../src/lib/reuse";
import { guidanceFor } from "../src/lib/disposal";
import { validateReuseAssessment } from "../src/lib/reuseAssessment";
import { expiryState, normaliseExpiry } from "../src/lib/utils";

test("clear printed Dolo label matches the local catalogue only with compatible strength, form and manufacturer", () => {
  const match = matchPackMedicine({ name: "Dolo 650", strength: "650 mg", form: "tablet", manufacturer: "Micro Labs" });
  assert.equal(match.status, "verified-database-match");
  assert.equal(match.candidates?.[0].composition[0].name, "paracetamol");
});

test("combination medicine returns both catalogue ingredients when strength sum is compatible", () => {
  const match = matchPackMedicine({ name: "Augmentin 625 Duo Tablet", strength: "625 mg", form: "tablet", manufacturer: "Glaxo SmithKline" });
  assert.equal(match.status, "verified-database-match");
  assert.deepEqual(match.candidates?.[0].composition.map((ingredient) => ingredient.name), ["amoxycillin", "clavulanic acid"]);
});

test("similar or ambiguous brand readings never become verified identities", () => {
  const possible = matchPackMedicine({ name: "Dolo", strength: "650 mg", form: "tablet" });
  assert.notEqual(possible.status, "verified-database-match");
  const absent = matchPackMedicine({ name: "Madeupmedicine 721", strength: "721 mg" });
  assert.equal(absent.status, "medicine-not-found");
});

test("ambiguous and impossible expiry dates stay unconfirmed", () => {
  assert.equal(normaliseExpiry("04/2027"), "2027-04-30");
  assert.equal(normaliseExpiry("31/04/2027"), undefined);
  assert.equal(normaliseExpiry("2027-02-30"), undefined);
  assert.equal(expiryState("2027-02-30"), "unknown");
  assert.equal(expiryState(undefined), "unknown");
});

test("no application research status turns into household instructions", () => {
  assert.equal(APPLICATION_EVIDENCE[0].evidenceQuality, "insufficient-evidence");
  assert.equal(planFor({ name: "Vitamin C tablet", form: "tablet", ingredients: [{ name: "ascorbic acid" }] }).uses.length, 0);
  assert.equal(planFor({ name: "Expired iron", form: "tablet" }).autoResearch, false);
});

test("Gemini chemistry results preserve ingredient-level findings and the label basis", () => {
  const raw = {
    ingredients: [{ ingredient: "An example compound", chemistry: "A water-soluble salt." }],
    applications: [{
      title: "Analytical chemistry",
      ingredient: "An example compound",
      context: "Analytical labs study this pure salt as a reference material.",
      limitation: "The finished medicine has additives that affect the analysis.",
    }],
    packAssessment: "The storage history is unknown.",
  };
  assert.equal(validateReuseAssessment(raw, false).compositionBasis, "gemini-estimate");
  assert.equal(validateReuseAssessment(raw, true).compositionBasis, "printed-label");
  assert.deepEqual(validateReuseAssessment(raw, false).applications, raw.applications);
});

test("Gemini chemistry results discard application instructions and unrelated ingredients", () => {
  const raw = {
    ingredients: [{ ingredient: "An example compound", chemistry: "A water-soluble salt." }],
    applications: [
      { title: "Surface treatment", ingredient: "An example compound", context: "Apply the medicine onto a surface.", limitation: "Example." },
      { title: "Other research", ingredient: "Unlisted compound", context: "An example study.", limitation: "Example." },
    ],
  };
  assert.deepEqual(validateReuseAssessment(raw, false).applications, []);
});

test("Gemini chemistry results retain research when compound punctuation differs", () => {
  const raw = {
    ingredients: [{ ingredient: "An example-compound", chemistry: "A water-soluble salt." }],
    applications: [{
      title: "Analytical chemistry",
      ingredient: "An example compound",
      context: "Analytical labs study the pure compound as a reference material.",
      limitation: "Do not apply the medicine on surfaces.",
    }],
  };
  const [application] = validateReuseAssessment(raw, false).applications;
  assert.equal(application.ingredient, "An example-compound");
  assert.match(application.limitation, /isolated ingredient/);
});

test("CDSCO public flush exception needs an exact ingredient, not a similar brand", () => {
  const listed = guidanceFor({ name: "morphine sulfate", form: "tablet", category: "controlled", expiry: "2000-01-01", status: "active", ingredients: [{ name: "morphine sulfate" }] }, false);
  assert.match(listed.headline, /CDSCO public flush list/);
  const unknown = guidanceFor({ name: "Morphina", form: "tablet", category: "general", expiry: "2000-01-01", status: "active" }, false);
  assert.doesNotMatch(unknown.headline, /flush list/);
});

test("PubChem outage is handled as unavailable reference data", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("unavailable", { status: 503 });
  try {
    assert.equal(await pubchemChemicalReference("test outage ingredient 7823"), null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
