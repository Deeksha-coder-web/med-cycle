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

test("Gemini household reuse results discard unsafe ingestion/flushing instructions and unrelated ingredients", () => {
  const raw = {
    ingredients: [{ ingredient: "An example compound", chemistry: "A water-soluble iron salt." }],
    applications: [
      { title: "Unsafe ingestion", ingredient: "An example compound", context: "Swallow the medicine for extra energy.", limitation: "Example." },
      { title: "Unsafe disposal", ingredient: "An example compound", context: "Flush the medicine down the drain.", limitation: "Example." },
      { title: "Other reuse", ingredient: "Unlisted compound", context: "Can be used to clean rust.", limitation: "Example." },
      { title: "Plant iron boost", ingredient: "An example compound", context: "Diluted in water, it can help potted ornamental plants with yellowing leaves.", limitation: "Syrup sugar can attract ants." },
    ],
  };
  const result = validateReuseAssessment(raw, false);
  assert.equal(result.applications.length, 1);
  assert.equal(result.applications[0].title, "Plant iron boost");
});

test("Gemini household reuse results retain reuse when compound punctuation differs", () => {
  const raw = {
    ingredients: [{ ingredient: "An example-compound", chemistry: "A mild acid." }],
    applications: [{
      title: "Descaling kettles",
      ingredient: "An example compound",
      context: "Can be dissolved in water to remove hard-water scale from kettles.",
      limitation: "Rinse thoroughly before using the kettle.",
    }],
  };
  const [application] = validateReuseAssessment(raw, false).applications;
  assert.equal(application.ingredient, "An example-compound");
  assert.equal(application.title, "Descaling kettles");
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
