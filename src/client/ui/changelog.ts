import changelogMd from "../../../CHANGELOG.md?raw";
import { APP_VERSION, CHANGELOG_URL, versionStage } from "../version.ts";
import { h } from "./dom.ts";

/** The version tag shown in the bottom-left corner. Opens the changelog. */
export function versionTag(): HTMLButtonElement {
  const stage = versionStage();
  return h(
    "button",
    { class: "version-tag", title: "What's new", "aria-label": `Version ${APP_VERSION}${stage ? ` (${stage})` : ""}. What's new`, onclick: () => showChangelog() },
    `v${APP_VERSION}`,
    stage ? h("span", { class: "version-stage" }, stage) : null,
  );
}

/** Modal with the changelog, rendered from CHANGELOG.md (bundled at build time). */
export function showChangelog() {
  const close = () => {
    overlay.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    e.stopPropagation();
    close();
  };
  const overlay = h(
    "div",
    { class: "overlay changelog-overlay" },
    h(
      "section",
      { class: "panel wide", role: "dialog", "aria-label": "What's new" },
      h(
        "header",
        { class: "panel-head" },
        h("h2", {}, "What's new"),
        h("button", { class: "icon-btn", onclick: close, "aria-label": "Close" }, "✕"),
      ),
      h(
        "div",
        { class: "panel-body changelog" },
        renderMarkdown(changelogMd),
        h("p", { class: "muted small" }, h("a", { href: CHANGELOG_URL, target: "_blank", rel: "noopener" }, "Full changelog on GitHub")),
      ),
    ),
  );
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) close();
  });
  document.addEventListener("keydown", onKey, true);
  document.body.append(overlay);
}

/**
 * Just enough Markdown for CHANGELOG.md: "## " headings, "- " bullets (nested
 * with two spaces), paragraphs and **bold**. Builds DOM nodes, never HTML strings.
 * The "# " title is skipped (the dialog has its own).
 */
export function renderMarkdown(md: string): DocumentFragment {
  const out = document.createDocumentFragment();
  let list: HTMLUListElement | null = null;
  let sub: HTMLUListElement | null = null;
  for (const raw of md.split("\n")) {
    const line = raw.trimEnd();
    const bullet = /^(\s*)- (.*)$/.exec(line);
    if (bullet) {
      const li = h("li", {}, ...inline(bullet[2]));
      if (bullet[1].length >= 2 && list?.lastElementChild) {
        if (!sub) list.lastElementChild.append((sub = h("ul")));
        sub.append(li);
      } else {
        if (!list) out.append((list = h("ul")));
        list.append(li);
        sub = null;
      }
      continue;
    }
    list = sub = null;
    if (!line || line.startsWith("# ")) continue;
    if (line.startsWith("## ")) out.append(h("h3", {}, line.slice(3)));
    else out.append(h("p", { class: "muted small" }, ...inline(line)));
  }
  return out;
}

function inline(text: string): (string | HTMLElement)[] {
  return text.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((part) => (part.startsWith("**") ? h("b", {}, part.slice(2, -2)) : part));
}
