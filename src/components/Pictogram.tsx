import type { Pict } from "@/lib/reuse";

/** Line pictograms for the step-by-step reuse guides. Drawn on a 64×64 grid in the current text colour. */
export function Pictogram({ name, className = "h-16 w-16" }: { name: Pict; className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {SHAPES[name]}
    </svg>
  );
}

const glass = <path d="M18 14h28l-4 40H22z" />;
const drops = (
  <>
    <path d="M50 40c0 0-3 4-3 6a3 3 0 0 0 6 0c0-2-3-6-3-6z" />
    <path d="M56 30c0 0-2 3-2 4.5a2 2 0 0 0 4 0c0-1.5-2-4.5-2-4.5z" />
  </>
);

const SHAPES: Record<Pict, React.ReactNode> = {
  // Teaspoon with a small heap of powder
  measure: (
    <>
      <path d="M6 38c0 8 7 13 17 13s17-5 17-13z" />
      <path d="M40 40l20-8" />
      <path d="M10 38c2-7 7-10 13-10s11 3 13 10" />
      <path d="M16 33l1 1M22 30v1M28 32l1 1M19 36h1M25 35h1" strokeWidth={3} />
    </>
  ),
  // Glass of water with a tablet sinking and bubbles
  dissolve: (
    <>
      {glass}
      <path d="M20.5 26h23" />
      <circle cx="32" cy="45" r="5" />
      <path d="M29 45h6" />
      <circle cx="27" cy="34" r="1.5" />
      <circle cx="37" cy="31" r="1.5" />
      <path d="M48 8l-6 12" />
    </>
  ),
  // Spoon pressing tablets on a folded paper
  crush: (
    <>
      <path d="M6 50l26 6 26-6" />
      <path d="M6 50l26-6 26 6" />
      <circle cx="26" cy="44" r="4" />
      <path d="M33 45l3-2 3 2" />
      <path d="M38 10l-6 22" />
      <ellipse cx="31" cy="36" rx="6" ry="3" transform="rotate(-20 31 36)" />
    </>
  ),
  // Watering can pouring into a potted plant
  "water-plant": (
    <>
      <path d="M8 20h20l-2 18H10z" />
      <path d="M12 20c0-8 12-8 12 0" />
      <path d="M27 24l13-9" />
      <path d="M40 15l3-2" />
      <path d="M44 20v3M41 26v3M45 28v3" />
      <path d="M34 58h22l2-14H32z" />
      <path d="M45 44V34" />
      <path d="M45 37c-6 0-9-4-9-9 5 0 9 3 9 9zM45 35c0-6 4-9 9-9 0 5-3 9-9 9z" />
    </>
  ),
  // Calendar with one day marked
  calendar: (
    <>
      <rect x="10" y="14" width="44" height="40" rx="3" />
      <path d="M10 24h44M22 8v10M42 8v10" />
      <path d="M18 32h4M30 32h4M42 32h4M18 42h4M30 42h4" />
      <circle cx="44" cy="43" r="5" />
    </>
  ),
  // Clock
  wait: (
    <>
      <circle cx="32" cy="34" r="22" />
      <path d="M32 20v14l10 6" />
      <path d="M26 6h12M32 6v6" />
    </>
  ),
  // Bowl of water with vegetables
  "wash-veg": (
    <>
      <path d="M6 34h52c0 12-10 22-26 22S6 46 6 34z" />
      <path d="M12 40c4-2 8 2 12 0s8 2 12 0 8 2 12 0" />
      <path d="M20 34l8-22 6 4-10 18" />
      <path d="M30 12c2-4 6-5 8-4M30 12c0-4 3-7 6-7" />
      <circle cx="44" cy="28" r="6" />
    </>
  ),
  // Tap with water running onto a leaf
  rinse: (
    <>
      <path d="M8 14h24v8H8zM32 16h10a6 6 0 0 1 6 6v4" />
      <path d="M18 14V8h4v6" />
      <path d="M48 32v6M44 34v6M52 34v6" />
      <path d="M34 58c0-10 8-16 22-16 0 12-8 16-22 16zM34 58l14-10" />
    </>
  ),
  // Cloth wiping a surface
  wipe: (
    <>
      <path d="M4 56h56" />
      <path d="M14 54c0-10 6-16 16-16h8c6 0 10 4 10 10v6" />
      <path d="M22 46c2-2 6-2 8 0M32 44c2-2 6-2 8 0" />
      <path d="M18 18l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />
      <path d="M44 10l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z" />
    </>
  ),
  // Bottle with fizz
  fizz: (
    <>
      <path d="M24 6h16v8l4 6v36a2 2 0 0 1-2 2H22a2 2 0 0 1-2-2V20l4-6z" />
      <path d="M20 30h24" />
      <circle cx="28" cy="46" r="2" />
      <circle cx="36" cy="40" r="2.5" />
      <circle cx="30" cy="36" r="1.5" />
      <circle cx="35" cy="50" r="1.5" />
    </>
  ),
  // Water bottle
  bottle: (
    <>
      <path d="M26 4h12v6H26z" />
      <path d="M24 10h16l4 8v36a4 4 0 0 1-4 4H24a4 4 0 0 1-4-4V18z" />
      <path d="M20 28c4 2 8-2 12 0s8 2 12 0" />
    </>
  ),
  // Dropper with drops
  dropper: (
    <>
      <path d="M34 8l10 10" />
      <path d="M30 12l10 10-20 20-6 2 2-6z" />
      <path d="M14 50c0 0-4 5-4 8a4 4 0 0 0 8 0c0-3-4-8-4-8z" />
      {drops}
    </>
  ),
  // Warning triangle
  warning: (
    <>
      <path d="M32 6l28 50H4z" />
      <path d="M32 24v16M32 47v1" />
    </>
  ),
  // Locked cupboard, out of reach
  lock: (
    <>
      <rect x="8" y="6" width="48" height="30" rx="2" />
      <path d="M32 6v30" />
      <rect x="35" y="18" width="8" height="8" rx="1" />
      <path d="M37 18v-3a2 2 0 0 1 4 0v3" />
      <path d="M20 56v-8M20 48l-4 4M20 48l4 4" />
      <circle cx="20" cy="44" r="3" />
      <path d="M8 40h48" strokeDasharray="2 4" />
    </>
  ),
  // Box with return arrow
  return: (
    <>
      <path d="M8 26l24-10 24 10v24L32 60 8 50z" />
      <path d="M8 26l24 10 24-10M32 36v24" />
      <path d="M44 6h-14a8 8 0 0 0 0 16" />
      <path d="M40 2l4 4-4 4" />
    </>
  ),
  // Plant with a strike-through
  "no-soil": (
    <>
      <path d="M20 58h24l3-16H17z" />
      <path d="M32 42V28" />
      <path d="M32 32c-7 0-11-5-11-11 6 0 11 4 11 11zM32 30c0-7 5-11 11-11 0 6-4 11-11 11z" />
      <circle cx="32" cy="34" r="27" />
      <path d="M13 15l38 38" />
    </>
  ),
  // Fridge with a dish inside
  fridge: (
    <>
      <rect x="14" y="4" width="36" height="56" rx="3" />
      <path d="M14 24h36M20 12v6M20 30v8" />
      <path d="M24 48h16l-2 5H26z" />
      <path d="M28 44v2M32 43v3M36 44v2" />
    </>
  ),
  // Pot boiling on a flame
  boil: (
    <>
      <path d="M12 26h40v20a6 6 0 0 1-6 6H18a6 6 0 0 1-6-6z" />
      <path d="M6 26h6M52 26h6" />
      <path d="M22 18c0-4 4-4 4-8M32 18c0-4 4-4 4-8M42 18c0-4 4-4 4-8" />
      <path d="M24 60c0-3 3-3 3-6M32 60c0-3 3-3 3-6M40 60c0-3 3-3 3-6" />
    </>
  ),
  // Phone with a call wave
  phone: (
    <>
      <rect x="18" y="6" width="26" height="52" rx="4" />
      <path d="M18 14h26M18 48h26M29 53h4" />
      <path d="M48 20c4 3 4 11 0 14M53 16c7 5 7 17 0 22" />
    </>
  ),
  // Two hands rubbing
  hands: (
    <>
      <path d="M14 58V34l-4-12a3 3 0 0 1 6-2l5 12V14a3 3 0 0 1 6 0v18" />
      <path d="M27 30V10a3 3 0 0 1 6 0v20" />
      <path d="M50 58V34l4-12a3 3 0 0 0-6-2l-5 12V14a3 3 0 0 0-6 0v18" />
      <path d="M20 40c4 4 20 4 24 0" strokeDasharray="2 4" />
    </>
  ),
  // Magnifier over a label
  test: (
    <>
      <rect x="8" y="10" width="34" height="44" rx="2" />
      <path d="M14 20h22M14 28h16M14 36h20" />
      <circle cx="42" cy="40" r="10" />
      <path d="M49 47l9 9" />
    </>
  ),
};
