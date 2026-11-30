import "./style.css";
import type { ServerMsg } from "../shared/protocol.ts";
import { Net } from "./net.ts";
import { Game } from "./ui/game.ts";
import { h } from "./ui/dom.ts";
import { renderTitle } from "./ui/title.ts";

const app = document.getElementById("app")!;
const statusEl = h("div", { class: "conn-status", hidden: true });
document.body.append(statusEl);

let game: Game | undefined;

const net = new Net(onMessage, (status) => {
  statusEl.hidden = status === "open" || !game;
  statusEl.textContent = status === "connecting" ? "Connecting…" : "Connection lost. Reconnecting…";
});

function onMessage(msg: ServerMsg) {
  switch (msg.t) {
    case "joined":
      net.session = { code: msg.code, token: msg.token };
      history.replaceState(null, "", `#${msg.code}`);
      break;
    case "state":
      if (!game) {
        game = new Game((m) => net.send(m), showTitle);
        app.replaceChildren(game.el);
      }
      game.update(msg.state);
      break;
    case "result":
      game?.onResult(msg.puzzleId, msg.correct);
      break;
    case "error":
      if (msg.fatal) {
        net.session = null;
        showTitle(msg.message);
      } else game?.toast(msg.message, "bad");
      break;
  }
}

function showTitle(error?: string) {
  game?.destroy();
  game = undefined;
  net.close();
  statusEl.hidden = true;
  history.replaceState(null, "", location.pathname);
  app.replaceChildren(
    renderTitle(
      {
        create: (name, mode) => net.send({ t: "create", name, mode }),
        join: (name, code) => net.send({ t: "join", name, code }),
      },
      error,
    ),
  );
  // A shared link like /#ABCD pre-fills the join code.
  const hash = location.hash.slice(1);
  if (hash) (document.getElementById("code") as HTMLInputElement | null)?.setAttribute("value", hash);
}

// Resume an existing seat after a refresh; otherwise show the title screen.
const invite = location.hash.slice(1).toUpperCase();
const s = net.session;
if (s && (!invite || invite === s.code)) {
  app.replaceChildren(h("div", { class: "loading" }, "Heading to the clubhouse…"));
  net.send({ t: "resume", ...s });
} else {
  showTitle();
  if (invite) (document.getElementById("code") as HTMLInputElement).value = invite;
}
