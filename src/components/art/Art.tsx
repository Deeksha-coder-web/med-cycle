/**
 * MedCycle's own illustration set (replaces emoji everywhere).
 * Sticker style: rounded shapes, one ink outline, flat fills from the theme palette,
 * and a soft highlight. Colours are theme variables, so every drawing adapts to dark mode.
 */
import type { ReactNode } from "react";

const K = "var(--color-slate-800)"; // ink
const W = 2.5; // outline width
const HL = "rgb(255 255 255 / 0.55)"; // highlight
const c = (p: string, s: number) => `var(--color-${p}-${s})`;

const ink = { stroke: K, strokeWidth: W, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

function gearPath(cx: number, cy: number, rOut: number, rIn: number, teeth: number) {
  const pts: string[] = [];
  for (let i = 0; i < teeth * 2; i++) {
    const r = i % 2 === 0 ? rOut : rIn;
    const a0 = (Math.PI * i) / teeth - Math.PI / (teeth * 2.6);
    const a1 = (Math.PI * i) / teeth + Math.PI / (teeth * 2.6);
    pts.push(`${(cx + r * Math.cos(a0)).toFixed(1)} ${(cy + r * Math.sin(a0)).toFixed(1)}`);
    pts.push(`${(cx + r * Math.cos(a1)).toFixed(1)} ${(cy + r * Math.sin(a1)).toFixed(1)}`);
  }
  return `M${pts.join(" L")} Z`;
}

function Face({ fill, children }: { fill: string; children: ReactNode }) {
  return (
    <>
      <circle cx="24" cy="25" r="18" fill={fill} {...ink} />
      <ellipse cx="17" cy="15" rx="5" ry="3" fill={HL} transform="rotate(-30 17 15)" />
      {children}
    </>
  );
}
const eyes = (
  <>
    <circle cx="18" cy="23" r="2.3" fill={K} />
    <circle cx="30" cy="23" r="2.3" fill={K} />
  </>
);
const cheeks = (
  <>
    <ellipse cx="13.5" cy="29" rx="3" ry="2" fill={c("rose", 300)} opacity="0.8" />
    <ellipse cx="34.5" cy="29" rx="3" ry="2" fill={c("rose", 300)} opacity="0.8" />
  </>
);

const ART = {
  // ---------- navigation & features ----------
  home: (
    <>
      <path d="M8 23 L24 9 L40 23" fill="none" {...ink} />
      <path d="M12 21 V39 H36 V21 L24 11 Z" fill={c("amber", 200)} {...ink} />
      <path d="M20 39 V29 a4 4 0 0 1 8 0 V39" fill={c("teal", 400)} {...ink} />
      <rect x="29" y="6" width="5" height="9" rx="1" fill={c("rose", 400)} {...ink} />
    </>
  ),
  heart: (
    <>
      <path
        d="M24 40 C10 31 6 24 6 17 a9 9 0 0 1 18 -3 a9 9 0 0 1 18 3 c0 7 -4 14 -18 23 Z"
        fill={c("emerald", 400)}
        {...ink}
      />
      <path
        d="M11 24 H17 L20 19 L24 29 L27 22 H37"
        fill="none"
        stroke="#fff"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse cx="13" cy="14" rx="3" ry="2" fill={HL} transform="rotate(-35 13 14)" />
    </>
  ),
  heartMind: (
    <>
      <path
        d="M24 40 C10 31 6 24 6 17 a9 9 0 0 1 18 -3 a9 9 0 0 1 18 3 c0 7 -4 14 -18 23 Z"
        fill={c("violet", 400)}
        {...ink}
      />
      <path d="M18 22 q6 -6 12 0" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="24" cy="27" r="2" fill="#fff" />
      <ellipse cx="13" cy="14" rx="3" ry="2" fill={HL} transform="rotate(-35 13 14)" />
    </>
  ),
  pill: (
    <g transform="rotate(-40 24 24)">
      <rect x="6" y="15" width="36" height="18" rx="9" fill={c("teal", 300)} {...ink} />
      <path d="M24 15 V33 H15 a9 9 0 0 1 0 -18 Z" fill={c("rose", 400)} {...ink} />
      <path d="M12 20 H20" stroke={HL} strokeWidth="3" strokeLinecap="round" />
    </g>
  ),
  trophy: (
    <>
      <path d="M14 8 H34 V18 a10 10 0 0 1 -20 0 Z" fill={c("amber", 400)} {...ink} />
      <path d="M14 11 H8 a6 6 0 0 0 8 9" fill="none" {...ink} />
      <path d="M34 11 H40 a6 6 0 0 1 -8 9" fill="none" {...ink} />
      <path d="M22 28 H26 V34 H22 Z" fill={c("amber", 500)} {...ink} />
      <rect x="15" y="34" width="18" height="6" rx="2" fill={c("amber", 600)} {...ink} />
      <path d="M19 12 V18" stroke={HL} strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  ambulance: (
    <>
      <path d="M4 15 a3 3 0 0 1 3 -3 H29 V35 H4 Z" fill={c("slate", 50)} {...ink} />
      <path d="M29 18 H37 L44 26 V35 H29 Z" fill={c("slate", 100)} {...ink} />
      <path d="M31 20 H36 L40 26 H31 Z" fill={c("sky", 300)} {...ink} />
      <rect x="4" y="25" width="25" height="4" fill={c("red", 500)} />
      <path d="M14 15 h4 v4 h4 v4 h-4 v4 h-4 v-4 h-4 v-4 h4 Z" fill={c("red", 500)} />
      <rect x="15" y="7" width="7" height="5" rx="1.5" fill={c("sky", 400)} {...ink} />
      <circle cx="12" cy="36" r="4.5" fill={c("slate", 700)} {...ink} />
      <circle cx="36" cy="36" r="4.5" fill={c("slate", 700)} {...ink} />
    </>
  ),
  robot: (
    <>
      <path d="M24 5 V11" {...ink} />
      <circle cx="24" cy="5" r="2.5" fill={c("rose", 400)} {...ink} />
      <rect x="8" y="11" width="32" height="26" rx="9" fill={c("teal", 200)} {...ink} />
      <rect x="13" y="17" width="22" height="13" rx="6" fill={c("slate", 800)} />
      <circle cx="19" cy="23.5" r="2.5" fill={c("teal", 300)} />
      <circle cx="29" cy="23.5" r="2.5" fill={c("teal", 300)} />
      <path d="M4 22 V28 M44 22 V28" {...ink} />
      <path d="M18 42 H30" {...ink} />
    </>
  ),
  note: (
    <>
      <path d="M10 6 H30 L38 14 V42 H10 Z" fill={c("sky", 50)} {...ink} />
      <path d="M30 6 V14 H38" fill={c("sky", 200)} {...ink} />
      <path d="M15 20 H31 M15 26 H28 M15 32 H24" stroke={c("sky", 400)} strokeWidth="2.5" strokeLinecap="round" />
      <text x="14" y="17" fontSize="8" fontWeight="900" fill={c("teal", 600)} fontFamily="sans-serif">
        Rx
      </text>
      <g transform="rotate(35 36 34)">
        <rect x="33" y="22" width="6" height="20" rx="1.5" fill={c("amber", 400)} {...ink} />
        <path d="M33 42 L36 47 L39 42 Z" fill={c("amber", 100)} {...ink} />
      </g>
    </>
  ),
  doc: (
    <>
      <rect x="8" y="5" width="28" height="36" rx="3" fill={c("amber", 50)} {...ink} />
      <path d="M14 13 H30 M14 19 H30 M14 25 H24" stroke={c("amber", 400)} strokeWidth="2.5" strokeLinecap="round" />
      <path d="M31 34 L29 45 L34 42 L39 45 L37 34" fill={c("rose", 400)} {...ink} />
      <circle cx="34" cy="32" r="7" fill={c("rose", 300)} {...ink} />
      <circle cx="34" cy="32" r="3" fill={c("rose", 100)} />
    </>
  ),
  recycle: (
    <>
      <path d="M11 16 H37 L34 42 H14 Z" fill={c("emerald", 400)} {...ink} />
      <rect x="8" y="10" width="32" height="6" rx="2" fill={c("emerald", 500)} {...ink} />
      <path d="M20 10 V7 H28 V10" fill="none" {...ink} />
      <path d="M19 31 a6 6 0 0 1 9 -6" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
      <path
        d="M26 22 L29 25 L25 27"
        fill="none"
        stroke="#fff"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M29 29 a6 6 0 0 1 -9 6" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
      <path
        d="M22 38 L19 35 L23 33"
        fill="none"
        stroke="#fff"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  cycle: (
    <>
      <circle cx="24" cy="24" r="18" fill={c("teal", 100)} {...ink} />
      <path d="M14 20 a11 11 0 0 1 19 -4" fill="none" stroke={c("teal", 600)} strokeWidth="4" strokeLinecap="round" />
      <path
        d="M34 11 L34 17 L28 17"
        fill="none"
        stroke={c("teal", 600)}
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M34 28 a11 11 0 0 1 -19 4"
        fill="none"
        stroke={c("emerald", 500)}
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M14 37 L14 31 L20 31"
        fill="none"
        stroke={c("emerald", 500)}
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  leaf: (
    <>
      <path d="M9 39 C7 20 20 7 41 7 C41 28 28 41 9 39 Z" fill={c("emerald", 400)} {...ink} />
      <path
        d="M9 39 L30 18 M18 30 H26 M22 26 V18"
        fill="none"
        stroke={c("emerald", 700)}
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <ellipse cx="30" cy="13" rx="4" ry="2" fill={HL} transform="rotate(-40 30 13)" />
    </>
  ),
  flask: (
    <>
      <path d="M19 6 H29 M20 6 V18 L9 38 a3 3 0 0 0 3 4 H36 a3 3 0 0 0 3 -4 L28 18 V6" fill={c("slate", 50)} {...ink} />
      <path d="M13.5 30 H34.5 L38.5 38 a2.5 2.5 0 0 1 -2.5 3.5 H12 a2.5 2.5 0 0 1 -2.5 -3.5 Z" fill={c("teal", 300)} />
      <path d="M20 6 V18 L9 38 a3 3 0 0 0 3 4 H36 a3 3 0 0 0 3 -4 L28 18 V6" fill="none" {...ink} />
      <circle cx="20" cy="35" r="2" fill="#fff" />
      <circle cx="27" cy="33" r="1.4" fill="#fff" />
      <circle cx="25" cy="24" r="1.6" fill={c("teal", 400)} />
    </>
  ),
  idcard: (
    <>
      <rect x="4" y="10" width="40" height="28" rx="4" fill={c("sky", 100)} {...ink} />
      <rect x="4" y="10" width="40" height="7" rx="3" fill={c("sky", 400)} {...ink} />
      <circle cx="15" cy="26" r="5" fill={c("amber", 300)} {...ink} />
      <path d="M24 24 H38 M24 30 H34" stroke={c("sky", 500)} strokeWidth="2.5" strokeLinecap="round" />
    </>
  ),
  gear: (
    <>
      <path d={gearPath(24, 24, 19, 14, 8)} fill={c("slate", 300)} {...ink} />
      <circle cx="24" cy="24" r="6" fill={c("slate", 50)} {...ink} />
    </>
  ),
  clipboard: (
    <>
      <rect x="9" y="8" width="30" height="36" rx="4" fill={c("amber", 300)} {...ink} />
      <rect x="13" y="13" width="22" height="27" rx="2" fill={c("slate", 50)} {...ink} />
      <rect x="17" y="5" width="14" height="7" rx="2" fill={c("slate", 400)} {...ink} />
      <path
        d="M17 26 L22 31 L31 21"
        fill="none"
        stroke={c("emerald", 500)}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),

  // ---------- game ----------
  flame: (
    <>
      <path
        d="M24 44 C13 44 8 36 9 28 C10 20 16 17 17 9 C22 13 23 18 22 22 C25 19 27 15 27 9 C35 15 40 22 39 30 C38 38 33 44 24 44 Z"
        fill={c("orange", 500)}
        {...ink}
      />
      <path
        d="M24 41 C18 41 16 36 17 32 C18 28 21 27 22 23 C26 26 26 29 25 31 C28 30 29 27 29 25 C32 28 33 31 32 35 C31 39 28 41 24 41 Z"
        fill={c("amber", 300)}
      />
    </>
  ),
  drop: (
    <>
      <path d="M24 5 C24 5 38 21 38 30 a14 14 0 0 1 -28 0 C10 21 24 5 24 5 Z" fill={c("sky", 400)} {...ink} />
      <path d="M17 29 a7 7 0 0 0 5 7" fill="none" stroke={HL} strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  gift: (
    <>
      <rect x="7" y="20" width="34" height="22" rx="3" fill={c("rose", 400)} {...ink} />
      <rect x="5" y="13" width="38" height="9" rx="2.5" fill={c("rose", 500)} {...ink} />
      <rect x="21" y="13" width="6" height="29" fill={c("amber", 300)} {...ink} />
      <path
        d="M24 13 C18 13 13 5 18 5 C21 5 24 9 24 13 Z M24 13 C30 13 35 5 30 5 C27 5 24 9 24 13 Z"
        fill={c("amber", 300)}
        {...ink}
      />
      <path d="M11 26 V36" stroke={HL} strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  shield: (
    <>
      <path d="M24 5 L40 11 V22 C40 33 33 40 24 44 C15 40 8 33 8 22 V11 Z" fill={c("sky", 400)} {...ink} />
      <path d="M24 9 V40 C31 36 36 30 36 22 V13.5 Z" fill={c("sky", 500)} />
      <path
        d="M17 23 L22 28 L31 18"
        fill="none"
        stroke="#fff"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  check: (
    <>
      <circle cx="24" cy="24" r="18" fill={c("emerald", 400)} {...ink} />
      <path
        d="M15 24 L21 30 L33 17"
        fill="none"
        stroke="#fff"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse cx="16" cy="14" rx="4" ry="2" fill={HL} transform="rotate(-30 16 14)" />
    </>
  ),
  moon: (
    <>
      <path d="M30 6 a18 18 0 1 0 12 26 A15 15 0 0 1 30 6 Z" fill={c("indigo", 300)} {...ink} />
      <circle cx="17" cy="26" r="2.5" fill={c("indigo", 400)} />
      <circle cx="24" cy="34" r="1.8" fill={c("indigo", 400)} />
      <path
        d="M38 8 l1.2 3 l3 1.2 l-3 1.2 l-1.2 3 l-1.2 -3 l-3 -1.2 l3 -1.2 Z"
        fill={c("amber", 300)}
        {...ink}
        strokeWidth="1.5"
      />
    </>
  ),
  sneaker: (
    <>
      <path
        d="M5 30 C5 22 8 16 12 14 L18 20 C22 22 26 22 30 24 L40 27 C44 28 45 31 44 34 H5 Z"
        fill={c("orange", 400)}
        {...ink}
      />
      <path d="M5 34 H44 V37 a3 3 0 0 1 -3 3 H8 a3 3 0 0 1 -3 -3 Z" fill={c("slate", 50)} {...ink} />
      <path d="M16 22 L19 19 M20 24 L23 21 M24 25 L27 22" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M1 20 H7 M2 26 H6" stroke={c("slate", 500)} strokeWidth="2.5" strokeLinecap="round" />
    </>
  ),
  wind: (
    <>
      <path d="M5 18 H28 a6 6 0 1 0 -6 -6" fill="none" stroke={c("sky", 400)} strokeWidth="4" strokeLinecap="round" />
      <path d="M5 26 H36 a6 6 0 1 1 -6 6" fill="none" stroke={c("teal", 400)} strokeWidth="4" strokeLinecap="round" />
      <path d="M9 34 H21" stroke={c("sky", 300)} strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  lotus: (
    <>
      <path d="M24 38 C16 32 16 18 24 8 C32 18 32 32 24 38 Z" fill={c("rose", 300)} {...ink} />
      <path d="M24 38 C14 38 6 30 5 20 C14 21 21 28 24 38 Z" fill={c("violet", 300)} {...ink} />
      <path d="M24 38 C34 38 42 30 43 20 C34 21 27 28 24 38 Z" fill={c("violet", 300)} {...ink} />
      <path d="M8 42 H40" stroke={c("teal", 400)} strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  magnifier: (
    <>
      <path d="M30 30 L42 42" stroke={c("amber", 600)} strokeWidth="7" strokeLinecap="round" />
      <path d="M30 30 L42 42" fill="none" {...ink} strokeWidth="1" />
      <circle cx="20" cy="20" r="14" fill={c("sky", 100)} {...ink} />
      <path d="M13 17 a8 8 0 0 1 6 -6" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <path d="M17 17 h6 M17 22 h8" stroke={c("sky", 400)} strokeWidth="2.5" strokeLinecap="round" />
    </>
  ),
  sprout: (
    <>
      <path d="M8 40 C8 34 16 32 24 32 C32 32 40 34 40 40 Z" fill={c("amber", 700)} {...ink} />
      <path d="M24 33 V20" {...ink} />
      <path d="M24 22 C24 14 18 9 9 10 C9 18 15 23 24 22 Z" fill={c("emerald", 400)} {...ink} />
      <path d="M24 20 C24 12 30 6 40 7 C40 16 33 21 24 20 Z" fill={c("emerald", 500)} {...ink} />
    </>
  ),
  bolt: (
    <>
      <path d="M28 4 L10 27 H22 L18 44 L38 19 H26 Z" fill={c("amber", 400)} {...ink} />
      <path d="M24 11 L16 23" stroke={HL} strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  globe: (
    <>
      <circle cx="24" cy="24" r="19" fill={c("sky", 400)} {...ink} />
      <path d="M11 15 C16 12 21 15 19 20 C17 24 22 27 19 32 C16 34 11 29 9 24 Z" fill={c("emerald", 400)} />
      <path
        d="M28 9 C33 10 38 14 38 19 C35 21 31 18 29 21 C27 24 31 28 34 30 C33 35 29 38 27 36 C25 31 24 27 25 22 C26 17 24 12 28 9 Z"
        fill={c("emerald", 400)}
      />
      <circle cx="24" cy="24" r="19" fill="none" {...ink} />
    </>
  ),
  tree: (
    <>
      <path d="M21 44 L22 30 H26 L27 44 Z" fill={c("amber", 700)} {...ink} />
      <circle cx="24" cy="18" r="13" fill={c("emerald", 400)} {...ink} />
      <circle cx="14" cy="26" r="8" fill={c("emerald", 500)} {...ink} />
      <circle cx="34" cy="26" r="8" fill={c("emerald", 500)} {...ink} />
      <circle cx="19" cy="13" r="3" fill={HL} />
    </>
  ),
  party: (
    <>
      <path d="M6 42 L16 16 L32 32 Z" fill={c("amber", 400)} {...ink} />
      <path d="M11 30 L20 37 M13.5 23.5 L25 33" stroke={c("rose", 400)} strokeWidth="3" strokeLinecap="round" />
      <path
        d="M24 12 C26 8 30 8 31 4 M33 18 C37 16 40 18 44 15"
        fill="none"
        stroke={c("violet", 500)}
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="38" cy="8" r="2.5" fill={c("teal", 400)} />
      <circle cx="42" cy="25" r="2" fill={c("rose", 400)} />
      <rect x="19" y="4" width="4" height="4" rx="1" fill={c("sky", 400)} transform="rotate(20 21 6)" />
    </>
  ),
  sun: (
    <>
      <g stroke={c("amber", 500)} strokeWidth="3.5" strokeLinecap="round">
        <path d="M24 3 V8 M24 40 V45 M3 24 H8 M40 24 H45 M9 9 L12.5 12.5 M35.5 35.5 L39 39 M9 39 L12.5 35.5 M35.5 12.5 L39 9" />
      </g>
      <circle cx="24" cy="24" r="11" fill={c("amber", 300)} {...ink} />
      <path d="M19 26 q5 4 10 0" fill="none" stroke={K} strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="20" cy="21.5" r="1.5" fill={K} />
      <circle cx="28" cy="21.5" r="1.5" fill={K} />
    </>
  ),
  alert: (
    <>
      <path d="M24 5 L44 40 H4 Z" fill={c("amber", 300)} {...ink} />
      <path d="M24 17 V28" stroke={K} strokeWidth="4" strokeLinecap="round" />
      <circle cx="24" cy="34" r="2.4" fill={K} />
    </>
  ),

  // ---------- moods (1–5) ----------
  mood1: (
    <Face fill={c("red", 300)}>
      <path d="M15 20 L20 22 M33 20 L28 22" {...ink} />
      <circle cx="18" cy="25" r="2" fill={K} />
      <circle cx="30" cy="25" r="2" fill={K} />
      <path d="M17 35 q7 -7 14 0" fill="none" {...ink} />
      <path d="M13 29 q-1 4 1 5 q2 -1 1 -5" fill={c("sky", 300)} stroke={K} strokeWidth="1.5" />
    </Face>
  ),
  mood2: (
    <Face fill={c("orange", 300)}>
      {eyes}
      <path d="M18 33 q6 -4 12 0" fill="none" {...ink} />
    </Face>
  ),
  mood3: (
    <Face fill={c("amber", 200)}>
      {eyes}
      <path d="M18 32 H30" {...ink} />
    </Face>
  ),
  mood4: (
    <Face fill={c("lime", 300)}>
      {eyes}
      {cheeks}
      <path d="M17 30 q7 6 14 0" fill="none" {...ink} />
    </Face>
  ),
  mood5: (
    <Face fill={c("emerald", 300)}>
      <path d="M14 23 q4 -5 8 0 M26 23 q4 -5 8 0" fill="none" {...ink} />
      {cheeks}
      <path d="M16 29 H32 q0 9 -8 9 q-8 0 -8 -9 Z" fill={c("rose", 400)} {...ink} />
    </Face>
  ),

  // ---------- stress (1–5) ----------
  stress1: (
    <Face fill={c("sky", 200)}>
      <path d="M14 24 q4 3 8 0 M26 24 q4 3 8 0" fill="none" {...ink} />
      <path d="M19 31 q5 3 10 0" fill="none" {...ink} />
      <path
        d="M36 9 h5 l-5 5 h5"
        fill="none"
        stroke={c("sky", 500)}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Face>
  ),
  stress2: (
    <Face fill={c("teal", 200)}>
      {eyes}
      <path d="M19 31 q5 2 10 0" fill="none" {...ink} />
    </Face>
  ),
  stress3: (
    <Face fill={c("amber", 200)}>
      <path d="M14 17 L21 19" {...ink} />
      {eyes}
      <path d="M18 32 q3 -2 6 0 q3 2 6 0" fill="none" {...ink} />
    </Face>
  ),
  stress4: (
    <Face fill={c("orange", 300)}>
      <path d="M14 19 L21 17 M34 19 L27 17" {...ink} />
      <circle cx="18" cy="24" r="2.8" fill="#fff" stroke={K} strokeWidth="1.8" />
      <circle cx="30" cy="24" r="2.8" fill="#fff" stroke={K} strokeWidth="1.8" />
      <path d="M17 33 q2 -3 4 0 q2 3 4 0 q2 -3 4 0 q2 3 2 0" fill="none" {...ink} />
      <path d="M38 12 q-2 5 0 6 q2 -1 0 -6" fill={c("sky", 300)} stroke={K} strokeWidth="1.5" />
    </Face>
  ),
  stress5: (
    <Face fill={c("red", 400)}>
      <path d="M15 20 l6 6 M21 20 l-6 6 M27 20 l6 6 M33 20 l-6 6" {...ink} />
      <path d="M16 34 l3 -3 l3 3 l3 -3 l3 3 l3 -3" fill="none" {...ink} />
      <path
        d="M8 8 q2 3 0 5 M40 8 q-2 3 0 5 M24 2 q2 2 0 4"
        fill="none"
        stroke={c("slate", 500)}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </Face>
  ),

  // ---------- movement ----------
  couch: (
    <>
      <rect x="10" y="12" width="28" height="16" rx="5" fill={c("violet", 300)} {...ink} />
      <rect x="4" y="22" width="40" height="12" rx="5" fill={c("violet", 400)} {...ink} />
      <rect x="4" y="18" width="8" height="16" rx="4" fill={c("violet", 300)} {...ink} />
      <rect x="36" y="18" width="8" height="16" rx="4" fill={c("violet", 300)} {...ink} />
      <path d="M9 34 V40 M39 34 V40" {...ink} />
    </>
  ),
  footprints: (
    <>
      <ellipse cx="16" cy="30" rx="6" ry="9" fill={c("teal", 400)} {...ink} transform="rotate(-12 16 30)" />
      <ellipse cx="32" cy="18" rx="6" ry="9" fill={c("teal", 400)} {...ink} transform="rotate(12 32 18)" />
      {[
        [10, 18],
        [14, 16.5],
        [18, 16.5],
        [30, 6],
        [34, 5.5],
        [38, 7],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="2" fill={c("teal", 400)} {...ink} strokeWidth="1.5" />
      ))}
    </>
  ),
  bicycle: (
    <>
      <circle cx="12" cy="32" r="8" fill="none" {...ink} />
      <circle cx="36" cy="32" r="8" fill="none" {...ink} />
      <path
        d="M12 32 L20 18 H32 L36 32 M20 18 L26 32 H12 M26 32 L32 18"
        fill="none"
        stroke={c("teal", 500)}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M17 14 H23 M32 18 L30 12 H35" fill="none" {...ink} />
    </>
  ),
  shuttle: (
    <>
      <path d="M14 8 L34 8 L29 30 H19 Z" fill={c("slate", 50)} {...ink} />
      <path d="M19 8 L22 30 M24 8 V30 M29 8 L26 30" stroke={c("slate", 300)} strokeWidth="2" />
      <path d="M17 30 H31 V33 a7 7 0 0 1 -14 0 Z" fill={c("rose", 400)} {...ink} />
    </>
  ),
  dumbbell: (
    <>
      <rect x="15" y="21" width="18" height="6" rx="2" fill={c("slate", 400)} {...ink} />
      <rect x="6" y="12" width="9" height="24" rx="3" fill={c("indigo", 400)} {...ink} />
      <rect x="33" y="12" width="9" height="24" rx="3" fill={c("indigo", 400)} {...ink} />
      <rect x="2" y="17" width="5" height="14" rx="2" fill={c("indigo", 500)} {...ink} />
      <rect x="41" y="17" width="5" height="14" rx="2" fill={c("indigo", 500)} {...ink} />
    </>
  ),
  football: (
    <>
      <circle cx="24" cy="24" r="19" fill={c("slate", 50)} {...ink} />
      <path d="M24 16 L31 21 L28.5 29.5 H19.5 L17 21 Z" fill={c("slate", 800)} />
      <path d="M24 16 V7 M31 21 L40 18 M28.5 29.5 L34 38 M19.5 29.5 L14 38 M17 21 L8 18" stroke={K} strokeWidth="2" />
    </>
  ),

  // ---------- symptoms ----------
  headache: (
    <>
      <circle cx="24" cy="27" r="16" fill={c("amber", 200)} {...ink} />
      <path d="M8 21 C14 17 34 17 40 21 L40 26 C34 22 14 22 8 26 Z" fill={c("slate", 50)} {...ink} />
      <path
        d="M36 4 L32 11 L37 11 L33 17"
        fill="none"
        stroke={c("red", 500)}
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M18 33 q6 -4 12 0" fill="none" {...ink} />
    </>
  ),
  thermometer: (
    <>
      <path d="M19 30 V10 a5 5 0 0 1 10 0 V30 a9 9 0 1 1 -10 0 Z" fill={c("slate", 50)} {...ink} />
      <circle cx="24" cy="37" r="5.5" fill={c("red", 500)} />
      <rect x="22" y="14" width="4" height="22" rx="2" fill={c("red", 500)} />
      <path d="M31 14 H35 M31 20 H34 M31 26 H35" stroke={K} strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  tissue: (
    <>
      <path d="M17 16 C15 8 22 5 24 10 C26 5 33 8 31 16" fill={c("slate", 50)} {...ink} />
      <rect x="7" y="16" width="34" height="24" rx="4" fill={c("sky", 300)} {...ink} />
      <rect x="16" y="15" width="16" height="5" rx="2.5" fill={c("sky", 500)} {...ink} />
      <path d="M12 30 q4 -4 8 0 q4 4 8 0 q4 -4 8 0" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
    </>
  ),
  scarf: (
    <>
      <path d="M8 16 C16 22 32 22 40 16 L40 24 C32 30 16 30 8 24 Z" fill={c("rose", 400)} {...ink} />
      <path d="M28 26 L30 42 H38 L34 24" fill={c("rose", 500)} {...ink} />
      <path d="M31 36 H37" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      <path d="M14 22 V26 M20 23 V27" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  stomach: (
    <>
      <path
        d="M20 6 V14 C12 14 8 21 9 29 C10 38 18 43 27 41 C37 39 41 30 38 23 C36 17 30 18 28 22 C27 25 24 25 24 20 V6"
        fill={c("rose", 300)}
        {...ink}
      />
      <path d="M17 28 q4 -3 8 0 q4 3 8 0" fill="none" stroke={c("rose", 600)} strokeWidth="2.2" strokeLinecap="round" />
    </>
  ),
  bandage: (
    <g transform="rotate(-40 24 24)">
      <rect x="4" y="16" width="40" height="16" rx="8" fill={c("amber", 300)} {...ink} />
      <rect x="16" y="16" width="16" height="16" fill={c("amber", 100)} {...ink} />
      <circle cx="20.5" cy="21" r="1.2" fill={c("amber", 500)} />
      <circle cx="27.5" cy="21" r="1.2" fill={c("amber", 500)} />
      <circle cx="20.5" cy="27" r="1.2" fill={c("amber", 500)} />
      <circle cx="27.5" cy="27" r="1.2" fill={c("amber", 500)} />
    </g>
  ),
  hotbottle: (
    <>
      <rect x="10" y="12" width="28" height="30" rx="8" fill={c("rose", 400)} {...ink} />
      <rect x="19" y="5" width="10" height="8" rx="2" fill={c("rose", 500)} {...ink} />
      <path d="M16 22 q8 5 16 0 M16 29 q8 5 16 0" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
    </>
  ),
  alarm: (
    <>
      <path d="M11 41 L15 36 M37 41 L33 36" {...ink} />
      <circle cx="24" cy="26" r="15" fill={c("indigo", 200)} {...ink} />
      <path d="M7 13 a6 6 0 0 1 8 -7 M41 13 a6 6 0 0 0 -8 -7" fill={c("indigo", 400)} {...ink} />
      <path d="M24 17 V26 L30 30" fill="none" {...ink} />
    </>
  ),
  battery: (
    <>
      <rect x="4" y="14" width="36" height="20" rx="4" fill={c("slate", 50)} {...ink} />
      <rect x="40" y="20" width="4" height="8" rx="1.5" fill={c("slate", 400)} {...ink} />
      <rect x="8" y="18" width="7" height="12" rx="1.5" fill={c("red", 500)} />
    </>
  ),
  star: (
    <>
      <path
        d="M24 4 L29.5 16.5 L43 17.5 L32.8 26.5 L36 40 L24 32.8 L12 40 L15.2 26.5 L5 17.5 L18.5 16.5 Z"
        fill={c("amber", 300)}
        {...ink}
      />
      <circle cx="20" cy="23" r="1.8" fill={K} />
      <circle cx="28" cy="23" r="1.8" fill={K} />
      <path d="M20 28 q4 3.5 8 0" fill="none" stroke={K} strokeWidth="2.2" strokeLinecap="round" />
      <path d="M16 15 L19 12" stroke={HL} strokeWidth="3" strokeLinecap="round" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type ArtName = keyof typeof ART;
export const ART_NAMES = Object.keys(ART) as ArtName[];

export function Art({
  name,
  size = 32,
  className,
  title,
}: {
  name: ArtName;
  size?: number;
  className?: string;
  title?: string;
}) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {ART[name]}
    </svg>
  );
}
