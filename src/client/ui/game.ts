import type { CaseView, ClientMsg, HeldClue, LogEntry, PlayerView, PuzzleView, RoomState, ToolId } from "../../shared/protocol.ts";
import { followDaylight } from "../daylight.ts";
import { SCENE_ART } from "../sceneArt.ts";
import { H, SCENES, SPOTS, VIEWBOX, W, type SceneDef } from "../scenes.ts";
import { versionTag } from "./changelog.ts";
import { renderClue, playMorse } from "./clues.ts";
import { formatDuration, h, storage, svg } from "./dom.ts";
import { entriesAfter, lastSeq } from "./log.ts";
import { notepad, renderTool, TOOL_INFO } from "./tools.ts";

type PanelKind = "spot" | "mail" | "case" | "backpack" | "radio" | "map" | "finished" | "players";
interface Panel {
  kind: PanelKind;
  arg?: string;
}

const PLAYER_COLORS = ["#ff5c8a", "#3fa34d", "#f5b731", "#8a5cf5", "#2fa7c9", "#f08a3c"];
const SCENE_KEY = "cbc.scene";

const ICONS: Record<string, string> = {
  map: `<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 3v15M15 6v15" stroke="currentColor" stroke-width="2"/>`,
  mail: `<rect x="2" y="5" width="20" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 6l9 7 9-7" fill="none" stroke="currentColor" stroke-width="2"/>`,
  case: `<path d="M4 4h11l5 5v11H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M8 12h8M8 16h6" stroke="currentColor" stroke-width="2"/>`,
  backpack: `<path d="M6 8a6 6 0 0 1 12 0v12H6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 4.5V3h6v1.5M9 14h6" stroke="currentColor" stroke-width="2"/>`,
  radio: `<rect x="6" y="7" width="12" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9 7V2M9 12h6M9 16h6" stroke="currentColor" stroke-width="2"/>`,
  left: `<path d="M15 4l-8 8 8 8" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  right: `<path d="M9 4l8 8-8 8" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`,
  close: `<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>`,
};
const heldLabel = (n = 0) => (n === 1 ? "1 clue" : `${n} clues`);
const icon = (name: string) => svg(ICONS[name], { viewBox: "0 0 24 24", class: "icon", "aria-hidden": "true" });

type SpotClue = Exclude<HeldClue, { kind: "tool" }>;

export class Game {
  readonly el: HTMLElement;
  private state!: RoomState;
  private sceneIndex: number;
  private panel?: Panel;
  private panelSig = "";
  private panelCleanups: (() => void)[] = [];
  private sceneCleanups: (() => void)[] = [];
  private seen = new Set<string>();
  /** Seq of the newest log entry already announced. */
  private logSeen = 0;
  private unreadChat = 0;
  private lastFinished?: number;

  private stageEl = h("div", { class: "stage" });
  private sceneHost = h("div", { class: "scene-host" });
  private bannerEl = h("div", { class: "banner" });
  private tooltip = h("div", { class: "tooltip", hidden: true });
  private navLeft = h("button", { class: "nav-arrow left" });
  private navRight = h("button", { class: "nav-arrow right" });
  private topbar = h("header", { class: "topbar" });
  private dash = h("nav", { class: "dashboard", "aria-label": "Clubhouse" });
  private overlay = h("div", { class: "overlay", hidden: true });
  private toasts = h("div", { class: "toasts", "aria-live": "polite" });
  private timerEl = h("span", { class: "timer" });
  private timerInterval: ReturnType<typeof setInterval>;
  private dashButtons: Record<string, HTMLButtonElement> = {};
  /** 0 = day … 1 = night, from the local clock (daylight.ts). */
  private night = 0;
  private stopDaylight: () => void;

  constructor(
    private readonly send: (m: ClientMsg) => void,
    private readonly onLeave: () => void,
  ) {
    const saved = SCENES.findIndex((s) => s.id === storage.get(SCENE_KEY));
    this.sceneIndex = saved >= 0 ? saved : 0;

    this.navLeft.addEventListener("click", () => this.turn(-1));
    this.navRight.addEventListener("click", () => this.turn(1));
    this.stageEl.append(this.sceneHost, this.bannerEl, this.navLeft, this.navRight, this.tooltip, versionTag());

    for (const [id, label] of [
      ["map", "Map"],
      ["mail", "Mail"],
      ["case", "Case File"],
      ["backpack", "Backpack"],
      ["radio", "Radio"],
    ] as const) {
      const b = h(
        "button",
        { class: "dash-btn", "data-id": id, onclick: () => this.openPanel({ kind: id }) },
        icon(id),
        h("span", { class: "dash-label" }, label),
        h("span", { class: "badge", hidden: true }),
      );
      this.dashButtons[id] = b;
      this.dash.append(b);
    }

    this.overlay.addEventListener("click", (e) => {
      if (e.target === this.overlay) this.closePanel();
    });

    this.el = h("div", { class: "game" }, this.topbar, this.stageEl, this.dash, this.overlay, this.toasts);
    document.addEventListener("keydown", this.onKey);
    this.timerInterval = setInterval(() => this.tickTimer(), 1000);
    this.stopDaylight = followDaylight((n) => {
      this.night = n;
      this.sceneHost.querySelector("svg")?.style.setProperty("--night", String(n));
    });
  }

  destroy() {
    document.removeEventListener("keydown", this.onKey);
    clearInterval(this.timerInterval);
    this.stopDaylight();
    this.sceneCleanups.forEach((f) => f());
    this.panelCleanups.forEach((f) => f());
  }

  update(state: RoomState) {
    const first = !this.state;
    const prevCaseId = this.state?.activeCase?.id;
    this.state = state;
    if (first) {
      this.logSeen = lastSeq(state.log);
      this.lastFinished = state.activeCase?.finishedAt;
      this.renderScene(0);
    } else {
      this.announce(entriesAfter(state.log, this.logSeen));
      this.logSeen = Math.max(this.logSeen, lastSeq(state.log));
      if (prevCaseId !== state.activeCase?.id) this.renderScene(0); // new clues may live in this scene
      else this.refreshSpots();
    }
    const fin = state.activeCase?.finishedAt;
    if (fin && fin !== this.lastFinished) this.openPanel({ kind: "finished" });
    this.lastFinished = fin;

    this.renderTopbar();
    this.renderDashBadges();
    if (this.panel) this.renderPanel();
  }

  // ---- navigation ----------------------------------------------------------

  private get scene(): SceneDef {
    return SCENES[this.sceneIndex];
  }

  private turn(dir: -1 | 1) {
    this.goTo((this.sceneIndex + dir + SCENES.length) % SCENES.length, dir);
  }

  private goTo(index: number, dir: -1 | 0 | 1 = 0, highlightSpot?: string) {
    if (index !== this.sceneIndex) {
      this.sceneIndex = index;
      storage.set(SCENE_KEY, this.scene.id);
      this.renderScene(dir);
    }
    if (highlightSpot) {
      const g = this.sceneHost.querySelector(`[data-spot="${highlightSpot}"]`);
      g?.classList.remove("pinged");
      void (g as SVGGElement | null)?.getBBox?.(); // restart the animation
      g?.classList.add("pinged");
    }
  }

  private onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && this.panel) return this.closePanel();
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (this.panel) return;
    if (e.key === "ArrowLeft") this.turn(-1);
    else if (e.key === "ArrowRight") this.turn(1);
    else if (e.key.toLowerCase() === "m") this.openPanel({ kind: "map" });
  };

  private renderScene(dir: -1 | 0 | 1) {
    this.sceneCleanups.forEach((f) => f());
    this.sceneCleanups = [];
    const scene = this.scene;
    // Painting, then decorative overlays (no clicks), then hotspots traced over the painted objects.
    // Everything is clipped to the art so "meet" letterboxing never shows stray overlay bits.
    const spots = scene.spots
      .map((sp) => `<g data-spot="${sp.id}" class="spot"><path class="hit" d="${sp.shape}"/></g>`)
      .join("");
    const markup = `<defs><clipPath id="scene-clip"><rect width="${W}" height="${H}"/></clipPath></defs>
      <g clip-path="url(#scene-clip)">
        <image href="${SCENE_ART[scene.id].day}" width="${W}" height="${H}" preserveAspectRatio="none"/>
        <image class="night-layer" href="${SCENE_ART[scene.id].night}" width="${W}" height="${H}" preserveAspectRatio="none"/>
        <g pointer-events="none">
          <g class="day-layer">${scene.overlays?.day ?? ""}</g>
          <g class="night-layer">${scene.overlays?.night ?? ""}</g>
          ${scene.overlays?.always ?? ""}
        </g>
        ${spots}
      </g>`;
    const art = svg(markup, {
      viewBox: VIEWBOX,
      class: `scene${dir ? (dir > 0 ? " enter-right" : " enter-left") : ""}`,
      role: "img",
      "aria-label": scene.title,
      preserveAspectRatio: "xMidYMid meet",
    });

    for (const g of art.querySelectorAll<SVGGElement>("[data-spot]")) {
      const def = SPOTS[g.dataset.spot!];
      g.setAttribute("tabindex", "0");
      g.setAttribute("role", "button");
      g.setAttribute("aria-label", def.label);
      const open = (e: Event) => {
        e.stopPropagation();
        this.openPanel({ kind: "spot", arg: def.id });
      };
      g.addEventListener("click", open);
      g.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open(e);
        }
      });
      g.addEventListener("pointerenter", () => this.showTip(def.label));
      g.addEventListener("pointermove", (e) => this.moveTip(e));
      g.addEventListener("pointerleave", () => this.hideTip());
      g.addEventListener("focus", () => this.showTip(def.label, g));
      g.addEventListener("blur", () => this.hideTip());
    }

    // Clicking anywhere else in the room makes a little burst of magic sparkles.
    art.addEventListener("click", (e) => this.sparkle(art, e));

    art.style.setProperty("--night", String(this.night));
    this.sceneHost.replaceChildren(art);
    // Portrait phones pan across the wall; start centered.
    this.sceneHost.scrollLeft = (this.sceneHost.scrollWidth - this.sceneHost.clientWidth) / 2;
    this.bannerEl.textContent = scene.title;
    this.bannerEl.classList.remove("pop");
    void this.bannerEl.offsetWidth;
    this.bannerEl.classList.add("pop");

    const prev = SCENES[(this.sceneIndex - 1 + SCENES.length) % SCENES.length];
    const next = SCENES[(this.sceneIndex + 1) % SCENES.length];
    this.navLeft.replaceChildren(icon("left"), h("span", { class: "nav-label" }, prev.title));
    this.navRight.replaceChildren(h("span", { class: "nav-label" }, next.title), icon("right"));
    this.navLeft.setAttribute("aria-label", `Turn left to ${prev.title}`);
    this.navRight.setAttribute("aria-label", `Turn right to ${next.title}`);
    this.hideTip();
    this.refreshSpots();
  }

  private sparkle(art: SVGSVGElement, e: MouseEvent) {
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(art.getScreenCTM()?.inverse());
    const colors = ["#ff5c8a", "#f5b731", "#86d673", "#ffffff", "#ff9cb7"];
    const burst = svg(
      Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        const r = 5 + (i % 3) * 2;
        return `<path class="spark" style="--dx:${Math.cos(a) * 46}px;--dy:${Math.sin(a) * 46}px" fill="${colors[i % colors.length]}"
          d="M0 ${-r} L${r * 0.3} ${-r * 0.3} L${r} 0 L${r * 0.3} ${r * 0.3} L0 ${r} L${-r * 0.3} ${r * 0.3} L${-r} 0 L${-r * 0.3} ${-r * 0.3} Z"/>`;
      }).join(""),
    ).firstElementChild?.parentNode as SVGSVGElement;
    const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
    g.setAttribute("transform", `translate(${pt.x} ${pt.y})`);
    g.setAttribute("pointer-events", "none");
    g.append(...burst.childNodes);
    art.append(g);
    setTimeout(() => g.remove(), 800);
  }

  /** Update hotspot decorations (new-clue sparkle, mail, lamps) without redrawing the scene. */
  private refreshSpots() {
    const art = this.sceneHost.querySelector("svg");
    if (!art || !this.state) return;
    const c = this.state.activeCase;
    const newMail = this.state.mail.some((m) => m.status === "new");
    art.classList.toggle("has-mail", this.state.mail.some((m) => m.status !== "solved"));
    for (const g of art.querySelectorAll<SVGGElement>("[data-spot]")) {
      const id = g.dataset.spot!;
      const fresh = id === "mail-basket" ? newMail && !c : this.cluesAt(id).length > 0 && !this.seen.has(this.seenKey(id));
      g.classList.toggle("has-new", fresh);
    }
    // Animated clues that are visible in the scene itself (e.g. a blinking window).
    this.sceneCleanups.forEach((f) => f());
    this.sceneCleanups = [];
    for (const lampEl of art.querySelectorAll<SVGElement>("[data-lamp]")) {
      const clue = this.cluesAt(lampEl.dataset.lamp!).find((x) => x.kind === "morse-lamp");
      if (clue?.kind === "morse-lamp") this.sceneCleanups.push(playMorse(clue.code, (on) => lampEl.classList.toggle("lamp-on", on)));
    }
  }

  private seenKey(spot: string) {
    return `${this.state.activeCase?.id}:${spot}`;
  }

  /** My clues at a spot across all unlocked puzzles of the open case. */
  private cluesAt(spot: string): SpotClue[] {
    const c = this.state.activeCase;
    if (!c) return [];
    return c.puzzles.flatMap((p) => p.clues.filter((x): x is SpotClue => x.kind !== "tool" && x.spot === spot));
  }

  private showTip(label: string, anchor?: SVGGElement) {
    this.tooltip.textContent = label;
    this.tooltip.hidden = false;
    if (anchor) {
      const r = anchor.getBoundingClientRect();
      const s = this.stageEl.getBoundingClientRect();
      this.tooltip.style.left = `${r.left - s.left + r.width / 2}px`;
      this.tooltip.style.top = `${r.top - s.top}px`;
    }
  }
  private moveTip(e: PointerEvent) {
    const s = this.stageEl.getBoundingClientRect();
    this.tooltip.style.left = `${e.clientX - s.left}px`;
    this.tooltip.style.top = `${e.clientY - s.top - 14}px`;
  }
  private hideTip() {
    this.tooltip.hidden = true;
  }

  // ---- chrome ----------------------------------------------------------------

  private renderTopbar() {
    const s = this.state;
    const code = h(
      "button",
      {
        class: "chip code",
        title: "Copy invite link",
        onclick: () => {
          const link = `${location.origin}${location.pathname}?join=${s.code}`;
          navigator.clipboard?.writeText(link).then(() => this.toast("Invite link copied. Send it to your friends!"));
        },
      },
      s.mode === "solo" ? "Solo" : `Code ${s.code}`,
    );
    const avatars = h(
      "button",
      { class: "avatars", onclick: () => this.openPanel({ kind: "players" }), "aria-label": "Who's here" },
      ...s.players.map((p, i) =>
        h(
          "span",
          {
            class: `avatar${p.asleep ? " asleep" : ""}${p.id === s.you.id ? " me" : ""}`,
            style: `--c:${PLAYER_COLORS[i % PLAYER_COLORS.length]}`,
            title: p.name + (p.host ? " (host)" : "") + (p.asleep ? " (napping)" : ""),
          },
          p.name[0]?.toUpperCase() ?? "?",
        ),
      ),
    );
    const c = s.activeCase;
    const caseChip = c
      ? h("button", { class: "chip case-chip", onclick: () => this.openPanel({ kind: "case" }) }, c.subject, this.timerEl)
      : h("span", { class: "chip muted" }, "No case open");
    this.topbar.replaceChildren(
      h("div", { class: "brand" }, h("span", { class: "brand-dot" }), "Codebreaker's Club"),
      caseChip,
      h("div", { class: "spacer" }),
      avatars,
      code,
      h("button", { class: "chip ghost", onclick: () => this.leave() }, "Go home"),
    );
    this.tickTimer();
  }

  private tickTimer() {
    const c = this.state?.activeCase;
    if (!c) return;
    this.timerEl.textContent = formatDuration((c.finishedAt ?? Date.now()) - c.startedAt);
  }

  private renderDashBadges() {
    const s = this.state;
    const newMail = s.activeCase ? 0 : s.mail.filter((m) => m.status === "new").length;
    const tools = this.tools().size;
    this.setBadge("mail", newMail);
    this.setBadge("radio", this.unreadChat);
    this.setBadge("backpack", tools, true);
    this.dashButtons.case.classList.toggle("dim", !s.activeCase);
  }

  private setBadge(id: string, n: number, quiet = false) {
    const b = this.dashButtons[id].querySelector(".badge") as HTMLElement;
    b.hidden = n <= 0;
    b.textContent = String(n);
    b.classList.toggle("quiet", quiet);
  }

  private announce(entries: LogEntry[]) {
    for (const e of entries) {
      const mine = e.whoId === this.state.you.id;
      if (e.kind === "chat") {
        if (!mine && this.panel?.kind !== "radio") {
          this.unreadChat++;
          this.toast(`${e.who}: ${e.text}`, "chat");
        }
      } else if (e.kind === "solve") this.toast(`${mine ? "You" : e.who} ${e.text}`, "good");
      else if (e.kind === "mail" || e.kind === "hint" || e.kind === "share") {
        if (!mine) this.toast(`${e.who} ${e.text}`);
      } else if (e.kind === "system") this.toast(e.text);
    }
  }

  toast(text: string, tone: "chat" | "good" | "bad" | "" = "") {
    const t = h("div", { class: `toast ${tone}` }, text);
    this.toasts.append(t);
    setTimeout(() => t.classList.add("out"), 3200);
    setTimeout(() => t.remove(), 3700);
  }

  private leave() {
    const host = this.state.you.host && this.state.mode === "coop" && this.state.players.length > 1;
    const q = host ? "Close the clubhouse? This ends the game for everyone." : "Head home? You can come back with the clubhouse code.";
    if (this.state.mode === "solo" || confirm(q)) this.onLeave();
  }

  // ---- panels ----------------------------------------------------------------

  openPanel(p: Panel) {
    this.panel = p;
    this.panelSig = "";
    if (p.kind === "radio") this.unreadChat = 0;
    if (p.kind === "spot" && p.arg) this.seen.add(this.seenKey(p.arg));
    this.overlay.hidden = false;
    this.hideTip();
    this.renderPanel();
    this.renderDashBadges();
    this.refreshSpots();
    for (const [id, b] of Object.entries(this.dashButtons)) b.classList.toggle("active", id === p.kind);
  }

  closePanel() {
    this.panel = undefined;
    this.panelCleanups.forEach((f) => f());
    this.panelCleanups = [];
    this.overlay.hidden = true;
    this.overlay.replaceChildren();
    for (const b of Object.values(this.dashButtons)) b.classList.remove("active");
  }

  /** Re-render the open panel only when its data changed, keeping typed input. */
  private renderPanel() {
    const p = this.panel!;
    const sig = this.panelSignature(p);
    if (sig === this.panelSig) return;
    this.panelSig = sig;

    const kept = new Map<string, string>();
    this.overlay.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("[data-keep]").forEach((el) => kept.set(el.dataset.keep!, el.value));
    const focused = (document.activeElement as HTMLElement | null)?.dataset?.keep;

    this.panelCleanups.forEach((f) => f());
    this.panelCleanups = [];
    const { title, body, wide } = this.panelContent(p);
    const card = h(
      "section",
      { class: `panel panel-${p.kind}${wide ? " wide" : ""}`, role: "dialog", "aria-label": title },
      h("header", { class: "panel-head" }, h("h2", {}, title), h("button", { class: "icon-btn", onclick: () => this.closePanel(), "aria-label": "Close" }, icon("close"))),
      h("div", { class: "panel-body" }, body),
    );
    this.overlay.replaceChildren(card);

    this.overlay.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("[data-keep]").forEach((el) => {
      const v = kept.get(el.dataset.keep!);
      if (v !== undefined) el.value = v;
      if (el.dataset.keep === focused) el.focus();
    });
    const log = this.overlay.querySelector(".radio-log");
    if (log) log.scrollTop = log.scrollHeight;
  }

  private panelSignature(p: Panel): string {
    const s = this.state;
    const c = s.activeCase;
    switch (p.kind) {
      case "spot":
        return JSON.stringify([p.arg, c?.id, c?.puzzles.filter((x) => x.spots.includes(p.arg!)), p.arg === "mail-basket" && s.mail, s.players]);
      case "mail":
        return JSON.stringify([s.mail, c?.id, c?.finishedAt]);
      case "case":
        return JSON.stringify([c, s.players]);
      case "backpack":
        return JSON.stringify([[...this.tools()], s.players]);
      case "radio":
        return String(lastSeq(s.log));
      case "players":
        return JSON.stringify([s.players, c?.held]);
      case "map":
        return String(this.sceneIndex);
      case "finished":
        return JSON.stringify(c?.finishedAt);
    }
  }

  private panelContent(p: Panel): { title: string; body: Node; wide?: boolean } {
    switch (p.kind) {
      case "spot":
        return p.arg === "mail-basket" ? { title: "Mail basket", body: this.mailBody() } : this.spotPanel(p.arg!);
      case "mail":
        return { title: "Mail basket", body: this.mailBody() };
      case "case":
        return { title: "Case File", body: this.caseBody(), wide: true };
      case "backpack":
        return { title: "Backpack", body: this.backpackBody(), wide: true };
      case "radio":
        return { title: "Radio", body: this.radioBody() };
      case "players":
        return { title: "Who's in the clubhouse", body: this.playersBody() };
      case "map":
        return { title: "Clubhouse map", body: this.mapBody() };
      case "finished":
        return { title: "Case closed!", body: this.finishedBody() };
    }
  }

  private spotPanel(spot: string): { title: string; body: Node; wide?: boolean } {
    const def = SPOTS[spot];
    const c = this.state.activeCase;
    const puzzles = c?.puzzles.filter((x) => x.spots.includes(spot)) ?? [];
    const body = h("div", { class: "closeup" });
    if (!puzzles.length) {
      body.append(h("p", { class: "idle" }, def.idle));
      return { title: def.label, body };
    }
    for (const pz of puzzles) body.append(this.puzzleAtSpot(pz, spot));
    return { title: def.label, body, wide: true };
  }

  private puzzleAtSpot(pz: PuzzleView, spot: string): HTMLElement {
    const sec = h("div", { class: `puzzle-block${pz.solved ? " solved" : ""}` }, h("h3", {}, pz.title));
    if (pz.locked) {
      sec.append(h("p", { class: "muted" }, "Something here matters, but not yet. Crack an earlier puzzle first."));
      return sec;
    }
    sec.append(h("p", { class: "flavor" }, pz.flavor));
    const clues = pz.clues.filter((x): x is SpotClue => x.kind !== "tool" && x.spot === spot);
    for (const clue of clues) {
      const { el, stop } = renderClue(clue);
      if (stop) this.panelCleanups.push(stop);
      el.append(this.giveControl([clue.id]) ?? "");
      sec.append(el);
    }
    if (!clues.length && spot !== pz.lockSpot)
      sec.append(h("p", { class: "teammate" }, "You don't see anything useful here, but a teammate might. Ask on the radio!"));
    if (pz.clues.some((x) => x.kind === "tool") && clues.length)
      sec.append(h("p", { class: "muted small" }, "There's something in your backpack that might help."));
    if (spot === pz.lockSpot) sec.append(this.answerForm(pz));
    return sec;
  }

  private answerForm(pz: PuzzleView): HTMLElement {
    if (pz.solved) return h("div", { class: "stamp" }, `Cracked by ${pz.solvedBy}`);
    const input = h("input", {
      "data-keep": `answer-${pz.id}`,
      placeholder: pz.answerFormat,
      autocomplete: "off",
      spellcheck: "false",
      maxlength: 64,
      "aria-label": `Answer for ${pz.title}`,
    });
    const form = h(
      "form",
      { class: "answer" },
      input,
      h("button", { class: "btn primary", type: "submit" }, "Try it"),
    );
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!input.value.trim()) return;
      this.send({ t: "submit", puzzleId: pz.id, answer: input.value });
    });
    const hints = h(
      "div",
      { class: "hints" },
      ...pz.hintsRevealed.map((t, i) => h("p", { class: "hint" }, h("b", {}, `Hint ${i + 1}: `), t)),
      pz.hintsRemaining > 0
        ? h("button", { class: "btn small ghost", onclick: () => this.send({ t: "hint", puzzleId: pz.id }) }, `Ask Eve for a hint (${pz.hintsRemaining} left)`)
        : null,
    );
    return h("div", { class: "lock" }, h("div", { class: "muted small" }, `Answer: ${pz.answerFormat}`), form, hints);
  }

  /** Called when the host answers a submission. */
  onResult(puzzleId: string, correct: boolean) {
    if (correct) return; // the solve toast covers it
    const input = this.overlay.querySelector<HTMLInputElement>(`[data-keep="answer-${puzzleId}"]`);
    input?.classList.remove("shake");
    void input?.offsetWidth;
    input?.classList.add("shake");
    this.toast("Not quite. Keep at it!", "bad");
  }

  private mailBody(): Node {
    const s = this.state;
    if (!s.mail.length)
      return h(
        "div",
        { class: "empty" },
        svg(
          `<rect x="10" y="30" width="100" height="64" rx="6" fill="var(--paper)" stroke="var(--rind-deep)" stroke-width="4"/><path d="M12 34l48 34 48-34" fill="none" stroke="var(--melon-deep)" stroke-width="4"/>`,
          { viewBox: "0 0 120 110", class: "empty-art", "aria-hidden": "true" },
        ),
        h("p", {}, h("b", {}, "No mail yet.")),
        h("p", { class: "muted" }, "Eve's mom checks the mailbox every afternoon. When a puzzle arrives from somewhere in the world, it'll show up here."),
      );
    const active = s.activeCase;
    return h(
      "ul",
      { class: "mail-list" },
      ...s.mail.map((m) => {
        const isActive = active?.id === m.id;
        const busy = !!active && !active.finishedAt && !isActive;
        return h(
          "li",
          { class: `letter ${m.status}` },
          h("div", { class: "letter-from" }, `From ${m.from}`),
          h("div", { class: "letter-subject" }, m.subject),
          h(
            "div",
            { class: "row" },
            m.status === "solved" ? h("span", { class: "tag good" }, "Solved") : null,
            isActive
              ? [
                  h("button", { class: "btn primary small", onclick: () => this.openPanel({ kind: "case" }) }, "Read letter"),
                  h("button", { class: "btn ghost small", onclick: () => this.send({ t: "close-case" }) }, "Put it back"),
                ]
              : h(
                  "button",
                  {
                    class: "btn primary small",
                    disabled: busy,
                    title: busy ? "Finish or put back the open case first" : undefined,
                    onclick: () => {
                      this.send({ t: "open-case", caseId: m.id });
                      this.openPanel({ kind: "case" });
                    },
                  },
                  m.status === "solved" ? "Play again" : "Open together",
                ),
          ),
        );
      }),
    );
  }

  private caseBody(): Node {
    const c = this.state.activeCase;
    if (!c)
      return h(
        "div",
        { class: "empty" },
        h("p", {}, h("b", {}, "No case open.")),
        h("p", { class: "muted" }, "Pick a letter from the mail basket by the pink door to start one."),
        h("button", { class: "btn primary", onclick: () => this.openPanel({ kind: "mail" }) }, "Check the mail"),
      );
    return h(
      "div",
      { class: "case-file" },
      h("div", { class: "letter-paper" }, h("div", { class: "letter-from" }, `From ${c.from}`), ...c.letter.split("\n").map((l) => (l ? h("p", {}, l) : h("br")))),
      this.rolesBlock(c),
      h("h3", {}, "Puzzles"),
      h("ul", { class: "puzzle-list" }, ...c.puzzles.map((p) => this.puzzleRow(p))),
      h(
        "div",
        { class: "row muted small" },
        `Hints used: ${c.hintsUsed}`,
        h("span", {}, " · "),
        `Wrong guesses: ${c.wrongGuesses}`,
      ),
    );
  }

  private rolesBlock(c: CaseView): Node {
    if (this.state.mode === "solo" || this.state.players.length === 1)
      return h("p", { class: "muted small" }, "Playing solo: you see every clue.");
    return h(
      "div",
      { class: "roles" },
      h("p", {}, "The clues are split between you, so talk it out! You can also give a clue or tool to a teammate."),
      h(
        "ul",
        { class: "role-list" },
        ...this.state.players.map((p) => h("li", {}, `${p.name}: `, h("span", { class: "tag" }, heldLabel(c.held[p.id])))),
      ),
    );
  }

  private puzzleRow(p: PuzzleView): HTMLElement {
    const status = p.solved ? "Cracked" : p.locked ? "Locked" : "Open";
    const where = p.locked ? [] : [...new Set(p.clues.flatMap((x) => (x.kind === "tool" ? [] : [x.spot])).concat(p.lockSpot))];
    return h(
      "li",
      { class: `puzzle-row ${status.toLowerCase()}` },
      h("div", { class: "row" }, h("b", {}, p.title), h("span", { class: `tag ${p.solved ? "good" : ""}` }, status)),
      p.locked ? null : h("p", { class: "muted small" }, p.flavor),
      where.length
        ? h(
            "div",
            { class: "row wrap" },
            ...where.map((sp) => {
              const def = SPOTS[sp];
              return h(
                "button",
                {
                  class: "btn tiny ghost",
                  onclick: () => {
                    this.closePanel();
                    this.goTo(SCENES.findIndex((s) => s.id === def.scene), 0, sp);
                  },
                },
                `${def.label} →`,
              );
            }),
          )
        : null,
    );
  }

  /** The tools in this player's backpack, each with the ids of the held items that grant it. */
  private tools(): Map<ToolId, string[]> {
    const tools = new Map<ToolId, string[]>();
    for (const p of this.state.activeCase?.puzzles ?? [])
      for (const x of p.clues) if (x.kind === "tool") tools.set(x.tool, [...(tools.get(x.tool) ?? []), x.id]);
    return tools;
  }

  /** A "Give to…" picker that hands the given items to an awake teammate; null when there is nobody to give to. */
  private giveControl(items: string[]): HTMLElement | null {
    const s = this.state;
    const mates = s.players.filter((p) => p.id !== s.you.id && !p.asleep);
    if (!mates.length) return null;
    const pick = h(
      "select",
      { class: "give", "aria-label": "Give to a teammate" },
      h("option", { value: "" }, "Give to…"),
      ...mates.map((p) => h("option", { value: p.id }, p.name)),
    );
    pick.addEventListener("change", () => {
      if (pick.value) this.send({ t: "share", items, to: pick.value });
    });
    return pick;
  }

  private backpackBody(): Node {
    const held = this.tools();
    const tools = [...held.keys()];
    const tabs = h("div", { class: "tabs", role: "tablist" });
    const view = h("div", { class: "tab-view" });
    const items: { id: string; name: string; make: () => Node }[] = [
      { id: "notepad", name: "Notepad", make: () => h("div", {}, h("p", { class: "muted small" }, "Saved on this device only."), notepad()) },
      ...tools.map((t) => ({ id: t, name: TOOL_INFO[t].name, make: () => h("div", {}, h("p", { class: "muted small" }, TOOL_INFO[t].blurb), this.giveControl(held.get(t)!), renderTool(t)) })),
    ];
    const select = (id: string) => {
      tabs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.id === id)));
      view.replaceChildren(items.find((i) => i.id === id)!.make());
    };
    for (const it of items) tabs.append(h("button", { class: "tab", role: "tab", "data-id": it.id, onclick: () => select(it.id) }, it.name));
    select(items[items.length - 1].id);
    return h(
      "div",
      {},
      tools.length ? null : h("p", { class: "muted" }, "Just a pencil and a notepad for now. Tools show up here when a case needs them."),
      tabs,
      view,
    );
  }

  private radioBody(): Node {
    const s = this.state;
    const log = h(
      "ul",
      { class: "radio-log" },
      ...s.log.map((e) =>
        h(
          "li",
          { class: `log ${e.kind}` },
          e.who ? h("b", {}, e.kind === "chat" ? `${e.who}: ` : `${e.who} `) : null,
          e.text,
        ),
      ),
    );
    const input = h("input", { "data-keep": "radio", placeholder: s.players.length > 1 ? "Say something…" : "Talk to yourself…", maxlength: 300, autocomplete: "off" });
    const form = h("form", { class: "answer" }, input, h("button", { class: "btn primary", type: "submit" }, "Send"));
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!input.value.trim()) return;
      this.send({ t: "chat", text: input.value });
      input.value = "";
    });
    queueMicrotask(() => input.focus());
    return h("div", { class: "radio" }, log, form);
  }

  private playersBody(): Node {
    const s = this.state;
    return h(
      "div",
      {},
      h(
        "ul",
        { class: "player-list" },
        ...s.players.map((p, i) =>
          h(
            "li",
            {},
            h("span", { class: `avatar${p.asleep ? " asleep" : ""}`, style: `--c:${PLAYER_COLORS[i % PLAYER_COLORS.length]}` }, p.name[0]?.toUpperCase() ?? "?"),
            h("span", {}, p.name, p.id === s.you.id ? " (you)" : "", p.host ? " · host" : "", p.asleep ? " · napping" : ""),
            s.activeCase ? h("span", { class: "tag" }, heldLabel(s.activeCase.held[p.id])) : null,
            s.you.host && p.asleep && !p.host ? this.napperControls(p) : null,
          ),
        ),
      ),
      s.mode === "coop"
        ? h("p", { class: "muted small" }, `Up to 6 codebreakers. Share code `, h("b", {}, s.code), ` to invite friends.`)
        : h("p", { class: "muted small" }, "Solo clubhouse."),
    );
  }

  /** Host-only actions on a napping player: hand their clues to someone awake, or send them home. */
  private napperControls(p: PlayerView): HTMLElement {
    const s = this.state;
    const awake = s.players.filter((x) => x.id !== p.id && !x.asleep);
    const handOver =
      s.activeCase?.held[p.id] && awake.length
        ? h(
            "select",
            { class: "give", "aria-label": `Hand ${p.name}'s clues to` },
            h("option", { value: "" }, "Hand clues to…"),
            ...awake.map((x) => h("option", { value: x.id }, x.id === s.you.id ? `${x.name} (you)` : x.name)),
          )
        : null;
    handOver?.addEventListener("change", () => {
      if (handOver.value) this.send({ t: "hand-over", from: p.id, to: handOver.value });
    });
    const sendHome = h(
      "button",
      {
        class: "btn tiny ghost",
        onclick: () => {
          if (confirm(`Send ${p.name} home? Their seat opens up, and they can join again with the clubhouse code.`)) this.send({ t: "send-home", playerId: p.id });
        },
      },
      "Send home",
    );
    return h("span", { class: "napper-controls" }, handOver, sendHome);
  }

  private mapBody(): Node {
    const cell = (wall: SceneDef["wall"]) => {
      const i = SCENES.findIndex((s) => s.wall === wall);
      const sc = SCENES[i];
      return h(
        "button",
        {
          class: `map-wall ${wall}${i === this.sceneIndex ? " here" : ""}`,
          onclick: () => {
            this.closePanel();
            this.goTo(i, 0);
          },
        },
        sc.title,
        i === this.sceneIndex ? h("span", { class: "you-are-here" }, "You are here") : null,
      );
    };
    return h(
      "div",
      { class: "map" },
      cell("north"),
      cell("west"),
      h("div", { class: "map-floor" }, svg(`<path d="M10 40 A 30 30 0 0 0 70 40 Z" fill="var(--rind)"/><path d="M15 40 A 25 25 0 0 0 65 40 Z" fill="var(--melon)"/>`, { viewBox: "0 0 80 80", "aria-hidden": "true" })),
      cell("east"),
      cell("south"),
      h("p", { class: "muted small map-tip" }, "Tip: use ← and → to turn, M for the map."),
    );
  }

  private finishedBody(): Node {
    const c = this.state.activeCase;
    if (!c?.finishedAt) return h("p", {}, "");
    return h(
      "div",
      { class: "finished" },
      h("p", { class: "outro" }, c.outro),
      h(
        "dl",
        { class: "stats" },
        h("dt", {}, "Time"),
        h("dd", {}, formatDuration(c.finishedAt - c.startedAt)),
        h("dt", {}, "Hints"),
        h("dd", {}, String(c.hintsUsed)),
        h("dt", {}, "Wrong guesses"),
        h("dd", {}, String(c.wrongGuesses)),
      ),
      h("button", { class: "btn primary", onclick: () => this.openPanel({ kind: "mail" }) }, "Back to the mail"),
    );
  }
}
