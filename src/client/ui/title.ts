import { LIMITS, type Mode } from "../../shared/protocol.ts";
import { versionTag } from "./changelog.ts";
import { h, storage, svg } from "./dom.ts";

const NAME_KEY = "cbc.name";

const L = `stroke="#3d2630" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;

const BACKYARD = `
  <defs>
    <linearGradient id="t-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cc8ff"/><stop offset=".7" stop-color="#c8ecff"/><stop offset="1" stop-color="#fff1d6"/></linearGradient>
    <radialGradient id="t-sun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6c0"/><stop offset=".45" stop-color="#ffe07a" stop-opacity=".9"/><stop offset="1" stop-color="#ffe07a" stop-opacity="0"/></radialGradient>
    <linearGradient id="t-grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8bd66a"/><stop offset="1" stop-color="#4fae43"/></linearGradient>
    <linearGradient id="t-hill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a9e08a"/><stop offset="1" stop-color="#76c25f"/></linearGradient>
    <linearGradient id="t-shed" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff9cb7"/><stop offset=".4" stop-color="#ff5c8a"/><stop offset="1" stop-color="#e03c6b"/></linearGradient>
    <linearGradient id="t-roof" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#86d673"/><stop offset="1" stop-color="#2f8a40"/></linearGradient>
    <linearGradient id="t-house" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff1dc"/><stop offset="1" stop-color="#ecd6b4"/></linearGradient>
    <radialGradient id="t-canopy" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#8fdc6e"/><stop offset=".6" stop-color="#4fae43"/><stop offset="1" stop-color="#2a7a37"/></radialGradient>
    <filter id="t-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="8"/></filter>
    <filter id="t-drop" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="5" dy="9" stdDeviation="6" flood-color="#2c4a1c" flood-opacity=".3"/></filter>
  </defs>
  <rect width="1000" height="600" fill="url(#t-sky)"/>
  <circle class="sun-glow" cx="850" cy="110" r="110" fill="url(#t-sun)"/>
  <circle cx="850" cy="110" r="44" fill="#ffe58a" ${L}/>
  ${[[100, 1, 110, -40], [70, 0.8, 140, -100], [170, 0.6, 180, -30]]
    .map(([y, k, dur, delay]) => `<g class="cloud" style="animation-duration:${dur}s;animation-delay:${delay}s"><g transform="translate(0 ${y}) scale(${k})" filter="url(#t-drop)"><path d="M-80 20 Q-90 -10 -50 -12 Q-40 -44 0 -36 Q30 -60 60 -30 Q96 -30 90 10 Q92 26 70 26 H-66 Q-84 26 -80 20 Z" fill="#fff" ${L}/><path d="M-66 18 H70" stroke="#d6eaff" stroke-width="8" stroke-linecap="round"/></g></g>`)
    .join("")}
  <g class="birds">
    ${[[0, 0, 1], [38, 18, 0.8], [-30, 26, 0.7]]
      .map(([dx, dy, k], i) => `<g transform="translate(${dx} ${70 + dy}) scale(${k})"><g class="bird" style="animation-delay:-${i * 0.15}s"><path class="wing-l" d="M0 0 Q -10 -10 -22 -4" fill="none" stroke="#3d2630" stroke-width="4" stroke-linecap="round"/><path class="wing-r" d="M0 0 Q 10 -10 22 -4" fill="none" stroke="#3d2630" stroke-width="4" stroke-linecap="round"/></g></g>`)
      .join("")}
  </g>
  <path d="M0 330 Q 200 260 420 310 T 1000 290 V600 H0 Z" fill="url(#t-hill)"/>
  <g filter="url(#t-drop)">
    <rect x="226" y="128" width="28" height="80" fill="#a8604e" ${L}/>
    <rect x="221" y="120" width="38" height="12" rx="2" fill="#8c4c3e" ${L}/>
    <path d="M231 136 v40" stroke="#c27a66" stroke-width="4" opacity=".7"/>
    <path d="M40 372 V218 L170 134 L300 218 V372 Z" fill="url(#t-house)" ${L}/>
    <path d="M24 226 L170 124 L316 226" fill="none" stroke="#9b4a5c" stroke-width="18" stroke-linejoin="round"/>
    <path d="M24 226 L170 124 L316 226" fill="none" ${L}/>
    ${[[84, 250], [204, 250], [144, 180]].map(([x, y]) => `<rect x="${x}" y="${y}" width="52" height="48" fill="#bfe6ff" ${L}/><path d="M${x + 26} ${y} V${y + 48} M${x} ${y + 24} H${x + 52}" stroke="#3d2630" stroke-width="3"/><path d="M${x + 4} ${y + 4} L${x + 20} ${y + 4} L${x + 4} ${y + 20} Z" fill="#fff" opacity=".7"/>`).join("")}
  </g>
  <g filter="url(#t-drop)">
    <rect x="884" y="250" width="26" height="130" fill="#8a5a32" ${L}/>
    <g class="canopy">
    <circle cx="896" cy="230" r="86" fill="url(#t-canopy)" ${L}/>
    <circle cx="850" cy="250" r="50" fill="url(#t-canopy)" ${L}/>
    ${[[870, 200], [920, 250], [840, 240]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="#ff5c8a" ${L}/>`).join("")}
    </g>
  </g>
  <g>
    ${Array.from({ length: 26 }, (_, i) => `<path d="M${i * 40 + 3} 382 v-72 l14 -14 l14 14 v72 z" fill="#fff8f0" ${L}/><path d="M${i * 40 + 24} 300 v80" stroke="#e8d9c8" stroke-width="5"/>`).join("")}
    <rect y="318" width="1000" height="11" fill="#fff8f0" ${L}/><rect y="352" width="1000" height="11" fill="#fff8f0" ${L}/>
  </g>
  <path d="M0 382 Q 300 360 500 378 T 1000 370 V600 H0 Z" fill="url(#t-grass)"/>
  <path d="M0 470 Q 250 440 500 470 T 1000 462 V600 H0 Z" fill="#3f9a3a" opacity=".45"/>
  <ellipse cx="610" cy="492" rx="200" ry="22" fill="#2c4a1c" opacity=".35" filter="url(#t-blur)"/>
  <g transform="translate(460 170)" filter="url(#t-drop)">
    <rect x="0" y="110" width="300" height="208" fill="url(#t-shed)" ${L}/>
    ${Array.from({ length: 7 }, (_, i) => `<path d="M${22 + i * 42} 112 V316" stroke="#e03c6b" stroke-width="3" opacity=".6"/>`).join("")}
    <path d="M-34 124 L150 8 L334 124 Z" fill="url(#t-roof)" ${L}/>
    ${Array.from({ length: 9 }, (_, i) => `<path d="M${150 + (i - 4) * 18} ${12 + Math.abs(i - 4) * 11} L${-26 + i * 44} 122" stroke="#257a37" stroke-width="4" opacity=".7"/>`).join("")}
    <path d="M-34 124 L150 8 L334 124" fill="none" ${L}/>
    <rect x="108" y="190" width="84" height="128" rx="6" fill="#3fa34d" ${L}/>
    <rect x="118" y="200" width="64" height="118" rx="4" fill="#e03c6b" ${L}/>
    <rect x="126" y="210" width="48" height="44" rx="3" fill="#ff5c8a"/>
    <circle cx="170" cy="262" r="6" fill="#f5b731" ${L}/>
    ${[[24, 160], [214, 160]].map(([x, y]) => `<rect x="${x}" y="${y}" width="64" height="56" fill="#bfe6ff" stroke="#257a37" stroke-width="8"/><rect x="${x}" y="${y}" width="64" height="56" fill="none" ${L}/><path d="M${x + 6} ${y + 6} L${x + 26} ${y + 6} L${x + 6} ${y + 26} Z" fill="#fff" opacity=".8"/><rect x="${x - 6}" y="${y + 56}" width="76" height="10" rx="3" fill="#dff5d2" ${L}/>`).join("")}
    <path d="M108 150 A 42 42 0 0 0 192 150 Z" fill="#3fa34d" ${L}/>
    <path d="M116 150 A 34 34 0 0 0 184 150 Z" fill="#ff5c8a"/>
    ${[126, 140, 152, 164, 176].map((x, i) => `<ellipse cx="${x}" cy="${160 + (i % 2) * 6}" rx="2.5" ry="4.5" fill="#2a2024"/>`).join("")}
    <path d="M108 150 H192" ${L}/>
  </g>
  <g transform="translate(360 326)" filter="url(#t-drop)">
    <rect x="19" y="40" width="10" height="94" fill="#8a5a32" ${L}/>
    <path d="M0 44 V18 A 24 20 0 0 1 48 18 V44 Z" fill="#dff5d2" ${L}/>
    <rect x="46" y="6" width="6" height="30" fill="#e03c6b" ${L}/><path d="M52 6 h18 v12 h-18" fill="#e03c6b" ${L}/>
  </g>
  ${[[430, 530], [520, 560], [610, 540], [700, 566]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="34" ry="12" fill="#d8c7a8" ${L}/>`).join("")}
  ${[[110, 520, "#ff5c8a"], [260, 566, "#f5b731"], [820, 530, "#ff5c8a"], [930, 480, "#8a5cf5"], [180, 470, "#f5b731"]]
    .map(([x, y, c], i) => `<g transform="translate(${x} ${y})"><g class="flower" style="animation-duration:${3 + (i % 3) * 0.7}s;animation-delay:-${i * 0.6}s"><path d="M0 0 V22" stroke="#2f8a40" stroke-width="4"/><path d="M0 14 q 8 -6 12 0 q -6 4 -12 0" fill="#4fae43" ${L}/>${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="-8" rx="6" ry="9" fill="${c}" ${L} transform="rotate(${a})"/>`).join("")}<circle r="5" fill="#ffe58a" ${L}/></g></g>`)
    .join("")}
  <g transform="translate(250 430)" filter="url(#t-drop)">
    <ellipse cx="0" cy="0" rx="46" ry="30" fill="#3fa34d" ${L}/>
    <path d="M-40 -8 Q 0 -20 40 -8 M-44 6 Q 0 -6 44 6" fill="none" stroke="#257a37" stroke-width="5"/>
    <path d="M-12 -24 q 6 -12 16 -10" fill="none" stroke="#2f8a40" stroke-width="4" stroke-linecap="round"/>
  </g>`;

