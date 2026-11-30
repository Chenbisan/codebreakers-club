// Signed room messages (ECDSA P-256 via Web Crypto), same scheme as Potato Quiz.
// Anyone who knows a room code can listen and send on its channel, so:
//  - each guest has its own key. The host binds it on the guest's first join and
//    only accepts that guest's moves signed with it, with an increasing counter,
//    so moves can't be faked or replayed.
//  - the host signs what it sends. A guest trusts the host key from its first
//    reply and ignores anything signed by another key.
import { storage } from "../ui/dom.ts";

export type PubKey = { kty: string; crv: string; x: string; y: string };

const ALG = { name: "ECDSA", namedCurve: "P-256" } as const;
const USE = { name: "ECDSA", hash: "SHA-256" } as const;
const STORE = "cbc.key";

const stableJson = (v: unknown): string =>
  JSON.stringify(
    (function sort(x: unknown): unknown {
      if (Array.isArray(x)) return x.map(sort);
      if (x && typeof x === "object")
        return Object.fromEntries(Object.keys(x).sort().map((k) => [k, sort((x as Record<string, unknown>)[k])]));
      return x;
    })(v),
  );
const b64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const enc = (v: unknown) => new TextEncoder().encode(stableJson(v));

let mine: Promise<{ priv: CryptoKey; pub: PubKey }> | undefined;

/** This browser's key pair, created once and kept in localStorage. */
export function myKey() {
  return (mine ??= (async () => {
    try {
      const k = JSON.parse(storage.get(STORE) ?? "null");
      if (k?.priv && k?.pub) return { priv: await crypto.subtle.importKey("jwk", k.priv, ALG, false, ["sign"]), pub: k.pub as PubKey };
    } catch {
      /* fall through and make a new one */
    }
    const k = await crypto.subtle.generateKey(ALG, true, ["sign", "verify"]);
    const priv = await crypto.subtle.exportKey("jwk", k.privateKey);
    const { kty, crv, x, y } = (await crypto.subtle.exportKey("jwk", k.publicKey)) as Required<JsonWebKey>;
    const pub = { kty, crv, x, y };
    storage.set(STORE, JSON.stringify({ priv, pub }));
    return { priv: k.privateKey, pub };
  })());
}

export async function sign<T extends object>(body: T): Promise<T & { sig: string }> {
  const { priv } = await myKey();
  return { ...body, sig: b64(await crypto.subtle.sign(USE, priv, enc(body))) };
}

const imported = new Map<string, CryptoKey>();

export async function verify(m: unknown, pub: PubKey | undefined): Promise<boolean> {
  try {
    if (!pub || !m || typeof m !== "object") return false;
    const { sig, ...body } = m as { sig?: unknown };
    if (typeof sig !== "string" || sig.length > 200) return false;
    const id = `${pub.x}.${pub.y}`;
    let key = imported.get(id);
    if (!key) {
      key = await crypto.subtle.importKey("jwk", { kty: pub.kty, crv: pub.crv, x: pub.x, y: pub.y }, ALG, false, ["verify"]);
      imported.set(id, key);
    }
    return await crypto.subtle.verify(USE, key, unb64(sig), enc(body));
  } catch {
    return false;
  }
}

export const samePub = (a?: PubKey, b?: PubKey) => !!a && !!b && a.x === b.x && a.y === b.y;
