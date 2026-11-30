import type { ClientMsg, ServerMsg } from "../shared/protocol.ts";
import { storage } from "./ui/dom.ts";

const SESSION_KEY = "cbc.session";

export interface Session {
  code: string;
  token: string;
}

type Handler = (msg: ServerMsg) => void;
type StatusHandler = (status: "connecting" | "open" | "closed") => void;

/**
 * Single WebSocket with automatic reconnect. Once joined, the session token is
 * kept in localStorage so a refresh or dropped connection resumes the same seat.
 */
export class Net {
  private ws?: WebSocket;
  private queue: ClientMsg[] = [];
  private retry = 0;
  private wantOpen = false;

  constructor(
    private readonly onMessage: Handler,
    private readonly onStatus: StatusHandler,
  ) {}

  get session(): Session | null {
    try {
      return JSON.parse(storage.get(SESSION_KEY) ?? "null");
    } catch {
      return null;
    }
  }

  set session(s: Session | null) {
    if (s) storage.set(SESSION_KEY, JSON.stringify(s));
    else storage.remove(SESSION_KEY);
  }

  send(msg: ClientMsg) {
    this.wantOpen = true;
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
    else {
      this.queue.push(msg);
      this.connect();
    }
  }

  close() {
    this.wantOpen = false;
    this.queue = [];
    this.ws?.close();
    this.ws = undefined;
  }

  private connect() {
    if (this.ws && this.ws.readyState <= WebSocket.OPEN) return;
    const url = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;
    this.onStatus("connecting");
    ws.onopen = () => {
      this.retry = 0;
      this.onStatus("open");
      // After a drop, re-attach to our seat before anything else.
      const s = this.session;
      const pending = this.queue.splice(0);
      const startsSession = pending.some((m) => m.t === "create" || m.t === "join" || m.t === "resume");
      if (s && !startsSession) ws.send(JSON.stringify({ t: "resume", ...s } satisfies ClientMsg));
      for (const m of pending) ws.send(JSON.stringify(m));
    };
    ws.onmessage = (e) => {
      try {
        this.onMessage(JSON.parse(e.data));
      } catch (err) {
        console.error("Bad server message", err);
      }
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = undefined;
      this.onStatus("closed");
      if (this.wantOpen && this.session) {
        const delay = Math.min(8000, 500 * 2 ** this.retry++);
        setTimeout(() => this.connect(), delay);
      }
    };
  }
}
