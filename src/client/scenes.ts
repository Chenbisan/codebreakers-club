// Point-and-click scenes. Each scene is one wall of the clubhouse, drawn as an
// inline SVG (viewBox 1000x600). Clickable objects are <g data-spot="..."> groups.
// Spot ids are referenced by room content (clue.spot / puzzle.lockSpot);
// tests/clubhouse.test.ts checks every referenced spot exists here.
// This module is DOM-free on purpose so it can be imported by tests.

export interface SpotDef {
  id: string;
  label: string;
  /** Text shown when the spot has nothing to do with any puzzle for this player. */
  idle: string;
}

export interface SceneDef {
  id: string;
  title: string;
  /** Position on the map (floor plan) overlay. */
  wall: "north" | "east" | "south" | "west";
  spots: SpotDef[];
  svg: string;
}

const W = 1000;
const H = 600;

// ---- shared backdrop pieces ------------------------------------------------

const wall = `
  <rect width="${W}" height="430" fill="var(--wall)"/>
  <g opacity=".5">${Array.from({ length: 21 }, (_, i) => `<rect x="${i * 50}" width="22" height="430" fill="var(--wall-stripe)"/>`).join("")}</g>
  <rect y="0" width="${W}" height="26" fill="var(--rind)"/>
  <rect y="26" width="${W}" height="8" fill="var(--rind-pale)"/>
  ${lights()}
  <rect y="430" width="${W}" height="170" fill="var(--wood)"/>
  ${Array.from({ length: 6 }, (_, i) => `<line x1="0" x2="${W}" y1="${458 + i * 28}" y2="${458 + i * 28}" stroke="var(--wood-dark)" stroke-width="3" opacity=".35"/>`).join("")}
  <rect y="420" width="${W}" height="16" fill="var(--rind-deep)"/>`;

function lights() {
  const bulbs = Array.from({ length: 13 }, (_, i) => {
    const x = 40 + i * 77;
    const y = 52 + Math.sin(i * 0.9) * 6 + (i % 2) * 6;
    const fill = i % 2 ? "var(--melon)" : "var(--rind-light)";
    return `<circle cx="${x}" cy="${y}" r="7" fill="${fill}" class="bulb" style="animation-delay:${(i % 4) * 0.4}s"/>`;
  }).join("");
  return `<path d="M0 46 Q 250 70 500 50 T 1000 52" fill="none" stroke="var(--seed)" stroke-width="2" opacity=".5"/>${bulbs}`;
}

const seeds = (cx: number, cy: number, r: number, n: number, start = Math.PI * 1.15, end = Math.PI * 1.85) =>
  Array.from({ length: n }, (_, i) => {
    const a = start + ((end - start) * (i + 0.5)) / n;
    const rr = r * (0.55 + 0.2 * (i % 2));
    return `<ellipse cx="${cx + Math.cos(a) * rr}" cy="${cy + Math.sin(a) * rr}" rx="4" ry="7" fill="var(--seed)" transform="rotate(${(a * 180) / Math.PI + 90} ${cx + Math.cos(a) * rr} ${cy + Math.sin(a) * rr})"/>`;
  }).join("");

/** Watermelon slice (half-disc, flat side up). */
const slice = (cx: number, cy: number, r: number) => `
  <path d="M${cx - r} ${cy} A ${r} ${r} 0 0 0 ${cx + r} ${cy} Z" fill="var(--rind)"/>
  <path d="M${cx - r * 0.9} ${cy} A ${r * 0.9} ${r * 0.9} 0 0 0 ${cx + r * 0.9} ${cy} Z" fill="var(--rind-pale)"/>
  <path d="M${cx - r * 0.82} ${cy} A ${r * 0.82} ${r * 0.82} 0 0 0 ${cx + r * 0.82} ${cy} Z" fill="var(--melon)"/>
  ${seeds(cx, cy, r, 7, Math.PI * 0.15, Math.PI * 0.85)}`;

const pennant = (x: number, y: number, letters: string) =>
  [...letters]
    .map((ch, i) => {
      if (ch === " ") return "";
      const px = x + i * 44;
      const fill = i % 2 ? "var(--rind)" : "var(--melon)";
      return `<path d="M${px} ${y} h40 l-20 46 z" fill="${fill}"/><text x="${px + 20}" y="${y + 22}" text-anchor="middle" font-size="18" font-weight="800" fill="var(--cream)" font-family="var(--font-display)">${ch}</text>`;
    })
    .join("") + `<line x1="${x - 10}" x2="${x + letters.length * 44 + 6}" y1="${y}" y2="${y}" stroke="var(--seed)" stroke-width="2"/>`;

