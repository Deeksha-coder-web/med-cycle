import { Play, ChevronRight, RotateCcw, Sparkles, CheckCircle2, X } from "lucide-react";
import { Badge, Button } from "./ui";

export const PRESENTATION_STEPS = [
  {
    title: "1. Student checks medicine on MedCycle App",
    detail: "Student scans expired Paracetamol 500 mg on campus and MedCycle selects the Expired chute.",
  },
  {
    title: "2. Student walks to the physical campus box (MEDBOX-01)",
    detail: "Animated student walks from Hostel to the central smart drop-off box.",
  },
  {
    title: "3. Scan and drop",
    detail: "Scan the box QR below, then drop the pack into the opened chute.",
  },
  {
    title: "4. Box reaches pickup threshold quickly",
    detail: "Bin fills past threshold; pickup alert triggers immediately for the collector van.",
  },
  {
    title: "5. Collect the bins",
    detail: "Scan the pickup QR below, then load the three bins into the van.",
  },
  {
    title: "6. Off-campus delivery to Recycling Centers & NGO",
    detail: "Leaflet map animates Expired & Loose going to Recycling Centers and Unused & New going to NGO.",
  },
  {
    title: "7. Impact analytics updated",
    detail: "Dashboard updates simulated drop counts, trips, and deliveries by destination.",
  },
];

interface GuidedScenarioBarProps {
  step: number | null;
  canContinue: boolean;
  onStartGuided: () => void;
  onNextStep: () => void;
  onCloseGuided: () => void;
  onRunUnusedNewDemo: () => void;
  onRunLooseDemo: () => void;
}

export function GuidedScenarioBar({
  step,
  canContinue,
  onStartGuided,
  onNextStep,
  onCloseGuided,
  onRunUnusedNewDemo,
  onRunLooseDemo,
}: GuidedScenarioBarProps) {
  if (step === null) {
    return (
      <div className="guided-launch-bar">
        <div className="guided-launch-info">
          <Sparkles size={18} />
          <div>
            <strong>Quick Guided Walkthroughs</strong>
            <p>
              Step through how students drop Expired, Unused &amp; New (Intact), and Loose medicines into the single
              physical box, and how each bin goes to NGOs or Recycling Centers.
            </p>
          </div>
        </div>
        <div className="button-row">
          <Button size="sm" onClick={onStartGuided}>
            <Play size={14} /> Run Guided Demo
          </Button>
          <Button size="sm" variant="secondary" onClick={onRunUnusedNewDemo}>
            Demo Unused &amp; New (→ NGO)
          </Button>
          <Button size="sm" variant="secondary" onClick={onRunLooseDemo}>
            Demo Loose (→ Recycling)
          </Button>
        </div>
      </div>
    );
  }

  const current = PRESENTATION_STEPS[Math.min(step, PRESENTATION_STEPS.length - 1)];
  const isLast = step >= PRESENTATION_STEPS.length - 1;

  return (
    <div className="guided-active-bar" role="region" aria-label="Guided presentation walkthrough">
      <div className="guided-active-head">
        <Badge tone="amber">
          GUIDED DEMO · STEP {step + 1} / {PRESENTATION_STEPS.length}
        </Badge>
        <div className="guided-progress-dots" aria-hidden="true">
          {PRESENTATION_STEPS.map((_, idx) => (
            <span key={idx} className={`guided-dot ${idx < step ? "done" : idx === step ? "active" : ""}`} />
          ))}
        </div>
        <button type="button" className="guided-close" onClick={onCloseGuided} aria-label="Exit guided mode">
          <X size={16} />
        </button>
      </div>
      <div className="guided-active-body">
        <div>
          <h3>{current.title}</h3>
          <p>{current.detail}</p>
        </div>
        <div className="button-row">
          {!isLast ? (
            <Button size="sm" onClick={onNextStep} disabled={!canContinue}>
              Next step <ChevronRight size={15} />
            </Button>
          ) : (
            <Button size="sm" onClick={onStartGuided}>
              <RotateCcw size={14} /> Restart Demo
            </Button>
          )}
          {isLast && (
            <Badge>
              <CheckCircle2 size={13} /> Lifecycle Complete
            </Badge>
          )}
        </div>
      </div>
    </div>
  );
}
