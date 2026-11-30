// Point-and-click scenes: a day and a night painting per clubhouse wall
// (src/client/assets/art/wall-*-{day,night}.webp, made with tools/gen_image.py;
// the night/day versions are edits of the same painting so outlines line up) with
// clickable hotspots traced over the painted objects, plus a few animated
// overlays (stars, fireflies, the Morse lamp, mail in the basket).
//
// Layout (keep it consistent with the backyard on the title screen): the front
// wall with the door faces south toward the path; The Window looks west at
// Eve's house; The Desk is the back (north) wall; The Lounge window looks east
// at the big tree. Turning right from the door goes south -> west -> north -> east.
//
// Coordinates use the art's own space: W x H below (the 16:9-ish Gemini output
// scaled to 1400 wide). Spot ids are referenced by case content
// (clue.spot / puzzle.lockSpot); tests/cases.test.ts checks every referenced
// spot exists here. This module is DOM-free so tests can import it; the image
// URLs are attached in src/client/sceneArt.ts.

export const W = 1400;
export const H = 781;
export const VIEWBOX = `0 0 ${W} ${H}`;

export interface SpotDef {
  id: string;
  label: string;
  /** Text shown when the spot has nothing to do with any puzzle for this player. */
  idle: string;
  /** SVG path data outlining the object in the painting. */
  shape: string;
}

export interface SceneDef {
  id: string;
  title: string;
  /** Position on the map (floor plan) overlay. */
  wall: "north" | "east" | "south" | "west";
  spots: SpotDef[];
  /** Decorative animated SVG drawn over the painting (never intercepts clicks).
   *  `day` / `night` layers fade with the time of day (see daylight.ts). */
  overlays?: { always?: string; day?: string; night?: string };
}

/** Rounded rectangle as path data. */
const rect = (x: number, y: number, w: number, h: number, r = 12) =>
  `M${x + r} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} H${x + r} Q${x} ${y + h} ${x} ${y + h - r} V${y + r} Q${x} ${y} ${x + r} ${y} Z`;

/** Four-point sparkle star. */
const star = (x: number, y: number, r: number) =>
  `M${x} ${y - r} L${x + r * 0.28} ${y - r * 0.28} L${x + r} ${y} L${x + r * 0.28} ${y + r * 0.28} L${x} ${y + r} L${x - r * 0.28} ${y + r * 0.28} L${x - r} ${y} L${x - r * 0.28} ${y - r * 0.28} Z`;

