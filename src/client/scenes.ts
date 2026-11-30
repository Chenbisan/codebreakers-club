// Point-and-click scenes. Each scene is one wall of the clubhouse, drawn as an
// inline SVG (viewBox 1000x600) in a cel-shaded cartoon style: dark outlines,
// flat base colors with a shade and a highlight, soft drop shadows, and a
// one-point-perspective room (ceiling, side walls, receding floor).
// Clickable objects are <g data-spot="..."> groups. Spot ids are referenced by
// room content (clue.spot / puzzle.lockSpot); tests/cases.test.ts checks every
// referenced spot exists here. This module is DOM-free on purpose so it can be
// imported by tests.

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

// ---- palette (scene art uses fixed colors; UI chrome uses CSS tokens) ------

const C = {
  line: "#3d2630",
  melon: "#ff5c8a",
  melonShade: "#e03c6b",
  melonLight: "#ff9cb7",
  rind: "#3fa34d",
  rindShade: "#257a37",
  rindLight: "#86d673",
  rindPale: "#e2f6d6",
  seed: "#2a2024",
  wood: "#d39860",
  woodShade: "#a96e3d",
  woodDark: "#7a4a28",
  woodLight: "#ebbd88",
  paper: "#fffdf6",
  paperShade: "#efe6d2",
  gold: "#f5b731",
  goldShade: "#c98a12",
  goldLight: "#ffe08a",
  purple: "#8a5cf5",
  blue: "#3c8fd6",
  metal: "#c9cfd8",
  metalShade: "#8e97a6",
  night: "#22305f",
  warm: "#ffd56b",
};

/** Standard cartoon outline. */
const ol = (w = 3) => `stroke="${C.line}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;

// ---- room geometry (one-point perspective) ---------------------------------
// Back wall spans x 90..910, y 40..440. Vanishing point sits at the room's eye level.

const BACK = { l: 90, r: 910, t: 40, b: 440 };
const VP = { x: 500, y: 250 };

/** Project a point on the back wall's bottom edge down to the canvas bottom. */
const toFront = (x: number) => VP.x + (x - VP.x) * ((H - VP.y) / (BACK.b - VP.y));

const DEFS = `
<defs>
  <pattern id="s-paper" width="64" height="64" patternUnits="userSpaceOnUse">
    <rect width="64" height="64" fill="#ffeaf0"/>
    <rect width="28" height="64" fill="#ffdce6"/>
    <g transform="translate(46 22)">
      <path d="M-8 0 A8 8 0 0 0 8 0 Z" fill="${C.rindLight}"/>
      <path d="M-6 0 A6 6 0 0 0 6 0 Z" fill="#ff9db6"/>
      <circle cx="-2" cy="2.5" r="0.9" fill="${C.seed}"/><circle cx="2" cy="2.5" r="0.9" fill="${C.seed}"/>
    </g>
    <circle cx="46" cy="50" r="1.6" fill="#ffc2d3"/>
  </pattern>
  <linearGradient id="s-wallshade" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#7a2848" stop-opacity=".28"/>
    <stop offset=".22" stop-color="#7a2848" stop-opacity="0"/>
    <stop offset=".86" stop-color="#7a2848" stop-opacity="0"/>
    <stop offset="1" stop-color="#7a2848" stop-opacity=".18"/>
  </linearGradient>
  <linearGradient id="s-floor" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#a86f3f"/>
    <stop offset="1" stop-color="#dfa772"/>
  </linearGradient>
  <linearGradient id="s-ceiling" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#8f5a31"/>
    <stop offset="1" stop-color="#b47a47"/>
  </linearGradient>
  <radialGradient id="s-vignette" cx=".5" cy=".45" r=".75">
    <stop offset=".55" stop-color="#2a0f1c" stop-opacity="0"/>
    <stop offset="1" stop-color="#2a0f1c" stop-opacity=".38"/>
  </radialGradient>
  <radialGradient id="s-warmglow" cx=".5" cy=".5" r=".5">
    <stop offset="0" stop-color="#fff2b0" stop-opacity=".75"/>
    <stop offset="1" stop-color="#fff2b0" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="s-melonball" cx=".38" cy=".3" r=".75">
    <stop offset="0" stop-color="${C.melonLight}"/>
    <stop offset=".55" stop-color="${C.melon}"/>
    <stop offset="1" stop-color="${C.melonShade}"/>
  </radialGradient>
  <linearGradient id="s-rindband" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${C.rindLight}"/>
    <stop offset=".5" stop-color="${C.rind}"/>
    <stop offset="1" stop-color="${C.rindShade}"/>
  </linearGradient>
  <linearGradient id="s-doorlit" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="${C.melonLight}"/>
    <stop offset=".35" stop-color="${C.melon}"/>
    <stop offset="1" stop-color="${C.melonShade}"/>
  </linearGradient>
  <linearGradient id="s-gold" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${C.goldLight}"/>
    <stop offset=".5" stop-color="${C.gold}"/>
    <stop offset="1" stop-color="${C.goldShade}"/>
  </linearGradient>
  <linearGradient id="s-metal" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#eef1f5"/>
    <stop offset=".5" stop-color="${C.metal}"/>
    <stop offset="1" stop-color="${C.metalShade}"/>
  </linearGradient>
  <linearGradient id="s-woodtop" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${C.woodLight}"/>
    <stop offset="1" stop-color="${C.wood}"/>
  </linearGradient>
  <linearGradient id="s-night" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#18214a"/>
    <stop offset="1" stop-color="#4a5ea8"/>
  </linearGradient>
  <linearGradient id="s-glass" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#ffffff" stop-opacity=".22"/>
    <stop offset=".5" stop-color="#ffffff" stop-opacity="0"/>
  </linearGradient>
  <filter id="s-drop" x="-30%" y="-30%" width="160%" height="170%">
    <feDropShadow dx="5" dy="9" stdDeviation="5" flood-color="#5a1f36" flood-opacity=".28"/>
  </filter>
  <filter id="s-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>
  <filter id="s-grain" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch" result="n"/>
    <feColorMatrix in="n" type="saturate" values="0"/>
  </filter>
  <clipPath id="s-floorclip"><path d="M${BACK.l} ${BACK.b} H${BACK.r} L${W} ${H} H0 Z"/></clipPath>
