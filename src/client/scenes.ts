// Point-and-click scenes: a day and a night painting per clubhouse wall
// (src/client/assets/art/wall-*-{day,night}.webp, made with tools/gen_image.py;
// the night/day versions are edits of the same painting so outlines line up) with
// clickable hotspots traced over the painted objects, plus a few animated
// overlays (stars, fireflies, the Morse lamp, mail in the basket).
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

/** A small cartoon bird with flapping wings, drawn at the origin. */
export const bird = (scale = 1) =>
  `<g transform="scale(${scale})"><path class="wing-l" d="M0 0 Q -10 -10 -22 -4" fill="none" stroke="#3d2630" stroke-width="4" stroke-linecap="round"/><path class="wing-r" d="M0 0 Q 10 -10 22 -4" fill="none" stroke="#3d2630" stroke-width="4" stroke-linecap="round"/></g>`;

const door: SceneDef = {
  id: "door",
  title: "The Pink Door",
  wall: "south",
  spots: [
    { id: "door", label: "The pink door", idle: "The door to Eve's backyard. The note on it is blank... for now.", shape: rect(352, 226, 300, 440, 8) },
    { id: "mail-basket", label: "Mail basket", idle: "Eve's mom drops the club's mail in here.", shape: rect(694, 505, 212, 202, 30) },
    { id: "clock", label: "Watermelon clock", idle: "Tick... tick... nope, it's stopped.", shape: "M792 246 H982 Q975 350 887 352 Q799 350 792 246 Z" },
  ],
  overlays: {
    // Letters peeking out of the basket when there's mail (toggled by .has-mail).
    always: `
    <g class="mail-envelopes">
      <g transform="rotate(-12 760 578)">
        <rect x="722" y="546" width="78" height="54" rx="3" fill="#fffdf6" stroke="#3d2630" stroke-width="3"/>
        <path d="M724 550 L761 574 L798 550" fill="none" stroke="#3d2630" stroke-width="3"/>
        <circle cx="786" cy="590" r="6" fill="#e03c6b"/>
      </g>
      <g transform="rotate(9 830 570)">
        <rect x="790" y="540" width="82" height="56" rx="3" fill="#e9f7ff" stroke="#3d2630" stroke-width="3"/>
        <rect x="850" y="546" width="16" height="18" fill="#ff5c8a" stroke="#3d2630" stroke-width="2"/>
      </g>
    </g>`,
  },
};

const desk: SceneDef = {
  id: "desk",
  title: "The Desk",
  wall: "west",
  spots: [
    { id: "whiteboard", label: "Whiteboard", idle: "Last week's snack schedule. Jonah owes everyone gummy worms.", shape: rect(455, 172, 496, 286, 10) },
    { id: "notebook", label: "Club notebook", idle: "Doodles of watermelons wearing sunglasses.", shape: rect(468, 396, 182, 168, 10) },
  ],
};

// The window's glass, so night-sky effects stay inside the frame.
const GLASS = { x: 436, y: 230, w: 346, h: 268 };

const windowScene: SceneDef = {
  id: "window",
  title: "The Window",
  wall: "north",
  spots: [
    { id: "window", label: "Window to Eve's house", idle: "Eve's house. Her mom is watching a cooking show.", shape: rect(424, 192, 372, 336, 10) },
    { id: "walkie", label: "Walkie-talkie charger", idle: "Both walkies are charging. Channel 7, obviously.", shape: rect(922, 258, 240, 172, 14) },
  ],
  overlays: {
    // The flashlight in Eve's upstairs window (Morse clues) shows day and night.
    always: `<rect data-lamp="window" x="559" y="303" width="30" height="30" fill="#fff6a8"/>`,
    day: `
      <defs><clipPath id="glass-clip-day"><rect x="${GLASS.x}" y="${GLASS.y}" width="${GLASS.w}" height="${GLASS.h}"/></clipPath></defs>
      <g clip-path="url(#glass-clip-day)"><g class="window-bird">${bird()}</g></g>`,
    night: `
      <defs><clipPath id="glass-clip"><rect x="${GLASS.x}" y="${GLASS.y}" width="${GLASS.w}" height="${GLASS.h}"/></clipPath></defs>
      <g clip-path="url(#glass-clip)">
        ${[[452, 246, 5], [470, 290, 3.5], [640, 244, 4], [690, 268, 3], [764, 300, 4.5], [536, 238, 3]]
          .map(([x, y, r], i) => `<path class="star" style="animation-delay:-${i * 0.6}s" d="${star(x, y, r)}" fill="#fff"/>`)
          .join("")}
        <path class="shooting-star" d="M0 0 L-46 -14" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
        ${[[470, 452], [540, 468], [690, 448], [740, 470], [620, 476]]
          .map(([x, y], i) => `<circle class="firefly" cx="${x}" cy="${y}" r="3" fill="#f6ff9c" style="animation-delay:-${i * 1.5}s;animation-duration:${5 + (i % 3)}s"/>`)
          .join("")}
      </g>`,
  },
};

const lounge: SceneDef = {
  id: "lounge",
  title: "The Lounge",
  wall: "east",
  spots: [
    { id: "roster", label: "Framed club roster", idle: "Every member's signature. One is just a drawing of a cat.", shape: rect(288, 172, 372, 292, 14) },
    {
      id: "snacks",
      label: "Snack shelf",
      idle: "Chips, juice boxes, and an alarming number of sour candies.",
      // The shelves, plus the ruler leaning at the end of them.
      shape: `${rect(804, 162, 372, 312, 12)} ${rect(1144, 404, 66, 274, 10)}`,
    },
    { id: "beanbag", label: "Watermelon beanbag", idle: "The comfiest seat in the clubhouse. There's a green lockbox tucked in front.", shape: "M480 760 L480 630 Q520 470 708 456 Q880 470 890 640 L890 735 Q700 790 480 760 Z" },
  ],
};

export const SCENES: SceneDef[] = [door, desk, windowScene, lounge];

export const SPOTS: Record<string, SpotDef & { scene: string }> = Object.fromEntries(
  SCENES.flatMap((s) => s.spots.map((sp) => [sp.id, { ...sp, scene: s.id }])),
);
