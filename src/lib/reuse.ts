/**
 * What a student can do with a medicine they have logged, beyond taking it.
 *
 * Layers, strongest first:
 *  1. Verified profiles (this file): everyday and emergency uses with steps, sources and an evidence level.
 *  2. Limits (this file): what a class of medicine must not be used for, and why. A limit only rules
 *     out what its evidence covers ("not for plants"); a few rule out everything (antibiotics,
 *     hormones, anti-inflammatories, controlled drugs, injections, inhalers).
 *  3. Hazards: dangers to people or pets, shown as warnings next to a use, never a reason to rule it out.
 *  4. AI research (/api/reuse-research): for every purpose not ruled out, Gemini reads PubChem's "Uses"
 *     data and may suggest cleaning, garden or household uses, each tied to quoted evidence. Never
 *     emergency or anything swallowed: those come only from layer 1.
 * Shared by the Treatment lab page and the AI assistant so they always agree.
 */

export type Pict =
  | "measure"
  | "dissolve"
  | "crush"
  | "water-plant"
  | "calendar"
  | "wait"
  | "wash-veg"
  | "rinse"
  | "wipe"
  | "fizz"
  | "bottle"
  | "dropper"
  | "warning"
  | "lock"
  | "return"
  | "no-soil"
  | "fridge"
  | "boil"
  | "test"
  | "phone"
  | "hands";

export const PICTS: Pict[] = [
  "measure",
  "dissolve",
  "crush",
  "water-plant",
  "calendar",
  "wait",
  "wash-veg",
  "rinse",
  "wipe",
  "fizz",
  "bottle",
  "dropper",
  "warning",
  "lock",
  "return",
  "no-soil",
  "fridge",
  "boil",
  "test",
  "phone",
  "hands",
];

export interface Step {
  pict: Pict;
  text: string;
}

export interface Source {
  label: string;
  url: string;
}

export type Evidence = "strong" | "some" | "anecdotal";

export interface Use {
  /** Set for garden uses, so a general "not for garden" limit doesn't contradict this verified one. */
  purpose?: "garden";
  case: "everyday" | "emergency";
  /** How well this use is backed: strong = official/medical guidance; some = studies or extension advice with conditions; anecdotal = common practice, not formally tested. */
  evidence: Evidence;
  title: string;
  when: string;
  steps: Step[];
  cautions: string[];
  /** Whether this use still works once the printed expiry date has passed. */
  afterExpiry: { ok: boolean; note: string };
  sources: Source[];
}

export interface Profile {
  id: string;
  product: string;
  /** Matches the main ingredient (or the medicine name when ingredients are unknown). */
  match: RegExp;
  /** Other ingredients that may be present. Anything else means this profile doesn't apply. */
  alsoAllowed?: RegExp;
  /** When ingredients are known, one of them must match this too (e.g. an acid for a fizzing powder). */
  requires?: RegExp;
  /** Medicine forms this applies to. Undefined = any. */
  forms?: string[];
  uses: Use[];
}