// ---- scenes ----------------------------------------------------------------

const door: SceneDef = {
  id: "door",
  title: "The Pink Door",
  wall: "south",
  spots: [
    { id: "door", label: "The pink door", idle: "The door to Eve's backyard. Someone painted a tiny watermelon on the knob." },
    { id: "mail-basket", label: "Mail basket", idle: "Eve's mom drops the club's mail in here." },
    { id: "clock", label: "Watermelon clock", idle: "Tick... tick... nope, it's stopped." },
  ],
  svg: `${wall}
    ${pennant(590, 92, "CODE CLUB")}
    <text x="295" y="105" text-anchor="middle" font-size="16" fill="var(--seed)" font-family="var(--font-display)" font-weight="700">MEMBERS ONLY</text>
    <g data-spot="door" class="spot">
      <rect x="170" y="110" width="250" height="320" rx="8" fill="var(--rind-deep)"/>
      <rect x="184" y="122" width="222" height="300" rx="6" fill="var(--melon)"/>
      <rect x="204" y="142" width="182" height="120" rx="6" fill="var(--melon-deep)" opacity=".55"/>
      <rect x="204" y="282" width="182" height="120" rx="6" fill="var(--melon-deep)" opacity=".55"/>
      <circle cx="380" cy="290" r="11" fill="var(--gold)"/>
      <rect x="244" y="186" width="102" height="54" rx="6" fill="var(--paper)" transform="rotate(-3 295 213)"/>
      <text x="295" y="219" text-anchor="middle" font-size="18" font-weight="800" fill="var(--rind-deep)" font-family="var(--font-display)" transform="rotate(-3 295 213)">KNOCK 3x</text>
    </g>
    <g data-spot="clock" class="spot">
      <g transform="translate(0 -40)">
        ${slice(760, 260, 120)}
        <line x1="760" y1="262" x2="760" y2="330" stroke="var(--seed)" stroke-width="7" stroke-linecap="round" transform="rotate(30 760 262)"/>
        <line x1="760" y1="262" x2="760" y2="352" stroke="var(--seed)" stroke-width="4" stroke-linecap="round" transform="rotate(-10 760 262)"/>
        <circle cx="760" cy="262" r="8" fill="var(--seed)"/>
      </g>
    </g>
    <ellipse cx="300" cy="520" rx="170" ry="38" fill="var(--rind)" opacity=".85"/>
    <ellipse cx="300" cy="520" rx="130" ry="26" fill="var(--melon)" opacity=".9"/>
    <g data-spot="mail-basket" class="spot">
      <g class="mail-envelopes">
        <rect x="488" y="372" width="74" height="48" rx="3" fill="var(--paper)" transform="rotate(-12 525 396)"/>
        <path d="M490 380 l36 22 l36 -30" fill="none" stroke="var(--melon-deep)" stroke-width="3" transform="rotate(-12 525 396)"/>
        <rect x="532" y="366" width="74" height="48" rx="3" fill="var(--rind-pale)" transform="rotate(9 569 390)"/>
        <circle cx="586" cy="378" r="7" fill="var(--melon)" transform="rotate(9 569 390)"/>
      </g>
      <path d="M470 410 h160 l-16 86 h-128 z" fill="var(--wicker)"/>
      ${[0, 1, 2, 3].map((i) => `<line x1="${474 + i * 2}" x2="${626 - i * 2}" y1="${426 + i * 18}" y2="${426 + i * 18}" stroke="var(--wood-dark)" stroke-width="3" opacity=".5"/>`).join("")}
      <rect x="462" y="402" width="176" height="14" rx="7" fill="var(--wood-dark)"/>
      <path d="M500 404 q 50 -60 100 0" fill="none" stroke="var(--wood-dark)" stroke-width="7"/>
    </g>`,
};

