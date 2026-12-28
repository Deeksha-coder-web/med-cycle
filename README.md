# MedCycle

A student health and medicine take-back web app, built for the MedCycle DTL project (CS238DL, RVCE). It works on phones and laptops.

## Features

- **Medicines:** add by hand, barcode or pack photo. Get dose reminders and expiry alerts, and check for allergy and overdose clashes.
- **Prescriptions:** English OCR and exact catalogue matching run before optional, per-photo vision fallback. Users can correct and save transcriptions; schedule creation is separate and never infers clock times.
- **AI assistant:** health questions answered with safety rules; it refuses non-medical medicine-reuse instructions.
- **Hospitals & SOS:** one-tap 112/108, share your location, nearby hospitals ranked by driving time.
- **Dispose & return:** disposal guidance, collection points, QR drop-off passes and hostel pickups.
- **Smart boxes:** dashboard for the ESP32 collection boxes (`POST /api/box`).
- **Treatment lab:** expiry review, take-back directions and source links. It displays "No verified non-medical application is currently available for this formulation." It does not turn chemical-use text into household instructions.
- **Sick leave:**
  - A leave application issued instantly from your prescription.
  - A certificate signed by the doctor on the prescription.
  - A certificate signed by a health-centre doctor.

  Doctors sign through a one-time email or WhatsApp link, and colleges verify by QR code.

## Run it

```powershell
npm install
Copy-Item .env.example .env.local
# Add GEMINI_API_KEY for optional vision fallback, or select the OpenAI provider in .env.local
npm run dev
```

Get a free Gemini key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey). Everything except the AI features works without one. Optional settings are explained in `.env.example`: email/WhatsApp for certificates, and staff/doctor PINs.

### Prescription reading

The prescription page uses an OCR-first flow. Tesseract.js reads the selected image in the browser without sending the image to an AI provider. The extracted text is sent to this app's local catalogue endpoint for exact-name matching; candidates are accepted only when the exact normalized name and all available strength/form details agree. The match status is a deterministic catalogue comparison, not a calibrated probability, and the bundled catalogue is a community dataset rather than an official ABDM/NRCeS integration.

If the local transcription is empty, ambiguous, or has missing fields, the user may enable a consent checkbox for that photo and explicitly retry with vision. No image bytes are sent to Gemini or OpenAI without that per-photo action. Gemini 2.5 Flash is the default provider; OpenAI is optional through `PRESCRIPTION_AI_PROVIDER=openai`. API keys are server-only. Gemini and OpenAI outputs are checked by the TypeScript runtime schema validator in `src/lib/prescriptionResponse.ts`; no Python sidecar is used in this Next.js application.

Users can inspect and correct every extracted medicine field, including leaving uncertain fields blank. OCR transcription, optional AI transcription, database match evidence, conflicts, final fields, and whether external AI was used are saved with the prescription record. Saving a prescription does not create medicine tracking. Tracking is a separate action that requires the user to confirm medicine name, dose, frequency and duration, choose a start date, and explicitly enter any clock reminders. Frequency shorthand such as `1-0-1` never becomes clock times. Missing information is never filled in for scheduling.

The app does not require a qualified reviewer to save a prescription. User corrections are labeled as user-entered, and extracted or AI fields are not marked professionally verified. Image quality warnings do not block this flow.