</defs>`;

// ---- shared room shell -----------------------------------------------------

function room(): string {
  const { l, r, t, b } = BACK;
  // Floor planks converge on the vanishing point; seams get closer toward the wall.
  const planks = Array.from({ length: 19 }, (_, i) => {
    const x = l + i * ((r - l) / 18);
    return `<line x1="${x}" y1="${b}" x2="${toFront(x)}" y2="${H}" stroke="${C.woodDark}" stroke-width="2" opacity=".35"/>`;
  }).join("");
  const seams = [452, 468, 489, 516, 552]
    .map((y, i) => {
      const off = (i * 37) % 90;
      return Array.from({ length: 12 }, (_, k) => {
        const x = off + k * 95;
        return `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + 10 + i * 4}" stroke="${C.woodDark}" stroke-width="2" opacity=".3"/>`;
      }).join("") + `<line x1="0" x2="${W}" y1="${y}" y2="${y}" stroke="${C.woodDark}" stroke-width="1.5" opacity=".18"/>`;
    })
    .join("");
  const ceilingBoards = Array.from({ length: 13 }, (_, i) => {
    const x = l + i * ((r - l) / 12);
    const x0 = VP.x + (x - VP.x) * ((0 - VP.y) / (t - VP.y));
    return `<line x1="${x}" y1="${t}" x2="${x0}" y2="0" stroke="${C.woodDark}" stroke-width="2" opacity=".4"/>`;
  }).join("");
  return `${DEFS}
  <path d="M0 0 H${W} L${r} ${t} H${l} Z" fill="url(#s-ceiling)"/>
  ${ceilingBoards}
  <rect x="${l}" y="${t}" width="${r - l}" height="${b - t}" fill="url(#s-paper)"/>
  <rect x="${l}" y="${t}" width="${r - l}" height="${b - t}" fill="url(#s-wallshade)"/>
  <path d="M0 0 L${l} ${t} V${b} L0 ${H} Z" fill="url(#s-paper)"/>
  <path d="M0 0 L${l} ${t} V${b} L0 ${H} Z" fill="#6b2140" opacity=".2"/>
  <path d="M${W} 0 L${r} ${t} V${b} L${W} ${H} Z" fill="url(#s-paper)"/>
  <path d="M${W} 0 L${r} ${t} V${b} L${W} ${H} Z" fill="#6b2140" opacity=".26"/>
  <path d="M${l} ${b} H${r} L${W} ${H} H0 Z" fill="url(#s-floor)"/>
  <g clip-path="url(#s-floorclip)">${planks}${seams}
    <ellipse cx="230" cy="520" rx="9" ry="3" fill="${C.woodDark}" opacity=".35"/>
    <ellipse cx="760" cy="480" rx="7" ry="2.5" fill="${C.woodDark}" opacity=".35"/>
  </g>
  <path d="M${l} ${b - 16} H${r} V${b} H${l} Z" fill="${C.rind}" ${ol(2)}/>
  <rect x="${l}" y="${b - 16}" width="${r - l}" height="4" fill="${C.rindLight}"/>
  <path d="M0 ${H - 30} L${l} ${b - 16} V${b} L0 ${H} Z" fill="${C.rindShade}"/>
  <path d="M${W} ${H - 30} L${r} ${b - 16} V${b} L${W} ${H} Z" fill="${C.rindShade}"/>
  <path d="M${l} ${t} V${b}" ${ol(2)} opacity=".45"/>
  <path d="M${r} ${t} V${b}" ${ol(2)} opacity=".45"/>
  <path d="M0 0 L${l} ${t} H${r} L${W} 0" fill="none" stroke="${C.woodDark}" stroke-width="10"/>
  <path d="M0 0 L${l} ${t} H${r} L${W} 0" fill="none" ${ol(2.5)}/>
  ${stringLights()}`;
}

function stringLights(): string {
  const pts = Array.from({ length: 15 }, (_, i) => {
    const x = BACK.l + 20 + i * 56;
    const y = 58 + Math.sin((i / 14) * Math.PI) * 26 + (i % 2) * 4;
    return [x, y] as const;
  });
  const wire = `M${pts.map(([x, y]) => `${x} ${y}`).join(" L")}`;
  const bulbs = pts
    .map(([x, y], i) => {
      const fill = i % 2 ? C.melon : C.rindLight;
      return `<g class="bulb" style="animation-delay:${(i % 4) * 0.4}s">
        <circle cx="${x}" cy="${y + 9}" r="12" fill="${fill}" opacity=".35" filter="url(#s-blur)"/>
        <rect x="${x - 3}" y="${y - 1}" width="6" height="5" fill="${C.seed}"/>
        <ellipse cx="${x}" cy="${y + 10}" rx="5.5" ry="7" fill="${fill}" ${ol(1.5)}/>
        <ellipse cx="${x - 1.8}" cy="${y + 7.5}" rx="1.6" ry="2.4" fill="#fff" opacity=".8"/>
      </g>`;
    })
    .join("");
  return `<g data-fun="flash"><path d="${wire}" fill="none" stroke="${C.seed}" stroke-width="2" opacity=".7"/>${bulbs}</g>`;
}

/** Darkened edges + paper grain, drawn last. Never intercepts clicks. */
const overlay = () => `
  <g pointer-events="none">
    <rect width="${W}" height="${H}" fill="url(#s-vignette)"/>
    <rect width="${W}" height="${H}" filter="url(#s-grain)" opacity=".07" style="mix-blend-mode:multiply"/>
  </g>`;

/** Soft contact shadow on the floor under an object. */
const floorShadow = (cx: number, cy: number, rx: number, ry: number, o = 0.35) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#3a1a12" opacity="${o}" filter="url(#s-blur)"/>`;

// ---- reusable props --------------------------------------------------------

const seedsOnArc = (cx: number, cy: number, r: number, n: number, a0: number, a1: number, scale = 1) =>
  Array.from({ length: n }, (_, i) => {
    const a = a0 + ((a1 - a0) * (i + 0.5)) / n;
    const rr = r * (0.5 + 0.22 * (i % 2));
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    const deg = (a * 180) / Math.PI + 90;
    return `<g transform="translate(${x} ${y}) rotate(${deg}) scale(${scale})">
      <path d="M0 -7 C4 -3 4 4 0 7 C-4 4 -4 -3 0 -7 Z" fill="${C.seed}"/>
      <ellipse cx="-1.2" cy="-2.5" rx="1" ry="2" fill="#fff" opacity=".55"/>
    </g>`;
  }).join("");

/** Watermelon slice, flat edge up. */
function melonSlice(cx: number, cy: number, r: number): string {
  return `
    <path d="M${cx - r} ${cy} A${r} ${r} 0 0 0 ${cx + r} ${cy} Z" fill="url(#s-rindband)" ${ol()}/>
    <path d="M${cx - r * 0.9} ${cy} A${r * 0.9} ${r * 0.9} 0 0 0 ${cx + r * 0.9} ${cy} Z" fill="${C.rindPale}"/>
    <path d="M${cx - r * 0.82} ${cy} A${r * 0.82} ${r * 0.82} 0 0 0 ${cx + r * 0.82} ${cy} Z" fill="url(#s-melonball)"/>
    <path d="M${cx - r * 0.7} ${cy + r * 0.12} A${r * 0.7} ${r * 0.7} 0 0 0 ${cx - r * 0.1} ${cy + r * 0.68}" fill="none" stroke="#fff" stroke-width="${r * 0.05}" stroke-linecap="round" opacity=".35"/>
    ${seedsOnArc(cx, cy, r, 7, Math.PI * 0.14, Math.PI * 0.86, r / 110)}
    <path d="M${cx - r} ${cy} H${cx + r}" ${ol()}/>`;
}