const desk: SceneDef = {
  id: "desk",
  title: "The Desk",
  wall: "west",
  spots: [
    { id: "whiteboard", label: "Whiteboard", idle: "Last week's snack schedule. Jonah owes everyone gummy worms." },
    { id: "notebook", label: "Club notebook", idle: "Doodles of watermelons wearing sunglasses." },
  ],
  svg: `${wall}
    <g data-spot="whiteboard" class="spot">
      <rect x="250" y="90" width="500" height="250" rx="6" fill="var(--rind-deep)"/>
      <rect x="262" y="102" width="476" height="226" fill="var(--paper)"/>
      <ellipse cx="500" cy="200" rx="200" ry="56" fill="none" stroke="var(--rind)" stroke-width="5"/>
      <ellipse cx="502" cy="203" rx="208" ry="60" fill="none" stroke="var(--rind)" stroke-width="3"/>
      ${[0, 1].map((i) => `<path d="M${340 + i * 30} ${190 + i * 22} q 30 -16 60 0 t 60 0 t 60 0 t 60 0" fill="none" stroke="var(--seed)" stroke-width="4" stroke-linecap="round"/>`).join("")}
      <rect x="300" y="328" width="400" height="12" fill="var(--rind-pale)"/>
      <rect x="600" y="320" width="40" height="10" rx="3" fill="var(--melon)"/>
    </g>
    <rect x="150" y="380" width="700" height="30" rx="4" fill="var(--wood-dark)"/>
    <rect x="180" y="410" width="24" height="120" fill="var(--wood-dark)"/>
    <rect x="796" y="410" width="24" height="120" fill="var(--wood-dark)"/>
    <g data-spot="notebook" class="spot">
      <path d="M300 378 l90 -26 l90 26 l-90 10 z" fill="var(--melon)"/>
      <path d="M306 374 l84 -20 l84 20 l-84 8 z" fill="var(--paper)"/>
      <line x1="390" y1="354" x2="390" y2="384" stroke="var(--melon-deep)" stroke-width="3"/>
      ${[0, 1, 2].map((i) => `<line x1="${330 + i * 6}" x2="${380}" y1="${370 - i * 5}" y2="${366 - i * 5}" stroke="var(--ink-purple)" stroke-width="2"/>`).join("")}
    </g>
    <rect x="620" y="320" width="44" height="60" rx="6" fill="var(--rind)"/>
    <line x1="630" y1="320" x2="622" y2="292" stroke="var(--gold)" stroke-width="6"/>
    <line x1="644" y1="320" x2="650" y2="286" stroke="var(--melon-deep)" stroke-width="6"/>
    <line x1="654" y1="320" x2="668" y2="296" stroke="var(--ink-purple)" stroke-width="6"/>`,
};

