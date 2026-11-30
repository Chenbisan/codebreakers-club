import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { WebSocketServer, type WebSocket } from "ws";
import { LIMITS, type ClientMsg, type ServerMsg } from "../shared/protocol.ts";
import { CASES } from "./content/index.ts";
import { GameError, RoomManager, type Connection, type Room } from "./rooms.ts";

const PORT = Number(process.env.PORT ?? 8787);
const DIST = resolve(import.meta.dirname, "../../dist");
const MAX_MSG_BYTES = 4096;

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

// In production the same process serves the built client from dist/.
// In dev, Vite serves the client and proxies /ws here.
const http = createServer((req, res) => {
  if (!existsSync(DIST)) {
    res.writeHead(404).end("Client not built. Run `npm run build`, or use `npm run dev`.");
    return;
  }
  const urlPath = decodeURIComponent((req.url ?? "/").split("?")[0]);
  let file = normalize(join(DIST, urlPath));
  if (!file.startsWith(DIST)) {
    res.writeHead(403).end();
    return;
  }
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(DIST, "index.html");
  res.writeHead(200, { "Content-Type": MIME[extname(file)] ?? "application/octet-stream" });
  createReadStream(file).pipe(res);
});

const rooms = new RoomManager(CASES);
setInterval(() => rooms.sweep(), 60_000).unref();

const wss = new WebSocketServer({ server: http, path: "/ws", maxPayload: MAX_MSG_BYTES });

wss.on("connection", (ws: WebSocket) => {
  const conn: Connection = {
    send: (msg: ServerMsg) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(msg)),
  };
  let room: Room | undefined;
  let player: ReturnType<Room["join"]> | undefined;

  ws.on("message", (raw) => {
    let msg: ClientMsg;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return conn.send({ t: "error", message: "Bad message." });
    }
    try {
      if (!room || !player) {
        switch (msg.t) {
          case "create":
            room = rooms.create(msg.mode === "coop" ? "coop" : "solo");
            player = room.join(str(msg.name, LIMITS.name), conn);
            break;
          case "join":
            room = rooms.get(str(msg.code, 8));
            player = room.join(str(msg.name, LIMITS.name), conn);
            break;
          case "resume":
            room = rooms.get(str(msg.code, 8));
            player = room.resume(str(msg.token, 64), conn);
            break;
          default:
            throw new GameError("Join a room first.");
        }
        conn.send({ t: "joined", code: room.code, token: player.token });
        room.broadcast();
        return;
      }
      switch (msg.t) {
        case "submit": {
          const correct = room.submit(player, str(msg.puzzleId, 64), str(msg.answer, LIMITS.answer));
          conn.send({ t: "result", puzzleId: msg.puzzleId, correct });
          break;
        }
        case "open-case":
          room.openCase(player, str(msg.caseId, 64));
          break;
        case "close-case":
          room.closeCase(player);
          break;
        case "hint":
          room.hint(player, str(msg.puzzleId, 64));
          break;
        case "chat":
          room.chat(player, str(msg.text, LIMITS.chat));
          break;
        case "leave":
          room.leave(player);
          room = player = undefined;
          return;
        default:
          throw new GameError("Unknown action.");
      }
      room.broadcast();
    } catch (err) {
      if (err instanceof GameError) {
        // Failing to enter a room is fatal for the client (back to the title screen).
        conn.send({ t: "error", message: err.message, fatal: !player });
        if (!player) room = undefined;
      } else {
        console.error(err);
        conn.send({ t: "error", message: "Something went wrong." });
      }
    }
  });

  ws.on("close", () => {
    if (room && player) room.disconnect(player, conn);
  });
});

function str(v: unknown, max: number): string {
  return typeof v === "string" ? v.slice(0, max) : "";
}

http.listen(PORT, () => console.log(`Codebreaker's Club server on http://localhost:${PORT}`));
