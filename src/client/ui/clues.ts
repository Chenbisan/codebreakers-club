import type { Clue } from "../../shared/protocol.ts";
import { h } from "./dom.ts";

const UNIT_MS = 280;

/**
 * Plays a Morse pattern on repeat by calling setOn(true/false).
 * Standard timing: dot 1, dash 3, gap within letter 1, between letters 3,
 * between words 7, and a long 14-unit pause before the pattern repeats.
 * Returns a stop function.
 */
export function playMorse(code: string, setOn: (on: boolean) => void): () => void {
  const steps: [boolean, number][] = [];
  const words = code.trim().split(/\s*\/\s*/);
  words.forEach((word, wi) => {
    word.split(/\s+/).forEach((letter, li) => {
      [...letter].forEach((sym, si) => {
        steps.push([true, sym === "-" ? 3 : 1]);
        if (si < letter.length - 1) steps.push([false, 1]);
      });
      if (li < word.split(/\s+/).length - 1) steps.push([false, 3]);
    });
    if (wi < words.length - 1) steps.push([false, 7]);
  });
  steps.push([false, 14]);

  let i = 0;
  let timer: ReturnType<typeof setTimeout>;
  const tick = () => {
    const [on, units] = steps[i];
    setOn(on);
    i = (i + 1) % steps.length;
    timer = setTimeout(tick, units * UNIT_MS);
  };
  timer = setTimeout(tick, 600);
  return () => {
    clearTimeout(timer);
    setOn(false);
  };
}

/** Renders a clue. Returns the element plus a cleanup for anything animated. */
export function renderClue(clue: Exclude<Clue, { kind: "tool" }>): { el: HTMLElement; stop?: () => void } {
  const title = clue.title ? h("h4", { class: "clue-title" }, clue.title) : null;
  switch (clue.kind) {
    case "text":
      return { el: h("div", { class: "clue text" }, title, h("p", {}, clue.body)) };
    case "cipher":
      return { el: h("div", { class: "clue" }, title, h("pre", { class: "cipher paper" }, clue.body)) };
    case "lines": {
      const list = h(
        clue.numbered ? "ol" : "ul",
        { class: `lines paper${clue.numbered ? " numbered" : ""}` },
        ...clue.lines.map((l) => h("li", {}, l)),
      );
      return { el: h("div", { class: "clue" }, title, list) };
    }
    case "morse-lamp": {
      const lamp = h("div", { class: "lamp", role: "img", "aria-label": "A blinking light" });
      const stop = playMorse(clue.code, (on) => lamp.classList.toggle("on", on));
      return {
        el: h("div", { class: "clue" }, title, h("div", { class: "lamp-wrap" }, lamp)),
        stop,
      };
    }
  }
}