const S = {
  clemson: {
    label: "Clemson Extension: Epsom salt",
    url: "https://hgic.clemson.edu/epsom-salt-in-the-garden-is-it-truly-needed/",
  },
  wsu: {
    label: "WSU: Epsom salt myths",
    url: "https://Puyallup.WSU.edu/wp-content/uploads/sites/403/2015/03/epsom-salts.pdf",
  },
  antacid: { label: "Extension FAQ: antacids for plants", url: "https://ask.extension.org/kb/faq.php?id=872865" },
  msuBer: {
    label: "MSU: blossom end rot",
    url: "https://www.canr.msu.edu/news/blossom_end_rot_understanding_a_perennial_problem",
  },
  kmno4: {
    label: "BMC Research Notes (2018): KMnO₄ produce wash",
    url: "https://bmcresnotes.biomedcentral.com/articles/10.1186/s13104-018-3233-9",
  },
  epaWater: {
    label: "US EPA: emergency water disinfection",
    url: "https://www.epa.gov/ground-water-and-drinking-water/emergency-disinfection-drinking-water",
  },
  cdcWater: { label: "CDC: making water safe in an emergency", url: "https://www.cdc.gov/water-emergency/about" },
  iodineTable: {
    label: "Review: iodine doses incl. povidone-iodine",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC10961906/table/T7",
  },
  msfTabs: { label: "MSF: NaDCC chlorine tablets", url: "https://unicat.msf.org/cat/product/11385" },
  peroxide: {
    label: "Bob Vila: hydrogen peroxide for plants",
    url: "https://www.bobvila.com/articles/hydrogen-peroxide-for-plants",
  },
  cdcSanitiser: {
    label: "CDC: hand sanitiser guidance",
    url: "https://www.cdc.gov/clean-hands/about/hand-sanitizer.html",
  },
  bhf: {
    label: "British Heart Foundation: aspirin in a heart attack",
    url: "https://www.bhf.org.uk/informationsupport/heart-matters-magazine/medical/ask-the-experts/why-take-aspirin-for-heart-attack",
  },
  sja: {
    label: "St John Ambulance: heart attack first aid",
    url: "https://www.sja.org.uk/first-aid-advice/heart-attack/",
  },
  medlineHeart: {
    label: "MedlinePlus: heart attack first aid",
    url: "https://medlineplus.gov/ency/article/000063.htm",
  },
  hypo: {
    label: "HealthLink BC: treating low blood sugar",
    url: "https://www.healthlinkbc.ca/healthwise/treating-low-blood-sugar",
  },
  hypoVa: {
    label: "US VA: the rule of 15",
    url: "https://nutrition.va.gov/NUTRITION/docs/UpdatedPatientEd/Ruleof15Jan2022.pdf",
  },
  msfOrs: {
    label: "MSF / WHO: oral rehydration salts",
    url: "https://medicalguidelines.msf.org/en/viewport/EssDr/english/oral-rehydration-salts-ors-16684387.html",
  },
  unep: {
    label: "UNEP: medicines in the environment",
    url: "https://www.unep.org/topics/chemicals-and-pollution-action/chemicals-management/pollution-and-health/environmentally",
  },
  epaMeds: { label: "US EPA: medicines and antibiotic resistance", url: "https://www.epa.gov/node/283252" },
  cdsco: {
    label: "CDSCO disposal guidance (2025)",
    url: "https://cdsco.gov.in/opencms/resources/UploadCDSCOWeb/2018/UploadPublic_NoticesFiles/Guidance%20document%20on%20disposal.pdf",
  },
  aspirinPlants: {
    label: "Floralife review: aspirin for flowers",
    url: "https://floralife.com/wp-content/uploads/2021/09/Efficacy-of-Home-Remedies_June-2009.pdf",
  },
  aspirinExt: {
    label: "Extension FAQ: aspirin spray for tomatoes",
    url: "https://ask.extension.org/kb/faq.php?id=743779",
  },
  ufAspirin: {
    label: "UF/IFAS: garden home remedies",
    url: "https://blogs.ifas.ufl.edu/orangeco/2019/12/31/garden-home-remedies-fact-or-fiction/",
  },
  wsuB1: {
    label: "WSU: the vitamin B1 myth",
    url: "https://Puyallup.WSU.edu/wp-content/uploads/sites/403/2015/03/vitamin-b1.pdf",
  },
  azB1: {
    label: "Arizona Extension: vitamin B1 and root stimulators",
    url: "https://cales.arizona.edu/yavapai/anr/hort/byg/archive/vitaminb1androotstimulators2015.html",
  },
  vultures: { label: "Nature (2004): diclofenac and vulture decline", url: "https://doi.org/10.1038/nature02317" },
  cdcDisinfect: {
    label: "CDC: chemical disinfectants (hydrogen peroxide)",
    url: "https://www.cdc.gov/infection-control/hcp/disinfection-sterilization/chemical-disinfectants.html",
  },
  pubchemCarbon: {
    label: "PubChem: activated charcoal (adsorbent)",
    url: "https://pubchem.ncbi.nlm.nih.gov/compound/5462310#section=Uses",
  },
  uwBakingSoda: {
    label: "UW-Extension: baking soda for cleaning",
    url: "https://oconto.extension.wisc.edu/files/2011/02/Baking-Soda.pdf",
  },
  ufBakingSoda: {
    label: "UF/IFAS Extension: baking soda",
    url: "https://blogs.ifas.ufl.edu/libertyco/2019/04/01/baking-soda-pantry-powerhouse/",
  },
  boardOil: { label: "Bob Vila: cutting board oils", url: "https://bobvila.com/articles/best-cutting-board-oil" },
  boardOilSteps: {
    label: "Misen: oiling a cutting board",
    url: "https://misen.com/blogs/news/oil-your-cutting-board-5-minute-step-by-step-guide",
  },
  jellyRust: {
    label: "House Digest: petroleum jelly against rust",
    url: "https://housedigest.com/1232090/the-petroleum-jelly-hack-that-helps-prevent-rust",
  },
  jellyUses: {
    label: "Bob Vila: household uses of petroleum jelly",
    url: "https://www.bobvila.com/articles/vaseline-uses/",
  },
  pubchemBicarb: {
    label: "PubChem: sodium bicarbonate uses",
    url: "https://pubchem.ncbi.nlm.nih.gov/compound/516892#section=Uses",
  },
  iron: {
    label: "CDC MMWR: iron poisoning in children",
    url: "https://www.cdc.gov/mmwr/preview/mmwrhtml/00019593.htm",
  },
  farysRust: {
    label: "Farys: vitamin C soak for rust stains",
    url: "https://www.farys.be/en/how-can-i-remove-rust-stains-from-clothes",
  },
  glasgowRust: {
    label: "Univ. of Glasgow: ascorbic acid on rusted cotton",
    url: "https://dissertations.gla.ac.uk/id/eprint/412/1/2017KnightMPhil_dissertation.pdf",
  },
  ugaRust: { label: "UGA Extension: rust stains", url: "https://site.extension.uga.edu/textiles/" },
  azIron: {
    label: "Arizona Extension: iron chlorosis",
    url: "https://extension.arizona.edu:443/sites/extension.arizona.edu/files/pubs/az1415.pdf",
  },
  purdueIron: {
    label: "Purdue Extension: iron chlorosis spray",
    url: "https://www.extension.purdue.edu/extmedia/BP/BP-27-W.pdf",
  },
  idahoIron: {
    label: "Idaho Extension: iron deficiency",
    url: "https://www.uidaho.edu/-/media/UIdaho-Responsive/Files/Extension/publications/cis/cis1042.pdf",
  },
} satisfies Record<string, Source>;