export interface TitleActions {
  create(name: string, mode: Mode): void;
  join(name: string, code: string): void;
}

export function renderTitle(actions: TitleActions, error?: string, joinCode = ""): HTMLElement {
  const name = h("input", {
    id: "name",
    maxlength: LIMITS.name,
    placeholder: "Your codebreaker name",
    autocomplete: "nickname",
    value: storage.get(NAME_KEY) ?? "",
  });
  const code = h("input", { id: "code", value: joinCode, maxlength: 4, placeholder: "CODE", autocomplete: "off", spellcheck: "false", class: "code-input" });
  code.addEventListener("input", () => (code.value = code.value.toUpperCase().replace(/[^A-Z0-9]/g, "")));
  const msg = h("p", { class: "form-error", role: "alert" }, error ?? "");

  const getName = () => {
    const n = name.value.trim();
    if (!n) {
      msg.textContent = "Pick a name first.";
      name.focus();
      return null;
    }
    storage.set(NAME_KEY, n);
    return n;
  };

  const joinForm = h(
    "form",
    { class: "row join" },
    code,
    h("button", { class: "btn", type: "submit" }, "Join friends"),
  );
  joinForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const n = getName();
    if (!n) return;
    if (code.value.length !== 4) {
      msg.textContent = "Clubhouse codes are 4 characters.";
      code.focus();
      return;
    }
    actions.join(n, code.value);
  });

  return h(
    "div",
    { class: "title-screen" },
    svg(BACKYARD, { viewBox: "0 0 1000 600", class: "backyard", preserveAspectRatio: "xMidYMid slice", "aria-hidden": "true" }),
    h(
      "main",
      { class: "title-card" },
      h("h1", { class: "logo" }, h("span", { class: "logo-a" }, "Codebreaker's"), h("span", { class: "logo-b" }, "Club")),
      h("p", { class: "tagline" }, "Puzzles arrive from all over the world. Crack them in Eve's backyard clubhouse."),
      h("label", { for: "name", class: "sr-only" }, "Name"),
      name,
      h(
        "div",
        { class: "row" },
        h("button", { class: "btn primary big", onclick: () => { const n = getName(); if (n) actions.create(n, "solo"); } }, "Play solo"),
        h("button", { class: "btn secondary big", onclick: () => { const n = getName(); if (n) actions.create(n, "coop"); } }, "Host a clubhouse"),
      ),
      h("div", { class: "divider" }, "or"),
      joinForm,
      h("p", { class: "muted small" }, "Up to 6 codebreakers per clubhouse."),
      msg,
    ),
    versionTag(),
  );
}
