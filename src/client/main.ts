import "./style.css";
import type { ServerMsg } from "../shared/protocol.ts";
import { watchIdle } from "./idle.ts";
import { GuestSession, HostSession, savedSession, type NetStatus, type Session, type SessionEvents } from "./net/session.ts";
import { Game } from "./ui/game.ts";
import { h } from "./ui/dom.ts";
import { renderTitle } from "./ui/title.ts";

const app = document.getElementById("app")!;
const statusEl = h("div", { class: "conn-status", hidden: true });
document.body.append(statusEl);

let game: Game | undefined;
let session: Session | undefined;
let stopIdleWatch: (() => void) | undefined;
/** On the "Heading to the clubhouse…" screen, waiting for the host to answer. */
let loading = false;

const STATUS_TEXT: Record<NetStatus, string> = {
  ok: "",
  connecting: "Connection lost. Reconnecting…",
  "host-away": "Waiting for the host to come back…",
};

const events: SessionEvents = {
  onMessage,
  onStatus(s) {
    statusEl.hidden = s === "ok" || !(game || loading);
    statusEl.textContent = STATUS_TEXT[s];
  },
};

function onMessage(msg: ServerMsg) {
  switch (msg.t) {
    case "joined":
      setInvite(msg.code);
      break;
    case "state":
      if (!game) {
        game = new Game((m) => session?.send(m), () => goHome());
        app.replaceChildren(game.el);
        // Co-op only: tell the host when this player dozes off or comes back.
        if (msg.state.mode === "coop") stopIdleWatch = watchIdle((idle) => session?.send({ t: "idle", idle }));
      }
      setInvite(msg.state.mode === "coop" ? msg.state.code : "");
      game.update(msg.state);
      break;
    case "result":
      game?.onResult(msg.puzzleId, msg.correct);
      break;
    case "error":
      if (msg.fatal) goHome(msg.message, false);
      else game?.toast(msg.message, "bad");
      break;
  }
}

/** Keep the address bar on the invite link (?join=CODE) while in a co-op clubhouse. */
function setInvite(code: string) {
  const url = new URL(location.href);
  if (code) url.searchParams.set("join", code);
  else url.searchParams.delete("join");
  history.replaceState(null, "", url);
}

async function start(make: () => Promise<Session>) {
  app.replaceChildren(h("div", { class: "loading" }, "Heading to the clubhouse…"));
  loading = true;
  try {
    session = await make();
  } catch (err) {
    savedSession.set(null);
    statusEl.hidden = true;
    showTitle(err instanceof Error ? err.message : "Couldn't open the clubhouse.");
  } finally {
    loading = false;
  }
}

function goHome(error?: string, notify = true) {
  if (notify) session?.leave();
  session = undefined;
  stopIdleWatch?.();
  stopIdleWatch = undefined;
  game?.destroy();
  game = undefined;
  statusEl.hidden = true;
  setInvite("");
  showTitle(error);
}

function showTitle(error?: string, joinCode = "") {
  app.replaceChildren(
    renderTitle(
      {
        create: (name, mode) => void start(() => HostSession.start(name, mode, events)),
        join: (name, code) => void start(() => GuestSession.join(code, name, events)),
      },
      error,
      joinCode,
    ),
  );
}

// Resume a seat after a refresh, follow an invite link, or show the title screen.
const invite = (new URLSearchParams(location.search).get("join") ?? "").toUpperCase();
const saved = savedSession.get();
if (saved && (!invite || invite === saved.code)) {
  void start(() => (saved.kind === "host" ? HostSession.resume(events) : GuestSession.resume(saved, events)));
} else {
  showTitle(undefined, invite);
}