const KEEP: Use["afterExpiry"] = { ok: true, note: "Still fine after expiry for this use." };

export const PROFILES: Profile[] = [
  {
    id: "epsom",
    product: "Epsom salt (magnesium sulphate)",
    match: /magnesium\s*sul(ph|f)ate|epsom/i,
    forms: ["other", "tablet"],
    uses: [
      {
        case: "everyday",
        purpose: "garden",
        evidence: "some",
        title: "Plant food for magnesium-hungry plants",
        when: "Only if older leaves turn yellow between green veins. It is not a complete fertiliser.",
        steps: [
          { pict: "measure", text: "Measure 1 level teaspoon (about 4 g)." },
          { pict: "dissolve", text: "Stir into 1 litre of water." },
          { pict: "water-plant", text: "Pour at the base of the plant." },
          { pict: "calendar", text: "At most once a month." },
        ],
        cautions: [
          "Only helps if the soil is really short of magnesium, which garden soil rarely is.",
          "Too much builds up salt around the roots.",
        ],
        afterExpiry: { ok: true, note: "It is a mineral salt; expiry doesn't matter if it is dry and clean." },
        sources: [S.clemson, S.wsu],
      },
    ],
  },
  {
    id: "calcium",
    product: "Plain calcium tablets (calcium carbonate ± vitamin D3)",
    match: /calcium\s*carbonate|precipitated\s*calcium/i,
    alsoAllowed: /vitamin\s*d3?|cholecalciferol|calcitriol/i,
    uses: [
      {
        case: "everyday",
        purpose: "garden",
        evidence: "anecdotal",
        title: "Slow calcium for compost or garden soil",
        when: "For compost or vegetable beds, like crushed eggshells.",
        steps: [
          { pict: "crush", text: "Crush the tablets in folded paper with a spoon." },
          { pict: "measure", text: "2–3 tablets per large pot or square metre." },
          { pict: "water-plant", text: "Mix into the topsoil or compost and water in." },
        ],
        cautions: ["Evidence is mixed: steady watering matters more for blossom-end rot."],
        afterExpiry: { ok: true, note: "Calcium carbonate is chalk; it doesn't spoil." },
        sources: [S.antacid, S.msuBer],
      },
    ],
  },
  {
    id: "iron",
    product: "Iron tablets or capsules (ferrous/ferric salts, ± B12, folic acid, zinc)",
    match: /ferrous|ferric|\biron\b/i,
    alsoAllowed: /vitamin\s*b12|cyanocobalamin|methylcobalamin|folic|zinc|vitamin\s*c\b|ascorbic/i,
    forms: ["tablet", "capsule"],
    uses: [
      {
        case: "everyday",
        purpose: "garden",
        evidence: "some",
        title: "Weak iron spray for plants with yellow young leaves",
        when: "Only if the NEWEST leaves turn yellow with green veins (iron shortage). Older leaves yellowing is magnesium, not iron.",
        steps: [
          { pict: "crush", text: "Open 1 capsule or crush 1 tablet." },
          { pict: "dissolve", text: "Stir into 250 ml (one glass) of water; strain through cloth." },
          { pict: "test", text: "Spray one leaf first; wait a day for brown spots." },
          { pict: "water-plant", text: "Mist the leaves in the evening. Repeat every 2–3 weeks." },
        ],
        cautions: [
          "No study has tested human iron pills on plants; garden chelated iron works better.",
          "Pouring it on soil mostly doesn't work: iron locks up in the soil.",
          "Iron stains tiles and clothes.",
        ],
        afterExpiry: { ok: true, note: "Iron salts don't spoil, so expired ones work the same for this." },
        sources: [S.azIron, S.purdueIron, S.idahoIron, S.iron],
      },
    ],
  },
  {
    id: "vitc",
    product: "Plain vitamin C tablets (ascorbic acid / sodium ascorbate)",
    match: /ascorbic|ascorbate|vitamin\s*c\b/i,
    forms: ["tablet", "other"],
    uses: [
      {
        case: "everyday",
        evidence: "some",
        title: "Lift a rust stain from clothes",
        when: "Orange-brown rust marks from a hanger, bucket or iron water on cotton, wool or synthetics.",
        steps: [
          { pict: "crush", text: "Crush 2–3 tablets into powder." },
          { pict: "dissolve", text: "Dissolve in a cup of warm water; test on a hidden seam first." },
          { pict: "wait", text: "Soak the stained part for about an hour." },
          { pict: "rinse", text: "Rinse, then wash normally. Air-dry; repeat if a mark is left." },
        ],
        cautions: [
          "Works best on light, fresh rust. Use plain tablets, not sugary chewables.",
          "Never use chlorine bleach on rust: it sets the stain. Don't machine-dry until the stain is gone.",
        ],
        afterExpiry: { ok: true, note: "Expired vitamin C is weaker but still worth a try on a stain." },
        sources: [S.farysRust, S.glasgowRust, S.ugaRust],
      },
    ],
  },
  {
    id: "kmno4",
    product: "Potassium permanganate crystals",
    match: /potassium\s*permanganate|kmno4|condy/i,
    uses: [
      {
        case: "everyday",
        evidence: "some",
        title: "Wash for fruit and vegetables",
        when: "Produce from the market. Make it fresh each time.",
        steps: [
          { pict: "measure", text: "1–2 crystals on a dry plastic spoon. Never touch them." },
          { pict: "dissolve", text: "Stir into 2 litres of water: pale pink, never purple." },
          { pict: "wash-veg", text: "Soak the vegetables for 5 minutes." },
          { pict: "rinse", text: "Rinse well under running water." },
        ],
        cautions: ["Purple solution is poisonous and burns skin.", "Store it high, away from children."],
        afterExpiry: { ok: true, note: "Dry crystals stay usable. Brown or caked: return them." },
        sources: [S.kmno4],
      },
    ],
  },
  {
    id: "povidone",
    product: "Povidone-iodine 10% solution",
    match: /povidone|betadine/i,
    forms: ["drops", "syrup", "other"],
    uses: [
      {
        case: "everyday",
        evidence: "strong",
        title: "Antiseptic for small cuts and grazes",
        when: "Minor scrapes. Deep, dirty or bleeding wounds need a doctor.",
        steps: [
          { pict: "rinse", text: "Rinse the cut under clean running water." },
          { pict: "dropper", text: "Dab a little solution on with clean cotton." },
          { pict: "wait", text: "Let it dry, then cover if needed." },
        ],
        cautions: ["Not for people with iodine allergy or thyroid disease without advice."],
        afterExpiry: { ok: false, note: "Strength is uncertain after expiry. Return it." },
        sources: [S.cdcWater],
      },
      {
        case: "emergency",
        evidence: "some",
        title: "Make drinking water safer when you can't boil it",
        when: "Flood or travel emergency only, with no safe water and no way to boil.",
        steps: [
          { pict: "boil", text: "If you can boil water, do that instead." },
          { pict: "dropper", text: "8 drops per litre of clear water (16 if cloudy)." },
          { pict: "wait", text: "Shake and wait 30 minutes before drinking." },
        ],
        cautions: [
          "Not if pregnant, thyroid disease or iodine allergy.",
          "Only for a few days.",
          "Agencies give drops for 2% iodine tincture; the povidone figure is from a review with limited data.",
        ],
        afterExpiry: { ok: false, note: "Don't rely on expired iodine for drinking water." },
        sources: [S.epaWater, S.cdcWater, S.iodineTable],
      },
    ],
  },
  {
    id: "chlorine",
    product: "Chlorine water tablets (NaDCC, e.g. Aquatabs)",
    match: /dichloroisocyanurate|nadcc|aquatab|chlorine/i,
    uses: [
      {
        case: "emergency",
        evidence: "strong",
        title: "Disinfect drinking water",
        when: "Floods, travel, or when tap water is unsafe.",
        steps: [
          { pict: "test", text: "Read the pack: how many litres one tablet treats." },
          { pict: "bottle", text: "Drop it into that much clear water." },
          { pict: "wait", text: "Wait 30 minutes; a faint chlorine smell means it worked." },
        ],
        cautions: ["Filter cloudy water through cloth first.", "Never swallow the tablet."],
        afterExpiry: { ok: false, note: "Strength drops after expiry; don't trust it for drinking water." },
        sources: [S.msfTabs, S.cdcWater],
      },
    ],
  },
  {
    id: "peroxide",
    product: "Hydrogen peroxide 3%",
    match: /hydrogen\s*peroxide/i,
    uses: [
      {
        case: "everyday",
        evidence: "strong",
        title: "Disinfect chopping boards, sinks and taps",
        when: "Kitchen and bathroom surfaces.",
        steps: [
          { pict: "test", text: "A few drops on the sink: fizzing means it still works." },
          { pict: "wipe", text: "Pour on, leave 5–10 minutes, wipe off." },
        ],
        cautions: ["Only 3%. Never mix with bleach or vinegar.", "Bleaches cloth."],
        afterExpiry: { ok: true, note: "It slowly becomes water. If it still fizzes, it still works." },
        sources: [S.cdcDisinfect],
      },
      {
        case: "everyday",
        purpose: "garden",
        evidence: "anecdotal",
        title: "Rinse for a pot plant with root rot",
        when: "Soggy soil and smelly, brown roots.",
        steps: [
          { pict: "dissolve", text: "Mix 1 part peroxide with 2 parts water." },
          { pict: "water-plant", text: "Water the pot once, then let it dry out." },
        ],
        cautions: [
          "Common practice, but no university has tested it. Fix the cause too: repot in dry soil and water less.",
          "Stronger mixes damage roots.",
        ],
        afterExpiry: KEEP,
        sources: [S.peroxide],
      },
    ],
  },
  {
    id: "spirit",
    product: "Surgical spirit / isopropyl alcohol",
    match: /isopropyl|surgical\s*spirit|rubbing\s*alcohol|ethyl\s*alcohol|ethanol/i,
    uses: [
      {
        case: "everyday",
        evidence: "strong",
        title: "Clean phone screens, keyboards and desks",
        when: "Any time.",
        steps: [
          { pict: "dropper", text: "Dampen a cloth. Never pour onto electronics." },
          { pict: "phone", text: "Wipe the surface; it dries in a minute." },
        ],
        cautions: ["Flammable: keep away from the stove.", "Poisonous to drink."],
        afterExpiry: KEEP,
        sources: [S.cdcSanitiser],
      },
      {
        case: "emergency",
        evidence: "strong",
        title: "Hand rub when there's no soap and water",
        when: "Before eating or after the toilet, when you can't wash.",
        steps: [
          { pict: "test", text: "Check the label: 70% isopropyl or 60%+ ethyl alcohol." },
          { pict: "hands", text: "Pour a coin-sized amount and rub all surfaces until dry." },
        ],
        cautions: ["Doesn't work on visibly dirty or greasy hands.", "Keep away from flames until dry."],
        afterExpiry: KEEP,
        sources: [S.cdcSanitiser],
      },
    ],
  },
  {
    id: "fizz",
    product: "Plain fizz salts (Eno, soda bicarb)",
    match: /sodium\s*bicarbonate|soda\s*bicarb|fruit\s*salt|\beno\b/i,
    requires: /citric|tartaric|eno|fruit\s*salt/i,
    alsoAllowed: /citric\s*acid|sodium\s*carbonate|ascorbic\s*acid|vitamin\s*c\b/i,
    uses: [
      {
        case: "everyday",
        evidence: "anecdotal",
        title: "Fizzing cleaner for bottles and flasks",
        when: "Smelly or stained water bottles.",
        steps: [
          { pict: "bottle", text: "Fill the bottle halfway with warm water." },
          { pict: "fizz", text: "Add 1 sachet, close loosely, wait 15 minutes." },
          { pict: "rinse", text: "Shake, empty, rinse twice." },
        ],
        cautions: [
          "The fizz loosens grime; a bottle brush does most of the work.",
          "Don't seal it tight while it fizzes.",
        ],
        afterExpiry: { ok: true, note: "It fizzes less if damp, but still cleans." },
        sources: [S.pubchemBicarb],
      },
    ],
  },
  {
    id: "bicarb",
    product: "Baking-soda tablets or powder (sodium bicarbonate, e.g. Soda Mint)",
    match: /sodium\s*bicarbonate|soda\s*bicarb|soda\s*mint/i,
    alsoAllowed: /peppermint|menthol|sucrose|sugar|starch/i,
    forms: ["tablet", "other"],
    uses: [
      {
        case: "everyday",
        evidence: "some",
        title: "Gentle scrub for steel, sinks and mugs",
        when: "Tea stains in mugs, marks on steel vessels, a grubby sink. It cleans; it doesn't disinfect.",
        steps: [
          { pict: "crush", text: "Crush 5–10 tablets into powder." },
          { pict: "dissolve", text: "Add a few drops of water to make a paste." },
          { pict: "wipe", text: "Rub with a damp sponge." },
          { pict: "rinse", text: "Rinse well; mint tablets leave a sugary film." },
        ],
        cautions: ["Test on a hidden spot of painted or polished surfaces first."],
        afterExpiry: KEEP,
        sources: [S.uwBakingSoda, S.ufBakingSoda, S.pubchemBicarb],
      },
      {
        case: "everyday",
        evidence: "some",
        title: "Odour absorber for a shoe rack, bin or fridge",
        when: "Small closed spaces that smell.",
        steps: [
          { pict: "crush", text: "Crush 10 tablets into powder." },
          { pict: "bottle", text: "Put it in an open dish or a cloth pouch." },
          { pict: "fridge", text: "Leave it in the fridge, shoe rack or bin." },
          { pict: "calendar", text: "Replace monthly." },
        ],
        cautions: ["If children can reach it, use a closed cloth pouch instead of an open dish."],
        afterExpiry: KEEP,
        sources: [S.uwBakingSoda, S.pubchemBicarb],
      },
    ],
  },
  {
    id: "paraffin",
    product: "Plain liquid paraffin (mineral oil), unflavoured",
    match: /liquid\s*paraffin|light\s*liquid\s*paraffin|mineral\s*oil/i,
    forms: ["other", "syrup"],
    uses: [
      {
        case: "everyday",
        evidence: "anecdotal",
        title: "Oil a wooden chopping board or spoon",
        when: "Dry, pale or cracking wood. Pharmacy-grade (IP) liquid paraffin is the same oil sold as board oil.",
        steps: [
          { pict: "rinse", text: "Wash and fully dry the board." },
          { pict: "dropper", text: "Pour a few drops on and spread with a cloth." },
          { pict: "wait", text: "Leave overnight to soak in." },
          { pict: "wipe", text: "Wipe off the extra. Repeat monthly." },
        ],
        cautions: ["Only plain, unflavoured liquid paraffin; not laxative mixes like Cremaffin."],
        afterExpiry: KEEP,
        sources: [S.boardOil, S.boardOilSteps],
      },
    ],
  },
  {
    id: "jelly",
    product: "Petroleum jelly (white soft paraffin, e.g. Vaseline)",
    match: /petroleum\s*jelly|white\s*soft\s*paraffin|yellow\s*soft\s*paraffin|vaseline/i,
    forms: ["cream", "other"],
    uses: [
      {
        case: "everyday",
        evidence: "anecdotal",
        title: "Stop rust on tools and free a stiff zip",
        when: "Scissors, cycle locks, tools you store for a while; a sticky zip or squeaky hinge.",
        steps: [
          { pict: "wipe", text: "Clean and dry the metal first." },
          { pict: "dropper", text: "Rub on a very thin layer." },
          { pict: "wipe", text: "Wipe off the extra so it doesn't collect dust." },
        ],
        cautions: ["A temporary fix: it attracts dirt, so wipe and reapply now and then."],
        afterExpiry: KEEP,
        sources: [S.jellyRust, S.jellyUses],
      },
    ],
  },
  {
    id: "charcoal",
    product: "Activated charcoal tablets",
    match: /activated\s*(charcoal|carbon)/i,
    uses: [
      {
        case: "everyday",
        evidence: "anecdotal",
        title: "Odour absorber for fridge or shoes",
        when: "Small closed spaces.",
        steps: [
          { pict: "crush", text: "Empty or crush into a small open dish or cloth pouch." },
          { pict: "fridge", text: "Place in the fridge or a shoe." },
          { pict: "calendar", text: "Replace monthly." },
        ],
        cautions: ["Mild effect.", "Never give it for a poisoning yourself: call 108 or poison control."],
        afterExpiry: KEEP,
        sources: [S.pubchemCarbon],
      },
    ],
  },
  {
    id: "ors",
    product: "ORS (oral rehydration salts)",
    match: /oral\s*rehydration|\bors\b|electral/i,
    alsoAllowed: /sodium\s*chloride|potassium\s*chloride|sodium\s*citrate|glucose|dextrose|trisodium/i,
    uses: [
      {
        case: "emergency",
        evidence: "strong",
        title: "Rehydrate someone with diarrhoea or vomiting",
        when: "Loose stools or vomiting. Very weak, confused or not passing urine: go to hospital.",
        steps: [
          { pict: "dissolve", text: "1 sachet in exactly 1 litre of clean water." },
          { pict: "bottle", text: "Sip 200–400 ml after each loose stool." },
          { pict: "wait", text: "If they vomit, wait 10 minutes, then sip slowly." },
          { pict: "calendar", text: "Throw away mixed ORS after 24 hours." },
        ],
        cautions: ["Don't make it stronger than the pack says."],
        afterExpiry: { ok: false, note: "Don't drink expired ORS. Return it." },
        sources: [S.msfOrs],
      },
    ],
  },
  {
    id: "glucose",
    product: "Glucose powder or tablets (e.g. Glucon-D)",
    match: /glucose|dextrose|glucon/i,
    alsoAllowed: /vitamin\s*c|ascorbic|calcium|vitamin\s*d|phosphorus/i,
    forms: ["other", "tablet"],
    uses: [
      {
        case: "emergency",
        evidence: "strong",
        title: "Low blood sugar in someone with diabetes",
        when: "Shaky, sweaty or confused, but awake and able to swallow. Unconscious: nothing by mouth, call 108.",
        steps: [
          { pict: "measure", text: "About 15 g: roughly 4 level teaspoons or 3–4 glucose tablets." },
          { pict: "dissolve", text: "Powder: stir into half a glass of water." },
          { pict: "wait", text: "Wait 15 minutes. Still unwell: give another 15 g." },
          { pict: "phone", text: "Not better after two rounds: call 108." },
        ],
        cautions: ["Never put anything in the mouth of someone drowsy or unconscious."],
        afterExpiry: { ok: true, note: "Glucose stays sugar after expiry; discard it if damp or caked." },
        sources: [S.hypo, S.hypoVa],
      },
    ],
  },
  {
    id: "aspirin",
    product: "Plain aspirin (e.g. Disprin, Ecosprin)",
    match: /aspirin|acetylsalicylic/i,
    alsoAllowed: /citric\s*acid|calcium\s*carbonate|starch/i,
    forms: ["tablet"],
    uses: [
      {
        case: "emergency",
        evidence: "strong",
        title: "Suspected heart attack, while waiting for the ambulance",
        when: "Crushing chest pain spreading to arm, jaw or back, with sweating or breathlessness.",
        steps: [
          { pict: "phone", text: "Call 108 first. Tell them you have aspirin." },
          { pict: "test", text: "Only if they're 16+, not allergic, no bleeding problem, and the operator agrees." },
          { pict: "crush", text: "Chew 300 mg slowly (one Disprin, or four 75 mg Ecosprin)." },
          { pict: "wait", text: "Keep them sitting, calm and still until help arrives." },
        ],
        cautions: [
          "UK guidance supports this; US guidance leaves it to the emergency operator. Ask them.",
          "Don't go searching for aspirin: getting help comes first.",
          "Plain or dispersible aspirin works fastest; if you only have coated tablets, chew them.",
        ],
        afterExpiry: { ok: false, note: "Use in-date aspirin for this. Return expired tablets." },
        sources: [S.bhf, S.sja, S.medlineHeart],
      },
    ],
  },
];

