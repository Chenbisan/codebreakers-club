import { caesar, fromMorse, MORSE, normalizeAnswer } from "../../shared/ciphers.ts";
import type { ToolId } from "../../shared/protocol.ts";
import { h, storage, svg } from "./dom.ts";

const ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export const TOOL_INFO: Record<ToolId, { name: string; blurb: string }> = {
  "caesar-wheel": { name: "Cipher wheel", blurb: "Turn the inner ring to shift every letter." },
  "vigenere-table": { name: "Vigenère table", blurb: "Line a keyword up under a message and read the square." },
  "morse-card": { name: "Morse card", blurb: "Dots, dashes, and a decoder." },
};

export function renderTool(id: ToolId): HTMLElement {
  switch (id) {
    case "caesar-wheel":
      return caesarWheel();
    case "vigenere-table":
      return vigenereTable();
    case "morse-card":
      return morseCard();
  }
}

function caesarWheel(): HTMLElement {
  let shift = 0;
  const ring = (r: number, cls: string) =>
    [...ALPHA]
      .map((ch, i) => {
        const a = (i / 26) * Math.PI * 2 - Math.PI / 2;
        return `<text x="${Math.cos(a) * r}" y="${Math.sin(a) * r}" class="${cls}" text-anchor="middle" dominant-baseline="central">${ch}</text>`;
      })
      .join("");
  const wheel = svg(
    `<circle r="148" fill="var(--rind)"/><circle r="126" fill="var(--rind-pale)"/>
     ${ring(137, "wheel-outer")}
     <g class="wheel-inner"><circle r="112" fill="var(--melon)"/><circle r="84" fill="var(--melon-deep)"/>${ring(98, "wheel-inner-text")}</g>
     <circle r="10" fill="var(--seed)"/>
     <path d="M0 -150 l-8 -14 h16 z" fill="var(--seed)"/>`,
    { viewBox: "-165 -170 330 330", class: "wheel", role: "img", "aria-label": "Cipher wheel" },
  );
  const inner = wheel.querySelector(".wheel-inner") as SVGGElement;
  const label = h("output", { class: "shift-value" }, "0");
  const input = h("textarea", { rows: 2, placeholder: "Type a message to shift…", spellcheck: "false" });
  const output = h("pre", { class: "cipher" });
  const update = () => {
    // Outer ring = original letter; inner ring shows the letter it becomes.
    inner.setAttribute("transform", `rotate(${(-shift * 360) / 26})`);
    label.textContent = (shift > 0 ? "+" : "") + shift;
    output.textContent = caesar(input.value, shift) || " ";
  };
  const step = (d: number) => () => {
    shift = ((shift + d + 38) % 26) - 12; // keep in -12..13
    update();
  };
  input.addEventListener("input", update);
  update();
  return h(
    "div",
    { class: "tool caesar" },
    wheel,
    h(
      "div",
      { class: "row center" },
      h("button", { class: "btn round", onclick: step(-1), "aria-label": "Shift back" }, "−"),
      h("span", { class: "shift" }, "Shift ", label),
      h("button", { class: "btn round", onclick: step(1), "aria-label": "Shift forward" }, "+"),
    ),
    input,
    h("div", { class: "muted small" }, "Shifted:"),
    output,
  );
}

function vigenereTable(): HTMLElement {
  const msg = h("input", { placeholder: "Message", spellcheck: "false", autocomplete: "off" });
  const key = h("input", { placeholder: "Keyword", spellcheck: "false", autocomplete: "off" });
  const align = h("div", { class: "vig-align" });
  const table = h("table", { class: "vig-table" });
  const header = h("tr", {}, h("th", {}), ...[...ALPHA].map((c) => h("th", {}, c)));
  table.append(header);
  for (let r = 0; r < 26; r++) {
    const row = h("tr", {}, h("th", {}, ALPHA[r]));
    for (let c = 0; c < 26; c++) row.append(h("td", {}, ALPHA[(r + c) % 26]));
    table.append(row);
  }

  // Decrypting: find the key letter's row, find the cipher letter in that row,
  // the column header above it is the plain letter.
  const highlight = (k: string, c: string) => {
    table.querySelectorAll(".hl, .hit, .hl-col").forEach((el) => el.classList.remove("hl", "hit", "hl-col"));
    const r = ALPHA.indexOf(k);
    const ci = ALPHA.indexOf(c);
    if (r < 0 || ci < 0) return;
    const rowEl = table.rows[r + 1];
    rowEl.classList.add("hl");
    const col = (ci - r + 26) % 26;
    rowEl.cells[col + 1].classList.add("hit");
    header.cells[col + 1].classList.add("hl-col");
  };

  const render = () => {
    align.replaceChildren();
    const k = normalizeAnswer(key.value).replace(/[0-9]/g, "");
    let i = 0;
    for (const ch of msg.value.toUpperCase()) {
      if (!/[A-Z]/.test(ch)) {
        align.append(h("span", { class: "vig-col gap" }, h("b", {}, ch === " " ? " " : ch), h("i", {}, " ")));
        continue;
      }
      const kc = k ? k[i++ % k.length] : "·";
      const col = h("button", { class: "vig-col", title: `Key ${kc}, letter ${ch}` }, h("b", {}, ch), h("i", {}, kc));
      col.addEventListener("click", () => {
        align.querySelectorAll(".on").forEach((el) => el.classList.remove("on"));
        col.classList.add("on");
        highlight(kc, ch);
      });
      align.append(col);
    }
  };
  msg.addEventListener("input", render);
  key.addEventListener("input", render);
  return h(
    "div",
    { class: "tool vigenere" },
    h("div", { class: "row" }, msg, key),
    h("div", { class: "muted small" }, "Tap a letter: its key row lights up, and the column header above the match is the decoded letter."),
    align,
    h("div", { class: "vig-scroll" }, table),
  );
}

function morseCard(): HTMLElement {
  const grid = h(
    "div",
    { class: "morse-grid" },
    ...Object.entries(MORSE).map(([ch, code]) =>
      h("div", { class: "morse-cell" }, h("b", {}, ch), h("code", {}, code.replace(/\./g, "•").replace(/-/g, "—"))),
    ),
  );
  const input = h("input", { placeholder: "e.g.  ... .-.. ..  (space between letters, / between words)", spellcheck: "false" });
  const out = h("pre", { class: "cipher" }, " ");
  input.addEventListener("input", () => {
    const v = input.value.replace(/[•·]/g, ".").replace(/[—–_]/g, "-");
    out.textContent = v.trim() ? fromMorse(v) : " ";
  });
  return h("div", { class: "tool morse" }, grid, h("div", { class: "muted small" }, "Decoder"), input, out);
}

/** The notepad lives in every backpack. Saved per browser, never sent to the server. */
export function notepad(): HTMLElement {
  const KEY = "cbc.notepad";
  const ta = h("textarea", { rows: 6, class: "notepad", placeholder: "Scribble notes here. Only you can see them." });
  ta.value = storage.get(KEY) ?? "";
  ta.addEventListener("input", () => storage.set(KEY, ta.value));
  return ta;
}