For OpenAI vision, the current official model catalog lists image input for its latest models, and OpenAI recommends GPT-6.2 Sol for everyday workloads. The optional provider defaults to `gpt-6.2-sol`, with `OPENAI_PRESCRIPTION_MODEL` available to override it. Prescription OCR requests use original image detail. See [OpenAI model catalog](https://developers.openai.com/api/docs/models) and [image input guidance](https://developers.openai.com/api/docs/guides/images-vision).

Run the prescription and medicine scan scenarios with `npm run test:rx`.

### Prescription reader model

By default, configure `GEMINI_API_KEY` in server `.env.local`; Gemini 2.5 Flash remains the default image-analysis provider. For the optional OpenAI path, set `PRESCRIPTION_AI_PROVIDER=openai`, `OPENAI_API_KEY`, and optionally `OPENAI_PRESCRIPTION_MODEL`. The keys must not use a `NEXT_PUBLIC_` prefix. Copy `.env.example` and restart the development server after editing environment settings.
### Medicine pack scanning and data sources

Pack scans run English Tesseract OCR on a locally deskewed, contrast-adjusted image copy and overlapping image crops. The original pack photo is saved in IndexedDB. OCR text and Gemini's visual transcription remain separate, and disagreements are flagged for the user. Gemini output is not treated as an ingredient or database fact. Ingredient fields are populated only when brand, strength and form have an exact compatible match in the bundled local catalogue; excipients remain unknown. The catalogue is the MIT-licensed community Indian Medicine Dataset already in `data/`, not an official regulator source.

When a local catalogue match is exact, MedCycle requests PubChem PUG REST chemical properties for the active ingredients. PubChem records are cached in server memory for 24 hours and copied into the locally saved scan result, with CID, URL and retrieval time. PubChem describes chemical identity; it does not validate the medicine, its formulation, or reuse safety. External failures leave the scan usable and the reference section empty.

The ABDM Drug Registry web portal is reachable, but its current single-page app does not expose a public API schema or documented authentication/request contract in the materials available to this project. The portal states APIs exist; production/sandbox access and a developer contract must be obtained through ABDM before implementation. The sandbox URL is not assumed to share production behavior. NRCeS publishes the CDCI flat-file and DISB release descriptions, but each archive says its `License.txt` is part of the package; the downloadable package/license could not be inspected through the published page link, so no NRCeS data or code is bundled. The SNOMED terminology package is separately restricted to affiliate licensees. CDSCO's new-drug approval page is an interactive regulatory reference, not a full medicine catalogue or documented API, so MedCycle links to it but does not scrape it as a product source.

Setup requires no new database migration or API key for PubChem. The existing 254k-row local catalogue is indexed in server memory; scan results and original photos stay in the browser's current localStorage/IndexedDB stores. Optional external providers should only be added after their access terms and API contracts are confirmed. Do not add ABDM or NRCeS credentials to client code.

The pack screen shows expiry as read, a normalized date only when the date is valid, and a confirmation-needed status. The model's visual confidence is labelled as an uncalibrated self-assessment. Packaging material defaults to unknown and is user-selected; the app does not claim local recycling acceptance. Disposal guidance links to CDSCO's 2025 public guidance and WHO's pharmaceutical-waste guidance. CDSCO's public flush-list exception is shown only for an explicitly recorded exact ingredient; uncertain brands are never treated as a match.

Non-medical applications are gated by `src/lib/reuse.ts`. The only current evidence record is an insufficient-evidence formulation guard; no applications are currently approved for display. Legacy rulebook suggestions and PubChem-to-Gemini reuse generation are disabled. Adding future evidence requires formulation-specific evidence, safety review, complete sources and a reviewed status before it can become a recommendation.

Current limitations: Tesseract supports English in this flow. Medicine pack image quality thresholds are heuristic; automatic deskew, contrast, perspective correction (when a clear package quadrilateral is found) and region crops do not guarantee a readable scan. Prescription reading does not gate on image-quality warnings. The local catalogue is incomplete and must not be described as ABDM/NRCeS-verified. No physical packaging material or local recycling acceptance is inferred.

## How it's built

- Next.js 16, React 19, Tailwind CSS 4, TypeScript.
- **Personal data** (medicines, prescriptions, profile) stays on the device, in `localStorage` and IndexedDB.
- **Shared data** (boxes, returns, certificates) is kept in `.data/` on the server. Use a real database for deployment.
- **Free services:** Google Gemini, OpenStreetMap/Overpass, OSRM and PubChem.
- **Medicine database:** in `data/` (MIT licence).

`npm run lint` and `npm run format` keep the code tidy.