export type Purpose = "cleaning" | "garden" | "household";
export const PURPOSES: Purpose[] = ["cleaning", "garden", "household"];

/**
 * What a class of medicine must NOT be used for, and why. A limit only blocks what its evidence covers:
 * "no use for plants" blocks garden use, not cleaning. A danger to people or pets is a Hazard (a warning
 * shown next to any use), not a limit. Verified profiles are more specific and take precedence.
 */
export interface Limit {
  id: string;
  label: string;
  match: RegExp;
  category?: string;
  /** "all" = any use outside the body is harmful (environmental release, misuse). */
  blocks: Purpose[] | "all";
  reason: string;
  sources: Source[];
}

export const LIMITS: Limit[] = [
  {
    id: "antimicrobial",
    label: "Antibiotic, antifungal or antiviral",
    match:
      /cillin|mycin|micin|floxacin|cef|cycline|azithro|clarithro|metronidazole|tinidazole|ornidazole|nitrofurantoin|cotrimoxazole|sulfamethoxazole|trimethoprim|linezolid|clindamycin|penem|fluconazole|itraconazole|ketoconazole|terbinafine|clotrimazole|acyclovir|aciclovir|valacyclovir|oseltamivir|ivermectin|albendazole|clavulan/i,
    category: "antibiotic",
    blocks: "all",
    reason: "Any use outside the body releases it, and that breeds drug-resistant bacteria.",
    sources: [S.epaMeds, S.unep],
  },
  {
    id: "hormone",
    label: "Hormone or steroid",
    match:
      /levonorgestrel|ethinyl|estradiol|oestradiol|progesterone|norethisterone|thyroxine|levothyroxine|prednisolone|methylprednisolone|dexamethasone|hydrocortisone|betamethasone|deflazacort|testosterone|letrozole|clomiphene|cabergoline/i,
    blocks: "all",
    reason: "Released anywhere, tiny amounts disrupt fish and wildlife.",
    sources: [S.unep],
  },
  {
    id: "nsaid",
    label: "Anti-inflammatory painkiller",
    match:
      /diclofenac|aceclofenac|ibuprofen|naproxen|nimesulide|mefenamic|ketorolac|etoricoxib|piroxicam|indomethacin/i,
    blocks: "all",
    reason:
      "Any use outside the body washes it into water, where it harms wildlife (diclofenac residues killed millions of vultures in South Asia).",
    sources: [S.vultures, S.unep],
  },
  {
    id: "controlled",
    label: "Controlled or strong medicine",
    match:
      /tramadol|tapentadol|morphine|codeine|fentanyl|oxycodone|buprenorphine|alprazolam|clonazepam|diazepam|lorazepam|zolpidem|methylphenidate|pregabalin|gabapentin/i,
    category: "controlled",
    blocks: "all",
    reason: "It must go back so nobody else can take it.",
    sources: [S.cdsco],
  },
  {
    id: "aspirin",
    label: "Aspirin",
    match: /aspirin|acetylsalicylic/i,
    blocks: ["garden"],
    reason: "Extension experts found no benefit from aspirin sprays on plants, and too much yellows leaves.",
    sources: [S.aspirinExt, S.ufAspirin, S.aspirinPlants],
  },
  {
    id: "vitamin",
    label: "Vitamin",
    match:
      /folic|vitamin|ascorbic|ascorbate|cholecalciferol|tocopherol|b\s*complex|biotin|cyanocobalamin|methylcobalamin|riboflavin|thiamine|niacin|multivitamin/i,
    blocks: ["garden"],
    reason: "Healthy plants make their own vitamins; trials of vitamin B1 on plants found no benefit.",
    sources: [S.wsuB1, S.azB1],
  },
];

