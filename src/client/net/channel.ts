// Room message channel. Same approach as Potato Quiz: Supabase Realtime
// broadcast when configured, otherwise a BroadcastChannel that links tabs in
// the same browser (handy for testing with no network service).

// Supabase project URL + publishable key. Public by design: it only allows
// broadcast on public channels. Blank both to test between local tabs only.
export const NET_CONFIG = {
  url: "https://vatbltqkvqksimbmkqql.supabase.co",
  key: "sb_publishable_aFpZS_M6eDkrOreWfAYfMQ_gaj5slzK",
};

const PREFIX = "cbc-"; // keeps our rooms apart from other games on the same project

export interface Channel {
  send(payload: unknown): void;
  close(): void;
}

export interface ChannelEvents {
  onMessage(payload: unknown): void;
  /** Reconnected after a drop (not fired for the first connect). */
  onUp?(): void;
  onDown?(): void;
}

type SupabaseClient = import("@supabase/supabase-js").SupabaseClient;
let client: Promise<SupabaseClient> | undefined;

export async function openChannel(code: string, ev: ChannelEvents): Promise<Channel> {
  const name = PREFIX + code;
  if (NET_CONFIG.url && NET_CONFIG.key && !forceLocal()) {
    client ??= import("@supabase/supabase-js").then((m) => m.createClient(NET_CONFIG.url, NET_CONFIG.key));
    let sb: SupabaseClient;
    try {
      sb = await client;
    } catch {
      client = undefined;
      throw new Error("Couldn't reach the online-play service. Check your connection.");
    }
    const ch = sb.channel(name, { config: { broadcast: { self: false } } });
    ch.on("broadcast", { event: "m" }, ({ payload }) => ev.onMessage(payload));
    let first = true;
    await new Promise<void>((resolve, reject) =>
      ch.subscribe((status) => {
        if (status === "SUBSCRIBED") {
          if (first) {
            first = false;
            resolve();
          } else ev.onUp?.();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          if (first) reject(new Error("Couldn't connect to the clubhouse."));
          else ev.onDown?.();
        }
      }),
    );
    return {
      send: (payload) => void ch.send({ type: "broadcast", event: "m", payload }),
      close: () => void sb.removeChannel(ch),
    };
  }
  const bc = new BroadcastChannel(name);
  bc.onmessage = (e) => ev.onMessage(e.data);
  return { send: (p) => bc.postMessage(p), close: () => bc.close() };
}

/** `?local` in the URL forces the in-browser channel (for testing without Supabase). */
function forceLocal() {
  return new URLSearchParams(location.search).has("local");
}
