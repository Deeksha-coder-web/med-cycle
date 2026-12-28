# MedCycle

A student health and medicine take-back web app, built for the MedCycle DTL project (CS238DL, RVCE). It works on phones and laptops, and installs as an app (PWA).

## Features

- **Medicines:** add by hand, barcode or pack photo. Get dose reminders and expiry alerts, and check for allergy and overdose clashes. Each medicine is checked against CDSCO's banned combinations and its batch against CDSCO quality alerts, and all of them against each other (and alcohol) for interactions. "Show to pharmacist" gives a printable summary.
- **Prescriptions:** a photo is read by Gemini, checked against rules and a medicine database, then turned into a schedule. Indian brands, generic names (Indian, US, UK and WHO spellings) and US brands are recognised; other foreign brands are identified by the AI and marked for checking.
- **AI assistant:** health questions answered with safety rules, plus advice on using medicines for other purposes.
- **Hospitals & SOS:** one-tap 112/108, share your location, nearby hospitals ranked by driving time.
- **Dispose & return:** disposal guidance, collection points, QR drop-off passes and hostel pickups.
- **Smart boxes:** dashboard for the ESP32 collection boxes (`POST /api/box`).
- **Treatment lab:** what your logged medicines can be used for, everyday and in an emergency. Each use comes with picture steps, sources and an evidence level. Medicines marked "Not needed" are researched from PubChem.
- **Sick leave:**
  - A leave application issued instantly from your prescription.
  - A certificate signed by the doctor on the prescription.
  - A certificate signed by a health-centre doctor.

  Doctors sign through a one-time email or WhatsApp link, and colleges verify by QR code.

- **Installable app:** "Install app" on Android/Chrome/Edge, or Share → Add to Home Screen on iPhone. The main screens and your data work offline; reading photos and the AI need internet.

## Run it

```bash
npm install
cp .env.example .env.local   # add your Gemini key
npm run dev                  # http://localhost:3000
```

Get a free Gemini key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey). Everything except the AI features works without one. Optional settings are explained in `.env.example`: email/WhatsApp for certificates, and staff/doctor PINs. The doctor console (`/doctor`) shows which ones are still missing and can send a test email.

## How it's built

- Next.js 16, React 19, Tailwind CSS 4, TypeScript.
- **Personal data** (medicines, prescriptions, profile) stays on the device, in `localStorage` and IndexedDB.
- **Shared data** (boxes, returns, certificates) is kept in `.data/` on the server. Use a real database for deployment.
- **Free services:** Google Gemini, OpenStreetMap/Overpass, OSRM and PubChem.
- **Medicine database:** in `data/` (MIT licence).
- **CDSCO data:** `data/cdsco-banned-fdc.json` (Section 26A bans up to June 2026) and `data/cdsco-nsq.json` (12 months of not-of-standard-quality and spurious drug alerts), from [cdsco.gov.in](https://cdsco.gov.in). Refresh them every few months.
- **US brands:** `data/us-brands.json`, built from the [openFDA](https://open.fda.gov) NDC directory (public domain).
- **Interactions:** `data/ddinter.json` from [DDInter](https://ddinter.scbdd.com) (CC BY-NC-SA 4.0, see `data/ddinter.LICENSE`), plus a few label-based pairs DDInter lacks.

- **Offline:** `public/sw.js` (service worker, production builds only). Test it with `npm run build && npm start`.

`npm run lint` and `npm run format` keep the code tidy.