const windowScene: SceneDef = {
  id: "window",
  title: "The Window",
  wall: "north",
  spots: [
    { id: "window", label: "Window to Eve's house", idle: "Eve's house. Her mom is watching a cooking show." },
    { id: "walkie", label: "Walkie-talkie charger", idle: "Both walkies are charging. Channel 7, obviously." },
  ],
  svg: `${wall}
    <g data-spot="window" class="spot">
      <rect x="230" y="90" width="420" height="290" rx="8" fill="var(--rind-deep)"/>
      <rect x="246" y="106" width="388" height="258" fill="var(--sky)"/>
      <circle cx="580" cy="150" r="22" fill="var(--cream)" opacity=".9"/>
      ${[[290, 140], [340, 180], [470, 128], [520, 200], [610, 230]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.5" fill="var(--cream)"/>`).join("")}
      <path d="M300 364 v-120 l100 -60 l100 60 v120 z" fill="var(--house)"/>
      <rect x="330" y="270" width="40" height="40" fill="var(--house-window)"/>
      <rect x="430" y="270" width="40" height="40" fill="var(--house-window)"/>
      <rect x="380" y="214" width="40" height="34" data-lamp="window" fill="var(--house-window)"/>
      <path d="M500 364 v-70 h130 v70 z" fill="var(--hedge)"/>
      <line x1="440" y1="106" x2="440" y2="364" stroke="var(--rind-deep)" stroke-width="10"/>
      <line x1="246" y1="235" x2="634" y2="235" stroke="var(--rind-deep)" stroke-width="10"/>
      <path d="M230 90 q -40 140 -10 290 h40 q -20 -150 10 -290 z" fill="var(--melon)" opacity=".9"/>
      <path d="M650 90 q 40 140 10 290 h-40 q 20 -150 -10 -290 z" fill="var(--melon)" opacity=".9"/>
    </g>
    <rect x="720" y="300" width="200" height="18" rx="4" fill="var(--wood-dark)"/>
    <g data-spot="walkie" class="spot">
      <rect x="745" y="262" width="150" height="40" rx="8" fill="var(--seed)"/>
      <rect x="765" y="196" width="44" height="80" rx="8" fill="var(--rind)"/>
      <rect x="830" y="196" width="44" height="80" rx="8" fill="var(--melon)"/>
      <line x1="775" y1="196" x2="775" y2="150" stroke="var(--seed)" stroke-width="6" stroke-linecap="round"/>
      <line x1="864" y1="196" x2="864" y2="150" stroke="var(--seed)" stroke-width="6" stroke-linecap="round"/>
      <rect x="772" y="212" width="30" height="20" rx="3" fill="var(--rind-pale)"/>
      <rect x="837" y="212" width="30" height="20" rx="3" fill="var(--rind-pale)"/>
      <circle cx="820" cy="282" r="5" fill="var(--rind-light)"/>
      <rect x="742" y="240" width="38" height="30" fill="var(--paper)" transform="rotate(-10 760 255)"/>
      <circle cx="756" cy="246" r="6" fill="var(--melon-deep)"/>
    </g>
    <rect x="214" y="380" width="452" height="18" rx="4" fill="var(--rind-pale)" stroke="var(--rind-deep)" stroke-width="3"/>
    <rect x="300" y="352" width="34" height="28" rx="4" fill="var(--melon)"/>
    <path d="M296 352 q 21 -40 42 0" fill="var(--rind)"/>`,
};

const lounge: SceneDef = {
  id: "lounge",
  title: "The Lounge",
  wall: "east",
  spots: [
    { id: "roster", label: "Framed club roster", idle: "Every member's signature. One is just a drawing of a cat." },
    { id: "snacks", label: "Snack shelf", idle: "Chips, juice boxes, and an alarming number of sour candies." },
    { id: "beanbag", label: "Watermelon beanbag", idle: "The comfiest seat in the clubhouse. There's a green lockbox tucked underneath." },
  ],
  svg: `${wall}
    <g data-spot="roster" class="spot">
      <rect x="120" y="100" width="230" height="190" rx="4" fill="var(--gold)"/>
      <rect x="134" y="114" width="202" height="162" fill="var(--paper)"/>
      <text x="235" y="146" text-anchor="middle" font-size="20" font-weight="800" fill="var(--melon-deep)" font-family="var(--font-display)">ROSTER</text>
      ${[0, 1, 2, 3].map((i) => `<line x1="152" x2="${318 - (i % 2) * 30}" y1="${172 + i * 24}" y2="${172 + i * 24}" stroke="var(--seed)" stroke-width="3" opacity=".6"/>`).join("")}
    </g>
    <g data-spot="snacks" class="spot">
      <rect x="640" y="130" width="250" height="14" fill="var(--wood-dark)"/>
      <rect x="640" y="240" width="250" height="14" fill="var(--wood-dark)"/>
      <rect x="660" y="76" width="56" height="54" rx="6" fill="var(--gold)"/>
      <rect x="726" y="90" width="34" height="40" fill="var(--rind-light)"/>
      <rect x="766" y="90" width="34" height="40" fill="var(--melon)"/>
      <rect x="810" y="70" width="60" height="60" rx="30" fill="var(--ink-purple)" opacity=".85"/>
      <rect x="660" y="188" width="90" height="52" rx="4" fill="var(--melon-deep)"/>
      <rect x="760" y="196" width="40" height="44" fill="var(--rind)"/>
      <rect x="808" y="196" width="40" height="44" fill="var(--gold)"/>
      <rect x="852" y="150" width="12" height="96" fill="var(--wood)" stroke="var(--wood-dark)" stroke-width="2" transform="rotate(8 858 198)"/>
    </g>
    <g data-spot="beanbag" class="spot">
      <ellipse cx="560" cy="470" rx="190" ry="90" fill="var(--rind)"/>
      <ellipse cx="560" cy="452" rx="168" ry="70" fill="var(--rind-pale)"/>
      <ellipse cx="560" cy="440" rx="150" ry="58" fill="var(--melon)"/>
      ${seeds(560, 430, 120, 9, Math.PI * 0.05, Math.PI * 0.95)}
      <rect x="380" y="500" width="110" height="64" rx="6" fill="var(--rind-deep)"/>
      <rect x="392" y="512" width="86" height="40" rx="4" fill="var(--rind)"/>
      <circle cx="435" cy="532" r="14" fill="var(--gold)"/>
      <circle cx="435" cy="532" r="5" fill="var(--seed)"/>
    </g>`,
};

export const SCENES: SceneDef[] = [door, desk, windowScene, lounge];

export const SPOTS: Record<string, SpotDef & { scene: string }> = Object.fromEntries(
  SCENES.flatMap((s) => s.spots.map((sp) => [sp.id, { ...sp, scene: s.id }])),
);

export const VIEWBOX = `0 0 ${W} ${H}`;
