import { LIMITS, type Mode } from "../../shared/protocol.ts";
import { followDaylight } from "../daylight.ts";
import { TITLE_ART } from "../sceneArt.ts";
import { bird } from "../scenes.ts";
import { versionTag } from "./changelog.ts";
import { h, storage, svg } from "./dom.ts";

const NAME_KEY = "cbc.name";

const TW = 1400;
const TH = 781;

const twinkle = (x: number, y: number, r: number, i: number) =>
  `<path class="star" style="animation-delay:-${i * 0.5}s" fill="#fff" d="M${x} ${y - r} L${x + r * 0.28} ${y - r * 0.28} L${x + r} ${y} L${x + r * 0.28} ${y + r * 0.28} L${x} ${y + r} L${x - r * 0.28} ${y + r * 0.28} L${x - r} ${y} L${x - r * 0.28} ${y - r * 0.28} Z"/>`;

/** Eve's backyard: day and night paintings cross-faded by the local clock, plus a little life. */
function backyard(): SVGSVGElement {
  const art = svg(
    `<image href="${TITLE_ART.day}" width="${TW}" height="${TH}" preserveAspectRatio="none"/>
     <image class="night-layer" href="${TITLE_ART.night}" width="${TW}" height="${TH}" preserveAspectRatio="none"/>
     <g class="day-layer">
       <g class="birds">${[[0, 0, 1], [40, 20, 0.8], [-34, 28, 0.7]].map(([dx, dy, k], i) => `<g transform="translate(${dx} ${90 + dy})"><g class="bird" style="animation-delay:-${i * 0.15}s">${bird(k)}</g></g>`).join("")}</g>
     </g>
     <g class="night-layer">
       ${[[470, 60, 5], [560, 150, 3.5], [700, 40, 4], [760, 210, 3], [640, 250, 4], [880, 170, 3.5], [520, 300, 3], [980, 60, 4]].map(([x, y, r], i) => twinkle(x, y, r, i)).join("")}
       <path class="shooting-star title-shooting-star" d="M0 0 L-70 -22" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>
       ${[[300, 600], [460, 560], [620, 640], [1060, 620], [1180, 560], [860, 700], [200, 520]].map(([x, y], i) => `<circle class="firefly" cx="${x}" cy="${y}" r="3.5" fill="#f6ff9c" style="animation-delay:-${i * 1.3}s;animation-duration:${5 + (i % 3)}s"/>`).join("")}
     </g>`,
    { viewBox: `0 0 ${TW} ${TH}`, class: "backyard", preserveAspectRatio: "xMidYMid slice", "aria-hidden": "true" },
  );
  let shown = false;
  const stop = followDaylight((n) => {
    if (shown && !art.isConnected) return stop(); // title screen was left
    shown = true;
    art.style.setProperty("--night", String(n));
  });
  return art;
}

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
    backyard(),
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
