type Child = Node | string | number | false | null | undefined;
type Attrs = Record<string, string | number | boolean | EventListener | undefined | null>;

/** Tiny hyperscript helper. Strings become text nodes (never parsed as HTML). */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Child | Child[])[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, String(v));
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

/** Parse trusted, app-authored SVG markup (scene art, icons). Never pass user input. */
export function svg(markup: string, attrs: Record<string, string> = {}): SVGSVGElement {
  const tpl = document.createElement("template");
  const extra = Object.entries(attrs)
    .map(([k, v]) => `${k}="${v}"`)
    .join(" ");
  tpl.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" ${extra}>${markup}</svg>`;
  return tpl.content.firstElementChild as SVGSVGElement;
}

function makeStore(get: () => Storage) {
  return {
    get(key: string): string | null {
      try {
        return get().getItem(key);
      } catch {
        return null;
      }
    },
    set(key: string, value: string) {
      try {
        get().setItem(key, value);
      } catch {
        /* private mode, quota, etc. */
      }
    },
    remove(key: string) {
      try {
        get().removeItem(key);
      } catch {
        /* ignore */
      }
    },
  };
}

/** Per-browser storage (name, notepad, signing key). */
export const storage = makeStore(() => localStorage);
/** Per-tab storage that survives a refresh (your seat in a clubhouse). */
export const tabStorage = makeStore(() => sessionStorage);

export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}