/** Forms that must go back whatever they contain: the container itself is the danger. */
const FORM_LIMITS: Record<string, Limit> = {
  injection: {
    id: "injection",
    label: "Injection, pen or needle",
    match: /$^/,
    blocks: "all",
    reason:
      "Needles and injectables are biomedical waste: hand them to a hospital or clinic's waste desk, never reuse them.",
    sources: [S.cdsco],
  },
  inhaler: {
    id: "inhaler",
    label: "Inhaler",
    match: /$^/,
    blocks: "all",
    reason: "Inhaler cans are pressurised: never puncture, burn or empty them. Return them for safe disposal.",
    sources: [S.cdsco],
  },
};

/** Dangers to people or pets: shown as a warning next to any use, never a reason to rule a use out. */
const HAZARDS: { match: RegExp; text: string }[] = [
  {
    match: /ferrous|ferric|\biron\b|carbonyl/i,
    text: "Iron tablets are a leading cause of fatal poisoning in toddlers: keep the strip locked away.",
  },
  { match: /paracetamol|acetaminophen/i, text: "Paracetamol is poisonous to cats and dogs." },
  { match: /aspirin|acetylsalicylic/i, text: "Never give aspirin to anyone under 16 unless a doctor says so." },
  { match: /potassium\s*permanganate|kmno4/i, text: "Crystals burn skin and are poisonous if swallowed." },
  { match: /isopropyl|surgical\s*spirit|ethanol|ethyl\s*alcohol/i, text: "Flammable, and poisonous to drink." },
];