/** Clip path + group for effects that should only appear inside a window's glass. */
const inGlass = (id: string, panes: [number, number, number, number][], body: string) =>
  `<defs><clipPath id="${id}">${panes.map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`).join("")}</clipPath></defs><g clip-path="url(#${id})">${body}</g>`;

const twinkles = (pts: number[][]) =>
  pts.map(([x, y, r], i) => `<path class="star" style="animation-delay:-${i * 0.6}s" d="${star(x, y, r)}" fill="#fff"/>`).join("");

const fireflies = (pts: number[][]) =>
  pts.map(([x, y], i) => `<circle class="firefly" cx="${x}" cy="${y}" r="3" fill="#f6ff9c" style="animation-delay:-${i * 1.5}s;animation-duration:${5 + (i % 3)}s"/>`).join("");

/** A small cartoon bird with flapping wings, drawn at the origin. */
export const bird = (scale = 1) =>
  `<g transform="scale(${scale})"><path class="wing-l" d="M0 0 Q -10 -10 -22 -4" fill="none" stroke="#3d2630" stroke-width="4" stroke-linecap="round"/><path class="wing-r" d="M0 0 Q 10 -10 22 -4" fill="none" stroke="#3d2630" stroke-width="4" stroke-linecap="round"/></g>`;

const door: SceneDef = {
  id: "door",
  title: "The Pink Door",
  wall: "south",
  spots: [
    { id: "door", label: "The pink door", idle: "The door to Eve's backyard. The note on it is blank... for now.", shape: rect(576, 226, 252, 442, 8) },
    { id: "mail-basket", label: "Mail basket", idle: "Eve's mom drops the club's mail in here.", shape: rect(846, 536, 200, 166, 20) },
    // Hangs above the door, where the watermelon emblem is on the outside.
    { id: "clock", label: "Watermelon clock", idle: "Tick... tick... nope, it's stopped.", shape: "M630 140 H770 Q764 214 700 216 Q636 214 630 140 Z" },
    {
      id: "front-windows",
      label: "Front windows",
      idle: "On the left, the big tree; on the right, the mailbox, the path and Eve's house. Nobody's coming... yet.",
      shape: `${rect(290, 232, 232, 282, 8)} ${rect(886, 232, 234, 282, 8)}`,
    },
  ],
  overlays: {
    night: inGlass("front-glass", [[318, 254, 184, 226], [914, 254, 184, 226]], twinkles([[340, 270, 3], [470, 300, 3.5], [930, 280, 3.5], [1000, 268, 3]]) + fireflies([[350, 450], [420, 462], [460, 440], [1050, 452]])),
    // Letters peeking out of the basket when there's mail (toggled by .has-mail).
    always: `
    <g class="mail-envelopes">
      <g transform="rotate(-12 912 586)">
        <rect x="872" y="556" width="80" height="54" rx="3" fill="#fffdf6" stroke="#3d2630" stroke-width="3"/>
        <path d="M874 560 L912 584 L950 560" fill="none" stroke="#3d2630" stroke-width="3"/>
        <circle cx="940" cy="598" r="6" fill="#e03c6b"/>
      </g>
      <g transform="rotate(9 984 580)">
        <rect x="944" y="552" width="82" height="56" rx="3" fill="#e9f7ff" stroke="#3d2630" stroke-width="3"/>
        <rect x="1002" y="558" width="16" height="18" fill="#ff5c8a" stroke="#3d2630" stroke-width="2"/>
      </g>
    </g>`,
  },
};

const desk: SceneDef = {
  id: "desk",
  title: "The Desk",
  wall: "north",
  spots: [
    { id: "whiteboard", label: "Whiteboard", idle: "Last week's snack schedule. Jonah owes everyone gummy worms.", shape: rect(455, 172, 496, 286, 10) },
    { id: "notebook", label: "Club notebook", idle: "Doodles of watermelons wearing sunglasses.", shape: rect(468, 396, 182, 168, 10) },
  ],
};

// The window's glass, so sky effects stay inside the frame.
const GLASS: [number, number, number, number] = [436, 230, 346, 268];

const windowScene: SceneDef = {
  id: "window",
  title: "The Window",
  wall: "west",
  spots: [
    { id: "window", label: "Window to Eve's house", idle: "Eve's house. Her mom is watching a cooking show.", shape: rect(424, 192, 372, 336, 10) },
    { id: "walkie", label: "Walkie-talkie charger", idle: "Both walkies are charging. Channel 7, obviously.", shape: rect(922, 258, 240, 172, 14) },
  ],
  overlays: {
    // The flashlight in Eve's dark upstairs window (Morse clues), day and night.
    always: `<rect data-lamp="window" x="560" y="298" width="29" height="37" fill="#fff6a8"/>`,
    day: inGlass("glass-day", [GLASS], `<g class="window-bird">${bird()}</g>`),
    night: inGlass(
      "glass-night",
      [GLASS],
      twinkles([[452, 246, 5], [470, 290, 3.5], [640, 244, 4], [690, 268, 3], [764, 300, 4.5], [536, 238, 3]]) +
        `<path class="shooting-star" d="M0 0 L-46 -14" stroke="#fff" stroke-width="3" stroke-linecap="round"/>` +
        fireflies([[470, 452], [540, 468], [690, 448], [740, 470], [620, 476]]),
    ),
  },
};

const lounge: SceneDef = {
  id: "lounge",
  title: "The Lounge",
  wall: "east",
  spots: [
    { id: "roster", label: "Framed club roster", idle: "Every member's signature. One is just a drawing of a cat.", shape: rect(252, 196, 234, 302, 14) },
    { id: "side-window", label: "Side window", idle: "The big tree is right outside. Its branches tap the glass when it's windy.", shape: rect(524, 191, 352, 341, 8) },
    {
      id: "snacks",
      label: "Snack shelf",
      idle: "Chips, juice boxes, and an alarming number of sour candies.",
      // The shelves, plus the ruler leaning below them (see issue #18).
      shape: `${rect(920, 186, 246, 248, 12)} ${rect(1144, 494, 56, 188, 10)}`,
    },
    {
      id: "beanbag",
      label: "Watermelon beanbag",
      idle: "The comfiest seat in the clubhouse. There's a green lockbox on the floor beside it.",
      // The beanbag and the lockbox next to it.
      shape: "M504 722 L504 604 L652 604 Q690 486 862 472 Q1024 486 1020 690 L1004 742 Q760 768 504 722 Z",
    },
  ],
  overlays: {
    night: inGlass("side-glass", [[560, 228, 280, 272]], twinkles([[600, 248, 3.5], [810, 262, 3]]) + fireflies([[640, 330], [700, 352], [610, 400]])),
  },
};


// In turning-right order from the door (south -> west -> north -> east).
export const SCENES: SceneDef[] = [door, windowScene, desk, lounge];

export const SPOTS: Record<string, SpotDef & { scene: string }> = Object.fromEntries(
  SCENES.flatMap((s) => s.spots.map((sp) => [sp.id, { ...sp, scene: s.id }])),
);
