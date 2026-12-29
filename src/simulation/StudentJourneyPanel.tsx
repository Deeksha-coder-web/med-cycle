import { useRef, useState } from 'react';
import {
  UserRound,
  ScanLine,
  Upload,
  ShieldCheck,
  Box,
  CheckCircle2,
  AlertTriangle,
  Footprints,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import { scanPack } from '@/lib/scanPack';
import { isoDate } from '@/lib/utils';
import { Badge, Button, Field, Notice } from './ui';
import { SAMPLE_MEDICINE_SCENARIOS, SINGLE_BOX_ID } from './data';
import type {
  CollectionStation,
  CompartmentId,
  SampleMedicineScenario,
  ScenarioType,
} from './types';

type DemoMedicine = { id: string; name: string; ingredients: string[] };

const DEMO_CATALOGUE = [
  'Paracetamol', 'Ibuprofen', 'Aspirin', 'Vitamin C', 'Vitamin B1', 'Calcium carbonate',
  'Ferrous sulphate', 'Amoxicillin', 'Cetirizine', 'Metformin', 'Azithromycin', 'Doxycycline',
  'Ciprofloxacin', 'Omeprazole', 'Pantoprazole', 'Amlodipine', 'Losartan', 'Atorvastatin',
  'Levothyroxine', 'Salbutamol', 'Insulin', 'Diazepam', 'Methotrexate', 'Oral rehydration salts', 'Folic acid',
];

interface StudentJourneyPanelProps {
  stations: Record<string, CollectionStation>;
  selectedStationId: string;
  onSimulateWalkDeposit: (
    scenario: SampleMedicineScenario,
    stationId: string,
    startBuilding: 'gate' | 'hostelWalk' | 'canteenPlaza' | 'northAcademic'
  ) => void;
  onDirectDeposit: (params: {
    stationId: string;
    compartmentId: CompartmentId;
    medicineName: string;
    actor: string;
  }) => { trackingId: string; alertTriggered: boolean };
}

export function StudentJourneyPanel({
  stations,
  onSimulateWalkDeposit,
  onDirectDeposit,
}: StudentJourneyPanelProps) {
  const [inputMode, setInputMode] = useState<'preset' | 'catalog' | 'scan'>('preset');
  const [activeScenario, setActiveScenario] = useState<SampleMedicineScenario>(
    SAMPLE_MEDICINE_SCENARIOS[0]
  );
  const [catalogMedicine, setCatalogMedicine] = useState<DemoMedicine | null>(null);
  const [conditionType, setConditionType] = useState<ScenarioType>('expired');
  const [expiryInput, setExpiryInput] = useState('2024-08-01');
  const [scanBusy, setScanBusy] = useState(false);
  const [scanNote, setScanNote] = useState('');
  const [scanText, setScanText] = useState('');
  const [startLocation, setStartLocation] = useState<
    'gate' | 'hostelWalk' | 'canteenPlaza' | 'northAcademic'
  >('hostelWalk');
  const [chosenCompartment, setChosenCompartment] = useState<CompartmentId>('A');
  const [confirmation, setConfirmation] = useState<{
    trackingId: string;
    stationId: string;
    compartment: CompartmentId;
    medicineName: string;
    destinationName: string;
    alertTriggered: boolean;
  } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const singleStation = stations[SINGLE_BOX_ID] ?? Object.values(stations)[0];

  function buildScenarioFromCatalog(med: DemoMedicine, cond: ScenarioType, expDate: string): SampleMedicineScenario {
    const isExpired = cond === 'expired' || (!!expDate && expDate < isoDate());
    if (cond === 'unused-new' && !isExpired) {
      return {
        id: `custom-${med.id}-B`,
        scenarioType: 'unused-new',
        scenarioLabel: 'Unused & new (unexpired, intact)',
        medicineId: med.id,
        medicineName: `${med.name} (Unused, Intact Pack)`,
        activeIngredients: med.ingredients,
        expiryLabel: `${expDate || 'Unexpired'} (Intact)`,
        isExpired: false,
        isIntact: true,
        recommendedCompartment: 'B',
        destinationName: 'Partner NGO Take-Back Hub (Simulated)',
        handlingTitle: 'Drop into Compartment 2 — Unused & New Medicines',
        handlingGuidance:
          'Unused, unexpired, and completely intact packs go to Chute B (Unused & New) for a simulated authorized intake check.',
        safetyWarnings: [
          'Only sealed, unexpired, intact packs are routed to the NGO take-back chute.',
        ],
      };
    }
    if (cond === 'loose' && !isExpired) {
      return {
        id: `custom-${med.id}-C`,
        scenarioType: 'loose',
        scenarioLabel: 'Loose medicines',
        medicineId: med.id,
        medicineName: `${med.name} (Loose / Cut Strip)`,
        activeIngredients: med.ingredients,
        expiryLabel: 'Unboxed / Cut strip (Loose)',
        isExpired: false,
        isIntact: false,
        recommendedCompartment: 'C',
        destinationName: 'Recycling & Recovery Center (Simulated)',
        handlingTitle: 'Drop into Compartment 3 — Loose Medicines',
        handlingGuidance:
          'Loose or unboxed medicines go into Chute C (Loose Medicines) and are taken back to Recycling Centers.',
        safetyWarnings: [
          'Loose medicines cannot go into the NGO intact-pack chute.',
        ],
      };
    }
    return {
      id: `custom-${med.id}-A`,
      scenarioType: 'expired',
      scenarioLabel: 'Expired medicine',
      medicineId: med.id,
      medicineName: `${med.name} (Expired)`,
      activeIngredients: med.ingredients,
      expiryLabel: `${expDate || 'Expired'} (Expired)`,
      isExpired: true,
      isIntact: false,
      recommendedCompartment: 'A',
      destinationName: 'Recycling & Treatment Center (Simulated)',
      handlingTitle: 'Drop into Compartment 1 — Expired Medicines',
      handlingGuidance:
        'Expired medicines go into Chute A (Expired Medicines) and are collected for Recycling & Treatment Centers.',
      safetyWarnings: [
        'Expired medicines must never go to NGOs or be reused at home.',
      ],
    };
  }

  async function handleRealLabelScan(file?: File) {
    if (!file) return;
    setScanBusy(true);
    setScanNote('');
    setScanText('');
    setConfirmation(null);
    try {
      const { data: result, usedOcr } = await scanPack(file, () => setScanNote('Gemini unavailable. Reading on this device.'));
      setScanText(result.ocrText ?? '');
      if (!result.name) {
        setScanNote('No medicine name was read. Try another photo or use a demo catalogue entry.');
        return;
      }
      const scanned = { id: 'scanned-label', name: result.name, ingredients: result.ingredients?.map((item) => item.name) ?? [] };
      setCatalogMedicine(scanned);
      setExpiryInput(result.expiry ?? '');
      setScanNote(`Label read ${usedOcr ? 'on this device' : 'by Gemini'}. Confirm the printed expiry and choose a pack condition below.`);
    } catch (e) {
      setScanNote((e as Error).message);
    } finally {
      setScanBusy(false);
    }
  }

  function selectPreset(scen: SampleMedicineScenario) {
    setActiveScenario(scen);
    setChosenCompartment(scen.recommendedCompartment);
    setConfirmation(null);
  }

  const compartmentMismatch = chosenCompartment !== activeScenario.recommendedCompartment;

  return (
    <div className="sim-two-col">
      {/* Left column: Student uses MedCycle App to check medicine */}
      <section className="panel form-stack">
        <div className="panel-title">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="student-avatar-badge" aria-hidden="true">
              <UserRound size={22} />
            </div>
            <div>
              <h2>Student App Check &amp; Drop-Off</h2>
              <p>Student checks their medicine in MedCycle, then drops it in the right chute.</p>
            </div>
          </div>
          <Badge tone="amber">SIMULATED STUDENT</Badge>
        </div>

        <div className="tabs" style={{ margin: '0 0 6px' }}>
          <button type="button" className={inputMode === 'preset' ? 'active' : ''} onClick={() => setInputMode('preset')}>
            1. 3 Core Categories
          </button>
          <button type="button" className={inputMode === 'catalog' ? 'active' : ''} onClick={() => setInputMode('catalog')}>
            2. MedCycle Database
          </button>
          <button type="button" className={inputMode === 'scan' ? 'active' : ''} onClick={() => setInputMode('scan')}>
            3. Scan Label (Gemini)
          </button>
        </div>

        {inputMode === 'preset' && (
          <div className="scenario-grid" style={{ gridTemplateColumns: '1fr' }}>
            {SAMPLE_MEDICINE_SCENARIOS.map((scen) => {
              const selected = activeScenario.id === scen.id;
              return (
                <button
                  key={scen.id}
                  type="button"
                  className={`scenario-card ${selected ? 'selected' : ''}`}
                  onClick={() => selectPreset(scen)}
                >
                  <div className="scenario-card-head">
                    <Badge tone={scen.recommendedCompartment === 'A' ? 'red' : scen.recommendedCompartment === 'B' ? '' : 'amber'}>
                      {scen.scenarioLabel}
                    </Badge>
                    <span>→ {scen.destinationName}</span>
                  </div>
                  <strong>{scen.medicineName}</strong>
                  <small>{scen.expiryLabel}</small>
                </button>
              );
            })}
          </div>
        )}

        {inputMode === 'catalog' && (
          <Field label="Choose from the demo medicine catalogue">
            <select value={catalogMedicine?.id ?? ''} onChange={(event) => {
              const name = event.target.value;
              setCatalogMedicine(name ? { id: name, name, ingredients: [name] } : null);
              setConfirmation(null);
            }}>
              <option value="">Choose a medicine</option>
              {DEMO_CATALOGUE.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </Field>
        )}

        {inputMode === 'scan' && (
          <div className="form-stack" style={{ gap: 12 }}>
            <div className="scan-sim-box">
              <ScanLine size={24} />
              <div>
                <strong>Scan medicine label via Gemini Vision</strong>
                <p className="muted">Uploading sends the label to Google Gemini. The scan stays outside your Med Kit.</p>
              </div>
              <Button type="button" variant="secondary" disabled={scanBusy} onClick={() => fileRef.current?.click()}>
                <Upload size={16} /> {scanBusy ? 'Scanning…' : 'Upload Label Photo'}
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => {
                  void handleRealLabelScan(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>
            {scanNote && <Notice>{scanNote}</Notice>}
            {scanText && <details><summary>View device scan text</summary><p className="whitespace-pre-wrap">{scanText}</p></details>}
          </div>
        )}

        {inputMode !== 'preset' && (
          <form className="form-stack" onSubmit={(event) => {
            event.preventDefault();
            if (catalogMedicine) selectPreset(buildScenarioFromCatalog(catalogMedicine, conditionType, expiryInput));
          }}>
            <div className="form-grid">
              <Field label="Pack condition for this demo">
                <select value={conditionType} onChange={(event) => setConditionType(event.target.value as ScenarioType)}>
                  <option value="expired">Expired</option>
                  <option value="unused-new">Unused, sealed and in date</option>
                  <option value="loose">Loose or cut strip</option>
                </select>
              </Field>
              <Field label="Printed expiry">
                <input type="date" value={expiryInput} onChange={(event) => setExpiryInput(event.target.value)} required={conditionType === 'unused-new'} />
              </Field>
            </div>
            <Button type="submit" variant="secondary" disabled={!catalogMedicine || scanBusy}>Apply to simulation</Button>
          </form>
        )}

        <div className="identity-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <span className="eyebrow">MEDCYCLE APP DECISION</span>
            <Badge tone={activeScenario.isExpired ? 'red' : 'amber'}>{activeScenario.expiryLabel}</Badge>
          </div>
          <h3 style={{ marginTop: 6 }}>{activeScenario.medicineName}</h3>
          <p style={{ margin: '6px 0' }}>
            <strong>Active ingredients:</strong> {activeScenario.activeIngredients.join(', ') || 'Unconfirmed'}
          </p>
          <div className="handling-callout">
            <ShieldCheck size={18} />
            <div>
              <strong>{activeScenario.handlingTitle}</strong>
              <p>{activeScenario.handlingGuidance}</p>
            </div>
          </div>
          <ul className="sim-warning-list">
            {activeScenario.safetyWarnings.map((w) => (
              <li key={w}>
                <AlertTriangle size={14} /> {w}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Right column: Walk to Single Physical Box, Pick Chute, Drop & Confirm */}
      <section className="panel form-stack">
        <div className="panel-title">
          <div>
            <h2>Drop Into Physical Box ({SINGLE_BOX_ID})</h2>
            <p>Walk from campus building, scan box QR, and drop into the matching chute.</p>
          </div>
          <Badge>1 Physical Box</Badge>
        </div>

        <Field label="Student starting building">
          <select
            value={startLocation}
            onChange={(e) => setStartLocation(e.target.value as typeof startLocation)}
          >
            <option value="hostelWalk">Student Hostel Residences</option>
            <option value="northAcademic">Main Academic Block</option>
            <option value="canteenPlaza">Student Canteen</option>
            <option value="gate">Campus Main Entrance</option>
          </select>
        </Field>

        <div>
          <span className="eyebrow">SELECT CHUTE ON PHYSICAL BOX</span>
          <div className="comp-choice-grid">
            {(['A', 'B', 'C'] as CompartmentId[]).map((cid) => {
              const comp = singleStation?.compartments[cid];
              const isRecommended = activeScenario.recommendedCompartment === cid;
              return (
                <button
                  key={cid}
                  type="button"
                  className={`comp-choice-btn ${chosenCompartment === cid ? 'selected' : ''}`}
                  onClick={() => setChosenCompartment(cid)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>{comp?.shortLabel}</strong>
                    {isRecommended && <Badge>App Pick</Badge>}
                  </div>
                  <small style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 4 }}>
                    <ArrowRight size={11} />
                    {cid === 'B' ? 'To NGO' : 'To Recycling'}
                  </small>
                </button>
              );
            })}
          </div>
          {compartmentMismatch && (
            <Notice tone="warning">
              Safety check: <strong>{activeScenario.medicineName}</strong> belongs in{' '}
              <strong>{singleStation?.compartments[activeScenario.recommendedCompartment].shortLabel}</strong>, not{' '}
              {singleStation?.compartments[chosenCompartment].shortLabel}! Expired or loose items must never be mixed with intact NGO take-back packs.
            </Notice>
          )}
        </div>

        <div className="button-row">
          <Button
            type="button"
            disabled={compartmentMismatch}
            onClick={() => {
              const res = onDirectDeposit({
                stationId: SINGLE_BOX_ID,
                compartmentId: chosenCompartment,
                medicineName: activeScenario.medicineName,
                actor: 'Simulated Student (MedCycle App)',
              });
              if (!res.trackingId) { setConfirmation(null); return; }
              setConfirmation({
                trackingId: res.trackingId,
                stationId: SINGLE_BOX_ID,
                compartment: chosenCompartment,
                medicineName: activeScenario.medicineName,
                destinationName: activeScenario.destinationName,
                alertTriggered: res.alertTriggered,
              });
            }}
          >
            <Box size={17} /> Drop Immediately in Box
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={compartmentMismatch}
            onClick={() => {
              onSimulateWalkDeposit(activeScenario, SINGLE_BOX_ID, startLocation);
              setConfirmation(null);
            }}
          >
            <Footprints size={17} /> Animate Student Walking &amp; Dropping
          </Button>
        </div>

        {confirmation && (
          <div className="deposit-confirmation-card" role="status">
            <CheckCircle2 size={22} />
            <div>
              <div className="eyebrow">DROP CONFIRMED · TRACKING LOGGED</div>
              <strong>Tracking ID: {confirmation.trackingId}</strong>
              <p>
                {confirmation.medicineName} dropped into {confirmation.stationId} ·{' '}
                {singleStation?.compartments[confirmation.compartment].shortLabel}. Next stop:{' '}
                <strong>{confirmation.destinationName}</strong>.
              </p>
            </div>
            <Sparkles size={18} />
          </div>
        )}
      </section>
    </div>
  );
}