export interface Plan {
  /** Verified uses for this exact product (may be empty). */
  uses: Use[];
  profile?: Profile;
  /** Limits that apply to its ingredients. */
  limits: Limit[];
  /** A limit that rules out every use (if any). */
  blockedBy?: Limit;
  /** Warnings to show next to any use. */
  hazards: string[];
  /** Purposes the AI may research (empty = don't research). */
  researchable: Purpose[];
  /** Whether research should run automatically when marked "not needed" (no verified answer yet). */
  autoResearch: boolean;
  /** One-line explanation when there are no verified uses. */
  note?: string;
}

type MedLike = { name: string; form?: string; category?: string; ingredients?: { name: string }[] };

const ingredientNames = (m: MedLike) => (m.ingredients?.length ? m.ingredients.map((i) => i.name) : [m.name]);

/** Decide what a logged medicine can be used for. */
export function planFor(m: MedLike): Plan {
  const names = ingredientNames(m);
  const text = [...names, m.name].join(" ");
  const limits = LIMITS.filter((l) => l.match.test(text));
  const byForm = m.form ? (FORM_LIMITS[m.form] as Limit | undefined) : undefined;
  if (byForm) limits.unshift(byForm);
  if (!limits.length) {
    // Category alone is only trusted for safety-critical classes (ingredients may be missing).
    const byCategory = LIMITS.find((l) => l.category && l.category === m.category && l.blocks === "all");
    if (byCategory) limits.push(byCategory);
  }
  const blockedBy = limits.find((l) => l.blocks === "all");
  const hazards = HAZARDS.filter((h) => h.match.test(text)).map((h) => h.text);
  const blockedPurposes = new Set(limits.flatMap((l) => (l.blocks === "all" ? PURPOSES : l.blocks)));
  const researchable = blockedBy ? [] : PURPOSES.filter((p) => !blockedPurposes.has(p));

  let profile: Profile | undefined;
  let note: string | undefined;
  for (const p of PROFILES) {
    if (!names.some((n) => p.match.test(n)) && !p.match.test(m.name)) continue;
    const extras = m.ingredients?.length
      ? names.filter((n) => !p.match.test(n) && !(p.alsoAllowed?.test(n) ?? false))
      : [];
    if (extras.length) continue; // a combination product: this profile doesn't describe it
    if (p.requires && m.ingredients?.length && !names.some((n) => p.requires!.test(n)) && !p.requires.test(m.name))
      continue;
    if (p.forms && m.form && !p.forms.includes(m.form)) {
      const kind = p.forms.includes("drops")
        ? "the liquid"
        : p.forms.includes("capsule")
          ? "tablets or capsules"
          : p.forms.includes("tablet")
            ? "tablets or powder"
            : "the plain product";
      note = `Its verified uses need ${kind}, not ${/^[aeiou]/.test(m.form) ? "an" : "a"} ${m.form}.`;
      break;
    }
    profile = p;
    break;
  }

  // A verified profile is specific evidence, so it overrides a general class limit on the same purpose.
  const uses = profile?.uses ?? [];
  const verified = new Set(uses.map((u) => u.purpose).filter(Boolean));
  for (let i = limits.length - 1; i >= 0; i--) {
    const b = limits[i].blocks;
    if (b !== "all" && b.every((x) => verified.has(x as "garden"))) limits.splice(i, 1);
  }
  if (!uses.length && blockedBy) note = blockedBy.reason;
  else if (!uses.length && !note && limits.length) note = limits.map((l) => l.reason).join(" ");
  return { uses, profile, limits, blockedBy, hazards, researchable, autoResearch: researchable.length > 0, note };
}

