import { LIMITS, type Mode } from "../../shared/protocol.ts";
import { h, storage, svg } from "./dom.ts";

const NAME_KEY = "cbc.name";

const BACKYARD = `
  <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--sky-top)"/><stop offset="1" stop-color="var(--sky-bottom)"/></linearGradient></defs>
  <rect width="1000" height="600" fill="url(#sky)"/>
  <circle cx="840" cy="110" r="54" fill="var(--sun)"/>
  <g fill="var(--cream)" opacity=".9"><ellipse cx="200" cy="110" rx="70" ry="22"/><ellipse cx="250" cy="96" rx="50" ry="24"/><ellipse cx="620" cy="150" rx="60" ry="18"/></g>
  <path d="M40 360 v-150 l130 -80 l130 80 v150 z" fill="var(--house)"/>
  <rect x="90" y="250" width="50" height="50" fill="var(--house-window)"/><rect x="200" y="250" width="50" height="50" fill="var(--house-window)"/>
  <rect x="145" y="180" width="50" height="42" fill="var(--house-window)"/>
  <rect y="360" width="1000" height="240" fill="var(--grass)"/>
  <g fill="var(--fence)">${Array.from({ length: 26 }, (_, i) => `<path d="M${i * 40} 365 v-70 l14 -14 l14 14 v70 z"/>`).join("")}<rect y="310" width="1000" height="10"/><rect y="345" width="1000" height="10"/></g>
  <rect y="365" width="1000" height="235" fill="var(--grass)"/>
  <path d="M0 470 q 250 -30 500 0 t 500 0 v130 h-1000 z" fill="var(--grass-dark)" opacity=".5"/>
  <g transform="translate(460 170)">
    <rect x="0" y="110" width="300" height="200" fill="var(--melon)"/>
    ${Array.from({ length: 7 }, (_, i) => `<rect x="${i * 44}" y="110" width="20" height="200" fill="var(--melon-deep)" opacity=".25"/>`).join("")}
    <path d="M-30 120 L150 10 L330 120 Z" fill="var(--rind)"/>
    ${Array.from({ length: 9 }, (_, i) => `<path d="M${150 + (i - 4) * 20} ${10 + Math.abs(i - 4) * 12} L${-30 + i * 45} 120" stroke="var(--rind-deep)" stroke-width="4"/>`).join("")}
    <rect x="110" y="190" width="80" height="120" rx="6" fill="var(--rind-deep)"/>
    <rect x="118" y="198" width="64" height="112" rx="4" fill="var(--melon-deep)"/>
    <circle cx="170" cy="256" r="6" fill="var(--gold)"/>
    <rect x="28" y="160" width="62" height="56" fill="var(--sky-top)" stroke="var(--rind-deep)" stroke-width="7"/>
    <rect x="212" y="160" width="62" height="56" fill="var(--sky-top)" stroke="var(--rind-deep)" stroke-width="7"/>
    <path d="M110 150 A 40 40 0 0 0 190 150 Z" fill="var(--rind)"/><path d="M116 150 A 34 34 0 0 0 184 150 Z" fill="var(--melon)"/>
    ${[124, 138, 150, 162, 176].map((x, i) => `<ellipse cx="${x}" cy="${160 + (i % 2) * 6}" rx="2.5" ry="4.5" fill="var(--seed)"/>`).join("")}
  </g>
  <g transform="translate(360 330)">
    <rect x="18" y="40" width="10" height="90" fill="var(--wood-dark)"/>
    <path d="M0 0 h46 v40 h-46 z" rx="20" fill="var(--rind-pale)" stroke="var(--rind-deep)" stroke-width="4"/>
    <path d="M0 20 a23 20 0 0 1 46 0" fill="var(--rind-pale)" stroke="var(--rind-deep)" stroke-width="4"/>
    <rect x="44" y="4" width="5" height="26" fill="var(--melon-deep)"/><rect x="44" y="4" width="18" height="12" fill="var(--melon-deep)"/>
  </g>
  ${[[120, 520], [300, 560], [820, 530], [930, 470]].map(([x, y]) => `<g transform="translate(${x} ${y})"><circle r="9" fill="var(--melon)"/><circle r="4" fill="var(--gold)"/></g>`).join("")}`;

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
  );
}