function stickyNote(x: number, y: number, rot: number, color: string, lines = 2): string {
  return `<g data-fun="wiggle"><g transform="rotate(${rot} ${x + 22} ${y + 22})" filter="url(#s-drop)">
    <rect x="${x}" y="${y}" width="44" height="44" fill="${color}" ${ol(2)}/>
    <path d="M${x + 44} ${y + 34} L${x + 34} ${y + 44} L${x + 34} ${y + 34} Z" fill="#000" opacity=".12"/>
    ${Array.from({ length: lines }, (_, i) => `<line x1="${x + 7}" x2="${x + 36 - i * 8}" y1="${y + 14 + i * 10}" y2="${y + 14 + i * 10}" stroke="${C.line}" stroke-width="2" opacity=".5"/>`).join("")}
  </g></g>`;
}

/** A picture hung on the left side wall, skewed into perspective. */
function sideWallPoster(side: "left" | "right", inner: string): string {
  // Map a 100x130 poster onto the side wall plane.
  const m = side === "left" ? "matrix(0.42 0.2 0 1 22 150)" : `matrix(0.42 -0.2 0 1 ${W - 64} 170)`;
  return `<g data-fun="wiggle"><g transform="${m}" filter="url(#s-drop)">${inner}</g></g>`;
}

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
  svg: `${room()}
    ${sideWallPoster(
      "left",
      `<rect width="100" height="130" fill="${C.paper}" ${ol(3)}/>
       <rect x="8" y="8" width="84" height="40" fill="${C.melon}"/>
       <text x="50" y="35" text-anchor="middle" font-size="18" font-weight="800" fill="#fff" font-family="var(--font-display)">TOP</text>
       <text x="50" y="72" text-anchor="middle" font-size="18" font-weight="800" fill="${C.rindShade}" font-family="var(--font-display)">SECRET</text>
       <path d="M20 95 h60 M20 108 h44" ${ol(3)} opacity=".5"/>`,
    )}
    ${pennants(570, 96, 890, 98, "CODE CLUB")}
    <g data-fun="wiggle"><g filter="url(#s-drop)">
      <rect x="210" y="84" width="170" height="34" rx="6" fill="url(#s-woodtop)" ${ol()}/>
      <circle cx="222" cy="101" r="3" fill="${C.woodDark}"/><circle cx="368" cy="101" r="3" fill="${C.woodDark}"/>
      <text x="295" y="108" text-anchor="middle" font-size="20" font-weight="800" fill="${C.woodDark}" font-family="var(--font-display)">MEMBERS ONLY</text>
    </g></g>
    <g data-spot="door" class="spot">
      <g filter="url(#s-drop)">
        <rect x="166" y="126" width="258" height="300" rx="8" fill="${C.rind}" ${ol()}/>
        <rect x="166" y="126" width="258" height="10" rx="5" fill="${C.rindLight}"/>
        <rect x="184" y="142" width="222" height="284" rx="4" fill="url(#s-doorlit)" ${ol()}/>
        ${[160, 286]
          .map(
            (y) => `
          <rect x="204" y="${y}" width="182" height="108" rx="6" fill="${C.melonShade}" ${ol(2)}/>
          <path d="M206 ${y + 106} H384 V${y + 2}" fill="none" stroke="${C.melonLight}" stroke-width="4" opacity=".8"/>
          <rect x="214" y="${y + 10}" width="162" height="88" rx="4" fill="${C.melon}" opacity=".7"/>`,
          )
          .join("")}
        <rect x="186" y="170" width="10" height="26" rx="3" fill="url(#s-metal)" ${ol(1.5)}/>
        <rect x="186" y="360" width="10" height="26" rx="3" fill="url(#s-metal)" ${ol(1.5)}/>
        <ellipse cx="380" cy="290" rx="12" ry="22" fill="url(#s-gold)" ${ol(2)}/>
        <circle cx="372" cy="290" r="12" fill="url(#s-gold)" ${ol(2)}/>
        <circle cx="368" cy="286" r="4" fill="#fff" opacity=".7"/>
      </g>
      <g transform="rotate(-4 295 214)" filter="url(#s-drop)">
        <rect x="244" y="188" width="104" height="54" rx="4" fill="${C.paper}" ${ol(2.5)}/>
        <rect x="278" y="180" width="38" height="14" fill="#f8e7a2" opacity=".85"/>
        <text x="296" y="222" text-anchor="middle" font-size="20" font-weight="800" fill="${C.rindShade}" font-family="var(--font-display)">KNOCK 3x</text>
      </g>
      ${melonSlice(295, 316, 24)}
    </g>
    <g data-spot="clock" class="spot">
      <g filter="url(#s-drop)">
        ${melonSlice(745, 190, 118)}
        ${Array.from({ length: 7 }, (_, i) => {
          const a = Math.PI * (i / 6);
          const x1 = 745 + Math.cos(a) * 86, y1 = 190 + Math.sin(a) * 86;
          const x2 = 745 + Math.cos(a) * 96, y2 = 190 + Math.sin(a) * 96;
          return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${C.line}" stroke-width="4" stroke-linecap="round"/>`;
        }).join("")}
        <line x1="745" y1="192" x2="745" y2="258" stroke="#1a1214" stroke-width="8" stroke-linecap="round" transform="rotate(32 745 192)"/>
        <line x1="745" y1="192" x2="745" y2="282" stroke="#1a1214" stroke-width="5" stroke-linecap="round" transform="rotate(-12 745 192)"/>
        <circle cx="745" cy="192" r="9" fill="url(#s-gold)" ${ol(2)}/>
      </g>
    </g>
    <g pointer-events="none" opacity=".9">
      <ellipse cx="300" cy="530" rx="200" ry="46" fill="${C.rindShade}" ${ol()}/>
      <ellipse cx="300" cy="528" rx="178" ry="38" fill="${C.rind}"/>
      <ellipse cx="300" cy="527" rx="150" ry="30" fill="${C.rindPale}"/>
      <ellipse cx="300" cy="526" rx="130" ry="24" fill="${C.melon}"/>
      <ellipse cx="300" cy="524" rx="96" ry="16" fill="${C.melonLight}" opacity=".6"/>
      ${[-60, -20, 25, 70].map((dx, i) => `<ellipse cx="${300 + dx}" cy="${524 + (i % 2) * 6}" rx="3" ry="5" fill="${C.seed}"/>`).join("")}
    </g>
    <g data-spot="mail-basket" class="spot">
      ${floorShadow(560, 500, 100, 16)}
      <g class="mail-envelopes" filter="url(#s-drop)">
        <g transform="rotate(-14 520 392)">
          <rect x="482" y="368" width="78" height="50" rx="3" fill="${C.paper}" ${ol(2.5)}/>
          <path d="M484 372 L521 396 L558 372" fill="none" ${ol(2.5)}/>
          <circle cx="545" cy="406" r="6" fill="${C.melonShade}"/>
        </g>
        <g transform="rotate(10 585 386)">
          <rect x="546" y="360" width="80" height="52" rx="3" fill="#e9f7ff" ${ol(2.5)}/>
          <rect x="604" y="366" width="16" height="18" fill="${C.melon}" ${ol(1.5)}/>
          <path d="M556 392 h34 M556 400 h26" ${ol(2)} opacity=".5"/>
        </g>
      </g>
      <g filter="url(#s-drop)">
        <path d="M468 408 H652 L632 500 H488 Z" fill="#e2b06c" ${ol()}/>
        ${[0, 1, 2, 3, 4].map((i) => `<path d="M${471 + i * 3.5} ${422 + i * 17} H${649 - i * 3.5}" stroke="#b9853f" stroke-width="7"/>`).join("")}
        ${Array.from({ length: 9 }, (_, i) => `<path d="M${488 + i * 19} 412 L${495 + i * 16} 498" stroke="#f3cc8c" stroke-width="3" opacity=".7"/>`).join("")}
        <path d="M468 408 H652 L632 500 H488 Z" fill="none" ${ol()}/>
        <path d="M500 406 C 510 330, 610 330, 620 406" fill="none" stroke="${C.woodShade}" stroke-width="12" stroke-linecap="round"/>
        <path d="M500 406 C 510 330, 610 330, 620 406" fill="none" stroke="#e2b06c" stroke-width="6" stroke-linecap="round"/>
        <rect x="458" y="398" width="204" height="18" rx="9" fill="${C.woodShade}" ${ol()}/>
        <rect x="466" y="401" width="188" height="5" rx="2.5" fill="#f3cc8c" opacity=".8"/>
      </g>
    </g>
    ${overlay()}`,
};

function pennants(x0: number, y0: number, x1: number, y1: number, text: string): string {
  const cx = (x0 + x1) / 2;
  const cy = Math.max(y0, y1) + 34; // sag
  const letters = [...text];
  const q = (t: number) => ({
    x: (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t ** 2 * x1,
    y: (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t ** 2 * y1,
  });
  const flags = letters
    .map((ch, i) => {
      if (ch === " ") return "";
      const t = (i + 0.5) / letters.length;
      const p = q(t);
      const d = q(Math.min(1, t + 0.01));
      const ang = (Math.atan2(d.y - p.y, d.x - p.x) * 180) / Math.PI;
      const fill = i % 2 ? C.rind : C.melon;
      const shade = i % 2 ? C.rindShade : C.melonShade;
      return `<g transform="translate(${p.x} ${p.y}) rotate(${ang})">
        <path d="M-17 0 H17 L0 42 Z" fill="${fill}" ${ol(2.5)}/>
        <path d="M0 0 H17 L0 42 Z" fill="${shade}" opacity=".5"/>
        <text x="0" y="21" text-anchor="middle" font-size="17" font-weight="800" fill="#fff" font-family="var(--font-display)" stroke="${C.line}" stroke-width="3" paint-order="stroke">${ch}</text>
      </g>`;
    })
    .join("");
  return `<g data-fun="sway"><path d="M${x0} ${y0} Q${cx} ${cy} ${x1} ${y1}" fill="none" stroke="${C.seed}" stroke-width="2.5"/>${flags}</g>`;
}

const desk: SceneDef = {
  id: "desk",
  title: "The Desk",
  wall: "west",
  spots: [
    { id: "whiteboard", label: "Whiteboard", idle: "Last week's snack schedule. Jonah owes everyone gummy worms." },
    { id: "notebook", label: "Club notebook", idle: "Doodles of watermelons wearing sunglasses." },
  ],
  svg: `${room()}
    ${sideWallPoster(
      "left",
      `<rect width="100" height="130" fill="#c98f56" ${ol(3)}/>
       <rect x="6" y="6" width="88" height="118" fill="#d9a46b"/>
       <rect x="14" y="14" width="36" height="30" fill="#fff" ${ol(2)} transform="rotate(-6 32 29)"/>
       <rect x="52" y="22" width="38" height="28" fill="${C.rindPale}" ${ol(2)} transform="rotate(5 71 36)"/>
       <rect x="20" y="62" width="60" height="44" fill="#ffe4ec" ${ol(2)}/>
       <circle cx="32" cy="16" r="4" fill="${C.melon}"/><circle cx="70" cy="24" r="4" fill="${C.gold}"/><circle cx="50" cy="64" r="4" fill="${C.blue}"/>`,
    )}
    <ellipse cx="760" cy="150" rx="140" ry="120" fill="url(#s-warmglow)" pointer-events="none"/>
    ${stickyNote(150, 120, -6, "#fff3a0")}
    ${stickyNote(156, 190, 4, "#ffc7d6", 3)}
    ${stickyNote(800, 250, 7, "#c9f0b8")}
    <g data-spot="whiteboard" class="spot">
      <g filter="url(#s-drop)">
        <rect x="238" y="84" width="524" height="262" rx="8" fill="url(#s-metal)" ${ol()}/>
        <rect x="252" y="98" width="496" height="234" rx="3" fill="#fbfdff" ${ol(2)}/>
        <path d="M262 108 L330 108 L262 200 Z" fill="url(#s-glass)"/>
        <path d="M600 322 L740 140 L740 200 L640 322 Z" fill="#dfe8f2" opacity=".45"/>
        <ellipse cx="500" cy="200" rx="206" ry="62" fill="none" stroke="${C.rind}" stroke-width="6"/>
        <ellipse cx="503" cy="204" rx="214" ry="66" fill="none" stroke="${C.rind}" stroke-width="3" opacity=".8"/>
        ${[0, 1].map((i) => `<path d="M${336 + i * 26} ${188 + i * 26} q 30 -18 60 0 t 60 0 t 60 0 t 60 0" fill="none" stroke="#2c2c3a" stroke-width="5" stroke-linecap="round"/>`).join("")}
        <g transform="translate(300 150) scale(.35)">${melonSlice(0, 0, 60)}</g>
        <path d="M640 130 l14 14 m0 -14 l-14 14" stroke="${C.melonShade}" stroke-width="4" stroke-linecap="round"/>
        <rect x="290" y="340" width="420" height="16" rx="4" fill="url(#s-metal)" ${ol(2)}/>
        <rect x="330" y="328" width="56" height="14" rx="4" fill="${C.melon}" ${ol(2)}/>
        <rect x="396" y="330" width="44" height="12" rx="4" fill="${C.rind}" ${ol(2)}/>
        <rect x="600" y="326" width="58" height="18" rx="4" fill="#3d4f8f" ${ol(2)}/>
        <rect x="604" y="326" width="50" height="6" rx="3" fill="#e8e1d6"/>
      </g>
    </g>
    ${floorShadow(500, 520, 380, 26, 0.4)}
    <g filter="url(#s-drop)">
      <path d="M150 372 H850 L884 404 H116 Z" fill="url(#s-woodtop)" ${ol()}/>
      <rect x="116" y="404" width="768" height="34" fill="${C.wood}" ${ol()}/>
      <rect x="116" y="404" width="768" height="6" fill="${C.woodLight}" opacity=".6"/>
      <rect x="560" y="410" width="140" height="22" rx="3" fill="${C.woodShade}" ${ol(2)}/>
      <rect x="716" y="410" width="140" height="22" rx="3" fill="${C.woodShade}" ${ol(2)}/>
      <rect x="616" y="417" width="28" height="8" rx="4" fill="url(#s-gold)" ${ol(1.5)}/>
      <rect x="772" y="417" width="28" height="8" rx="4" fill="url(#s-gold)" ${ol(1.5)}/>
      <path d="M140 438 H176 L170 560 H146 Z" fill="${C.woodShade}" ${ol()}/>
      <path d="M824 438 H860 L854 560 H830 Z" fill="${C.woodShade}" ${ol()}/>
      ${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${180 + i * 110} 380 q 40 6 90 0" fill="none" stroke="${C.woodShade}" stroke-width="2" opacity=".5"/>`).join("")}
    </g>
    <g data-fun="lamp"><g filter="url(#s-drop)">
      <ellipse cx="790" cy="372" rx="36" ry="9" fill="${C.rindShade}" ${ol(2.5)}/>
      <path d="M754 372 v-8 a36 9 0 0 1 72 0 v8" fill="${C.rind}" ${ol(2.5)}/>
      <path d="M790 362 L812 300 L760 262" fill="none" ${ol(11)}/>
      <path d="M790 362 L812 300 L760 262" fill="none" stroke="${C.rind}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="812" cy="300" r="7" fill="url(#s-gold)" ${ol(2)}/>
      <g transform="rotate(28 752 262)">
        <path d="M728 250 H776 L792 296 H712 Z" fill="${C.rind}" ${ol()}/>
        <path d="M736 252 L722 294" stroke="${C.rindLight}" stroke-width="5" stroke-linecap="round" opacity=".8"/>
        <ellipse cx="752" cy="296" rx="40" ry="8" fill="#fff6c8" ${ol(2.5)}/>
      </g>
    </g>
    <path class="lamp-beam" d="M700 300 L620 372 H780 L752 316 Z" fill="#fff6c8" opacity=".35" pointer-events="none"/></g>
    <g data-spot="notebook" class="spot">
      <g filter="url(#s-drop)">
        <path d="M330 384 L352 352 H432 L454 384 Z" fill="${C.woodShade}" ${ol(2.5)}/>
        <path d="M300 380 L314 296 L392 288 L392 380 Z" fill="${C.melonShade}" ${ol()}/>
        <path d="M484 380 L470 296 L392 288 L392 380 Z" fill="${C.melonShade}" ${ol()}/>
        <path d="M308 374 L320 300 L392 293 L392 374 Z" fill="${C.paper}" ${ol(2)}/>
        <path d="M476 374 L464 300 L392 293 L392 374 Z" fill="${C.paperShade}" ${ol(2)}/>
        <path d="M318 368 L328 306" stroke="${C.melon}" stroke-width="5" opacity=".55"/>
        ${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${330 - i * 0.6} ${312 + i * 10} L${384} ${308 + i * 10}" stroke="${C.purple}" stroke-width="2.2" stroke-linecap="round" opacity=".8"/>`).join("")}
        ${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M400 ${308 + i * 10} L${458 + i * 0.6} ${312 + i * 10}" stroke="#9aa6bf" stroke-width="1.6" opacity=".6"/>`).join("")}
        ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<ellipse cx="392" cy="${300 + i * 10}" rx="5" ry="3" fill="none" stroke="${C.metalShade}" stroke-width="2.2"/>`).join("")}
      </g>
    </g>
    <g data-fun="wiggle"><g filter="url(#s-drop)">
      <path d="M612 372 L616 318 H660 L664 372 Z" fill="${C.rind}" ${ol()}/>
      <rect x="616" y="318" width="44" height="8" fill="${C.rindLight}"/>
      <path d="M626 318 L612 270" stroke="${C.gold}" stroke-width="7" stroke-linecap="round"/><path d="M612 270 l-3 -8" stroke="${C.seed}" stroke-width="3"/>
      <path d="M638 318 L642 262" stroke="${C.melonShade}" stroke-width="7" stroke-linecap="round"/>
      <path d="M650 318 L672 276" stroke="${C.purple}" stroke-width="7" stroke-linecap="round"/>
    </g></g>
    <g data-fun="bounce"><g filter="url(#s-drop)">
      <path d="M196 600 L210 470 H330 L344 600 Z" fill="${C.rindShade}" ${ol()}/>
      <rect x="216" y="478" width="108" height="40" rx="10" fill="${C.rind}" ${ol(2.5)}/>
      <rect x="226" y="484" width="88" height="8" rx="4" fill="${C.rindLight}" opacity=".7"/>
    </g></g>
    ${overlay()}`,
};

const windowScene: SceneDef = {
  id: "window",
  title: "The Window",
  wall: "north",
  spots: [
    { id: "window", label: "Window to Eve's house", idle: "Eve's house. Her mom is watching a cooking show." },
    { id: "walkie", label: "Walkie-talkie charger", idle: "Both walkies are charging. Channel 7, obviously." },
  ],
  svg: `${room()}
    <path d="M300 440 L620 440 L760 600 L170 600 Z" fill="#cfe0ff" opacity=".13" pointer-events="none"/>
    ${sideWallPoster(
      "right",
      `<rect width="100" height="130" fill="${C.paper}" ${ol(3)}/>
       <circle cx="50" cy="50" r="30" fill="${C.gold}" ${ol(2.5)}/>
       <path d="M36 50 l10 10 l20 -22" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
       <text x="50" y="108" text-anchor="middle" font-size="16" font-weight="800" fill="${C.melonShade}" font-family="var(--font-display)">100 CODES</text>`,
    )}
    <g data-spot="window" class="spot">
      <g filter="url(#s-drop)">
        <rect x="214" y="82" width="452" height="306" rx="8" fill="${C.rind}" ${ol()}/>
        <rect x="214" y="82" width="452" height="10" rx="5" fill="${C.rindLight}"/>
        <rect x="236" y="102" width="408" height="266" fill="#c9a2b6" ${ol(2)}/>
        <rect x="248" y="112" width="384" height="246" fill="url(#s-night)"/>
        <circle cx="574" cy="160" r="42" fill="#fff6d0" opacity=".25" filter="url(#s-blur)"/>
        <circle cx="574" cy="160" r="22" fill="#fff6d6" ${ol(2)}/>
        <circle cx="566" cy="154" r="4" fill="#efe2b8"/><circle cx="580" cy="168" r="3" fill="#efe2b8"/>
        ${[[284, 138], [330, 186], [462, 128], [512, 196], [612, 236], [380, 132], [430, 170]]
          .map(([x, y], i) => `<path class="star" style="animation-delay:-${i * 0.7}s" d="M${x} ${y - 4} L${x + 1.2} ${y - 1.2} L${x + 4} ${y} L${x + 1.2} ${y + 1.2} L${x} ${y + 4} L${x - 1.2} ${y + 1.2} L${x - 4} ${y} L${x - 1.2} ${y - 1.2} Z" fill="#fff" opacity="${0.6 + (i % 3) * 0.15}"/>`)
          .join("")}
        <path class="shooting-star" d="M0 0 L-60 -18" stroke="#fff" stroke-width="3" stroke-linecap="round" pointer-events="none"/>
        <path d="M248 330 Q 360 300 470 322 T 632 312 V358 H248 Z" fill="#2c5a3c"/>
        <rect x="452" y="180" width="24" height="70" fill="#9a5b4a" ${ol(2)}/>
        <rect x="448" y="174" width="32" height="10" rx="2" fill="#7e4638" ${ol(2)}/>
        <g class="smoke" pointer-events="none">${[0, 1, 2].map((i) => `<circle cx="464" cy="166" r="${6 + i * 2}" fill="#cfd8ef" opacity=".5" style="animation-delay:-${i * 1.3}s"/>`).join("")}</g>
        <path d="M292 358 V244 L400 178 L508 244 V358 Z" fill="#f3e2c4" ${ol(2.5)}/>
        <path d="M400 178 L508 244 V358 H470 V250 Z" fill="#000" opacity=".12"/>
        <path d="M280 248 L400 172 L520 248" fill="none" stroke="#7b3a4a" stroke-width="14" stroke-linejoin="round"/>
        <path d="M280 248 L400 172 L520 248" fill="none" ${ol(2.5)}/>
        ${[[318, 270], [436, 270]].map(([x, y]) => `<rect x="${x - 6}" y="${y - 6}" width="58" height="58" fill="${C.warm}" opacity=".35" filter="url(#s-blur)"/><rect x="${x}" y="${y}" width="46" height="46" fill="${C.warm}" ${ol(2)}/><path d="M${x + 23} ${y} V${y + 46} M${x} ${y + 23} H${x + 46}" stroke="#d39e3c" stroke-width="3"/>`).join("")}
        <rect x="378" y="212" width="44" height="36" fill="#2b3766" data-lamp="window" ${ol(2)}/>
        <path d="M400 212 V248 M378 230 H422" stroke="#1d2550" stroke-width="2.5" pointer-events="none"/>
        <path d="M248 358 Q 270 326 300 344 Q 320 318 350 342 Q 372 322 396 346 V358 Z" fill="#23703a" ${ol(2)}/>
        <path d="M520 358 Q 540 322 570 342 Q 594 316 620 340 L632 338 V358 Z" fill="#23703a" ${ol(2)}/>
        <g pointer-events="none">${[[300, 320], [540, 330], [600, 300], [360, 340]].map(([x, y], i) => `<circle class="firefly" cx="${x}" cy="${y}" r="3" fill="#f6ff9c" style="animation-delay:-${i * 1.7}s;animation-duration:${5 + i}s"/>`).join("")}</g>
        <path d="M262 124 L330 124 L262 220 Z" fill="url(#s-glass)"/>
        <path d="M560 358 L632 262 L632 300 L590 358 Z" fill="#fff" opacity=".07"/>
        <rect x="433" y="112" width="14" height="246" fill="${C.rind}" ${ol(2)}/>
        <rect x="248" y="228" width="384" height="14" fill="${C.rind}" ${ol(2)}/>
        <path d="M196 388 H684 L668 408 H212 Z" fill="${C.rindPale}" ${ol()}/>
        <rect x="196" y="384" width="488" height="8" fill="#fff" opacity=".7"/>
      </g>
      <g filter="url(#s-drop)">
        <rect x="170" y="62" width="540" height="12" rx="6" fill="url(#s-gold)" ${ol(2.5)}/>
        <circle cx="166" cy="68" r="11" fill="url(#s-gold)" ${ol(2.5)}/><circle cx="714" cy="68" r="11" fill="url(#s-gold)" ${ol(2.5)}/>
        ${curtain(180, 74, 76, 1)}
        ${curtain(700, 74, 76, -1)}
      </g>
    </g>
    <g data-fun="sway"><g filter="url(#s-drop)">
      <path d="M318 384 L324 352 H360 L366 384 Z" fill="${C.melon}" ${ol(2.5)}/>
      <rect x="320" y="352" width="44" height="8" fill="${C.melonLight}" ${ol(2)}/>
      <path d="M342 352 C 330 330, 312 326, 306 316 M342 352 C 346 322, 362 316, 372 306 M342 352 C 340 330, 344 314, 344 300" fill="none" stroke="${C.rindShade}" stroke-width="4" stroke-linecap="round"/>
      ${[[306, 314], [372, 304], [344, 298], [326, 330], [360, 322]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="9" ry="5" fill="${C.rind}" ${ol(1.8)} transform="rotate(-25 ${x} ${y})"/>`).join("")}
    </g></g>
    <g filter="url(#s-drop)">
      <rect x="716" y="306" width="178" height="16" rx="3" fill="url(#s-woodtop)" ${ol()}/>
      <path d="M740 322 v22 l18 -22 z M852 322 v22 l18 -22 z" fill="${C.woodShade}" ${ol(2)}/>
    </g>
    <g data-spot="walkie" class="spot">
      <g filter="url(#s-drop)">
        <rect x="736" y="266" width="144" height="42" rx="10" fill="#3a3340" ${ol()}/>
        <rect x="742" y="270" width="132" height="8" rx="4" fill="#5a5262"/>
        <circle cx="808" cy="290" r="9" fill="${C.rindLight}" opacity=".5" filter="url(#s-blur)"/>
        <circle cx="808" cy="290" r="4.5" fill="${C.rindLight}" ${ol(1.5)}/>
        ${walkie(770, 186, C.rind, C.rindShade, C.rindLight)}
        ${walkie(842, 186, C.melon, C.melonShade, C.melonLight)}
        <g transform="rotate(-10 752 252)">
          <rect x="724" y="232" width="48" height="38" rx="3" fill="${C.paper}" ${ol(2)}/>
          <path d="M732 248 h30 M732 256 h22" stroke="${C.line}" stroke-width="2" opacity=".5"/>
          <path d="M762 240 c -4 -4 -10 1 -6 6 l6 6 l6 -6 c 4 -5 -2 -10 -6 -6 z" fill="${C.melonShade}" ${ol(1.5)}/>
        </g>
      </g>
    </g>
    ${overlay()}`,
};

function curtain(x: number, y: number, w: number, dir: 1 | -1): string {
  const x2 = x + dir * w;
  const folds = Array.from({ length: 4 }, (_, i) => {
    const fx = x + dir * (12 + i * 16);
    return `<path d="M${fx} ${y + 4} C ${fx + dir * 4} ${y + 120}, ${fx - dir * 6} ${y + 220}, ${fx + dir * 6} ${y + 318}" fill="none" stroke="${i % 2 ? C.melonShade : C.melonLight}" stroke-width="${i % 2 ? 6 : 4}" opacity=".8"/>`;
  }).join("");
  const tie = y + 196;
  return `
    <path d="M${x} ${y} H${x2} C ${x2} ${y + 100}, ${x + dir * 30} ${tie - 30}, ${x + dir * 26} ${tie} C ${x + dir * 30} ${tie + 40}, ${x2 + dir * 8} ${y + 280}, ${x2 + dir * 10} ${y + 326} H${x} Z" fill="${C.melon}" ${ol()}/>
    ${folds}
    <path d="M${x} ${y} H${x2} C ${x2} ${y + 100}, ${x + dir * 30} ${tie - 30}, ${x + dir * 26} ${tie} C ${x + dir * 30} ${tie + 40}, ${x2 + dir * 8} ${y + 280}, ${x2 + dir * 10} ${y + 326} H${x} Z" fill="none" ${ol()}/>
    <ellipse cx="${x + dir * 26}" cy="${tie}" rx="20" ry="9" fill="url(#s-gold)" ${ol(2.5)}/>`;
}

function walkie(x: number, y: number, body: string, shade: string, light: string): string {
  return `
    <path d="M${x - 14} ${y} V${y - 50}" stroke="${C.seed}" stroke-width="8" stroke-linecap="round"/>
    <circle cx="${x - 14}" cy="${y - 54}" r="6" fill="${C.seed}"/>
    <rect x="${x - 26}" y="${y}" width="52" height="88" rx="12" fill="${body}" ${ol()}/>
    <rect x="${x + 10}" y="${y + 6}" width="10" height="76" rx="5" fill="${shade}" opacity=".7"/>
    <rect x="${x - 22}" y="${y + 6}" width="6" height="60" rx="3" fill="${light}" opacity=".7"/>
    <rect x="${x - 17}" y="${y + 12}" width="34" height="20" rx="4" fill="#c9f2ff" ${ol(2)}/>
    <text x="${x}" y="${y + 27}" text-anchor="middle" font-size="12" font-weight="800" fill="#2b4a5a" font-family="var(--font-mono)">CH7</text>
    ${[0, 1, 2].map((r) => [0, 1, 2, 3].map((c) => `<circle cx="${x - 12 + c * 8}" cy="${y + 46 + r * 9}" r="2.2" fill="${C.seed}" opacity=".6"/>`).join("")).join("")}`;
}

const lounge: SceneDef = {
  id: "lounge",
  title: "The Lounge",
  wall: "east",
  spots: [
    { id: "roster", label: "Framed club roster", idle: "Every member's signature. One is just a drawing of a cat." },
    { id: "snacks", label: "Snack shelf", idle: "Chips, juice boxes, and an alarming number of sour candies." },
    { id: "beanbag", label: "Watermelon beanbag", idle: "The comfiest seat in the clubhouse. There's a green lockbox tucked underneath." },
  ],
  svg: `${room()}
    ${sideWallPoster(
      "right",
      `<rect width="100" height="130" fill="#20304f" ${ol(3)}/>
       ${[[20, 20], [70, 34], [40, 60], [80, 90], [24, 104]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.5" fill="#fff"/>`).join("")}
       <circle cx="58" cy="70" r="18" fill="${C.gold}" ${ol(2)}/>
       <text x="50" y="124" text-anchor="middle" font-size="12" font-weight="800" fill="#fff" font-family="var(--font-display)">STARGAZE</text>`,
    )}
    <g data-spot="roster" class="spot">
      <g filter="url(#s-drop)">
        <rect x="128" y="98" width="236" height="200" rx="6" fill="url(#s-gold)" ${ol()}/>
        <rect x="140" y="110" width="212" height="176" rx="3" fill="${C.goldShade}" ${ol(2)}/>
        <rect x="148" y="118" width="196" height="160" fill="${C.paper}"/>
        <text x="246" y="148" text-anchor="middle" font-size="22" font-weight="800" fill="${C.melonShade}" font-family="var(--font-display)">CLUB ROSTER</text>
        <path d="M168 156 H324" stroke="${C.rind}" stroke-width="3"/>
        ${[[C.purple, 0], [C.rindShade, 1], [C.melonShade, 2], [C.blue, 3]]
          .map(([col, i]) => `<path d="M168 ${178 + Number(i) * 22} c 10 -10 18 8 28 -2 s 16 -8 24 2 s 18 -6 28 0 ${Number(i) % 2 ? "s 14 -8 22 0" : ""}" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round"/>`)
          .join("")}
        <g transform="translate(296 252)"><circle r="12" fill="none" ${ol(2)}/><path d="M-9 -7 l-3 -9 l8 5 M9 -7 l3 -9 l-8 5" fill="none" ${ol(2)}/><circle cx="-4" cy="-2" r="1.5" fill="${C.line}"/><circle cx="4" cy="-2" r="1.5" fill="${C.line}"/></g>
      </g>
    </g>
    <g data-spot="snacks" class="spot">
      <g filter="url(#s-drop)">
        ${[150, 262].map((y) => `<rect x="626" y="${y}" width="268" height="14" rx="3" fill="url(#s-woodtop)" ${ol()}/><path d="M650 ${y + 14} v20 l16 -20 z M854 ${y + 14} v20 l16 -20 z" fill="${C.woodShade}" ${ol(2)}/>`).join("")}
        <path d="M644 150 L640 96 Q 670 84 702 96 L698 150 Z" fill="${C.gold}" ${ol()}/>
        <path d="M646 104 Q 670 96 698 104" fill="none" stroke="#fff" stroke-width="3" opacity=".6"/>
        <circle cx="670" cy="124" r="13" fill="${C.melon}" ${ol(2)}/>
        ${[0, 1, 2].map((i) => `<g transform="translate(${716 + i * 30} 106)"><rect width="26" height="44" rx="3" fill="${[C.rindLight, C.melon, C.purple][i]}" ${ol(2)}/><rect x="2" y="2" width="6" height="40" fill="#fff" opacity=".3"/><path d="M18 0 L22 -14" stroke="#fff" stroke-width="3"/><path d="M18 0 L22 -14" fill="none" ${ol(1)} opacity=".5"/></g>`).join("")}
        <path d="M816 150 V110 Q816 96 830 96 H860 Q874 96 874 110 V150 Z" fill="#e8f6ff" opacity=".75" ${ol()}/>
        <rect x="820" y="88" width="50" height="12" rx="4" fill="${C.melonShade}" ${ol(2)}/>
        ${[[828, 140, C.melon], [846, 132, C.rindLight], [862, 142, C.gold], [836, 122, C.purple], [856, 116, C.melon], [830, 108, C.gold]].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="6" fill="${c}" ${ol(1.5)}/>`).join("")}
        <path d="M822 104 V146" stroke="#fff" stroke-width="4" opacity=".7"/>
        <ellipse cx="690" cy="244" rx="46" ry="12" fill="${C.melonShade}" ${ol(2)}/>
        <rect x="644" y="214" width="92" height="30" fill="${C.melonShade}" ${ol(2)}/>
        <ellipse cx="690" cy="214" rx="46" ry="12" fill="${C.melon}" ${ol(2)}/>
        <text x="690" y="236" text-anchor="middle" font-size="13" font-weight="800" fill="#fff" font-family="var(--font-display)">COOKIES</text>
        <path d="M752 262 L770 210 L808 210 L826 262 Z" fill="${C.rind}" ${ol()}/>
        <text x="789" y="246" text-anchor="middle" font-size="12" font-weight="800" fill="#fff" font-family="var(--font-display)">SOUR!</text>
        <g transform="rotate(9 858 210)">
          <rect x="850" y="160" width="14" height="104" fill="#f3d79c" ${ol(2)}/>
          ${Array.from({ length: 10 }, (_, i) => `<line x1="850" x2="${i % 2 ? 856 : 859}" y1="${166 + i * 10}" y2="${166 + i * 10}" stroke="${C.line}" stroke-width="1.5"/>`).join("")}
        </g>
      </g>
    </g>
    <g pointer-events="none">
      <ellipse cx="560" cy="540" rx="290" ry="52" fill="${C.melonShade}" ${ol()} opacity=".85"/>
      <ellipse cx="560" cy="538" rx="262" ry="42" fill="${C.melonLight}" opacity=".55"/>
    </g>
    <g data-spot="beanbag" class="spot">
      ${floorShadow(560, 530, 220, 30, 0.45)}
      <g filter="url(#s-drop)">
        <path d="M360 500 C 350 420, 420 352, 560 350 C 700 352, 770 420, 760 500 C 740 540, 380 540, 360 500 Z" fill="url(#s-rindband)" ${ol()}/>
        <path d="M378 470 C 380 410, 440 370, 560 368 C 680 370, 740 410, 742 470 C 700 498, 420 498, 378 470 Z" fill="${C.rindPale}"/>
        <path d="M392 462 C 396 414, 450 382, 560 380 C 670 382, 724 414, 728 462 C 690 484, 430 484, 392 462 Z" fill="url(#s-melonball)"/>
        <path d="M470 436 C 500 420, 610 418, 650 436" fill="none" stroke="${C.melonShade}" stroke-width="5" stroke-linecap="round" opacity=".6"/>
        <path d="M430 418 C 450 398, 490 388, 520 386" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".4"/>
        ${[[470, 410], [520, 400], [600, 400], [650, 412], [690, 432], [430, 440], [560, 454], [620, 452], [500, 452]].map(([x, y], i) => `<g transform="translate(${x} ${y}) rotate(${(i * 37) % 60 - 30})"><path d="M0 -7 C4 -3 4 4 0 7 C-4 4 -4 -3 0 -7 Z" fill="${C.seed}"/><ellipse cx="-1.2" cy="-2.5" rx="1" ry="2" fill="#fff" opacity=".55"/></g>`).join("")}
        <path d="M360 500 C 350 420, 420 352, 560 350 C 700 352, 770 420, 760 500" fill="none" ${ol()}/>
      </g>
      <g filter="url(#s-drop)">
        <path d="M352 494 L382 476 H492 L466 494 Z" fill="${C.rindLight}" ${ol(2.5)}/>
        <rect x="352" y="494" width="114" height="64" rx="4" fill="${C.rind}" ${ol()}/>
        <path d="M466 494 L492 476 V538 L466 558 Z" fill="${C.rindShade}" ${ol(2.5)}/>
        <rect x="358" y="500" width="102" height="6" rx="3" fill="${C.rindLight}" opacity=".7"/>
        <circle cx="409" cy="528" r="17" fill="url(#s-metal)" ${ol(2.5)}/>
        ${Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return `<line x1="${409 + Math.cos(a) * 11}" y1="${528 + Math.sin(a) * 11}" x2="${409 + Math.cos(a) * 15}" y2="${528 + Math.sin(a) * 15}" stroke="${C.line}" stroke-width="1.5"/>`; }).join("")}
        <circle cx="409" cy="528" r="5" fill="${C.seed}"/>
        ${[[360, 502], [458, 502], [360, 550], [458, 550]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.5" fill="${C.metal}" ${ol(1)}/>`).join("")}
        <path d="M392 476 q 17 -18 34 0" fill="none" stroke="${C.metalShade}" stroke-width="5"/>
      </g>
    </g>
    ${overlay()}`,
};

export const SCENES: SceneDef[] = [door, desk, windowScene, lounge];

export const SPOTS: Record<string, SpotDef & { scene: string }> = Object.fromEntries(
  SCENES.flatMap((s) => s.spots.map((sp) => [sp.id, { ...sp, scene: s.id }])),
);

export const VIEWBOX = `0 0 ${W} ${H}`;