/** Result of AI research on a medicine, stored on the medicine. */
export interface AiUse {
  title: string;
  purpose: Purpose;
  steps: Step[];
  cautions: string[];
  evidence: { ingredient: string; quote: string; url: string }[];
}

export interface Research {
  at: number;
  status: "done" | "error";
  uses: AiUse[];
  summary: string;
  error?: string;
  /** Which model answered; a "lite" backup model is less thorough. */
  model?: string;
  /** Ingredients found in the medicine database when the medicine was logged without them. */
  ingredients?: { name: string; mg?: number }[];
}

/** Compact version of the rules for the AI assistant's system prompt. */
export function assistantReuseRules() {
  const profiles = PROFILES.map(
    (p) =>
      `- ${p.product}:\n` +
      p.uses
        .map(
          (u) =>
            `  ${u.case === "emergency" ? "EMERGENCY" : "Everyday"} (${u.evidence} evidence): ${u.title}. When: ${u.when} Steps: ${u.steps.map((s) => s.text).join(" ")} Cautions: ${u.cautions.join(" ")} After expiry: ${u.afterExpiry.note}`,
        )
        .join("\n"),
  ).join("\n");
  const limits = [...Object.values(FORM_LIMITS), ...LIMITS]
    .map(
      (l) =>
        `- ${l.label}: ${l.blocks === "all" ? "no use at all outside the body" : `not for ${l.blocks.join(", ")} use`}. ${l.reason}`,
    )
    .join("\n");
  const hazards = HAZARDS.map((h) => `- ${h.text}`).join("\n");
  return `Using a medicine for another purpose (only when the student asks, e.g. near expiry or not needed):
Verified uses. Give the steps exactly as written; for emergencies, say to call 108 first where relevant:
${profiles}
Limits. A limit rules out only what it says; other purposes may still be fine:
${limits}
Hazards are warnings to mention next to a use, not reasons to refuse one:
${hazards}
Always say how strong the evidence is (strong / some / anecdotal); never present anecdotal uses as proven.
For anything not covered, don't invent steps. Say MedCycle researches it (from PubChem) when they mark it "Not needed" on the Medicines page, and the result appears in Treatment lab. If something has no use, say to return it via the Dispose & return tab. Never suggest giving prescription medicines to other people.`;
}
