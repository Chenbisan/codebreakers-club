import type { LogEntry } from "../../shared/protocol.ts";

/** Seq of the newest entry, or 0 for an empty log. */
export const lastSeq = (log: readonly LogEntry[]): number => log.at(-1)?.seq ?? 0;

/** Entries newer than `seq`. Works however many old entries the host has trimmed. */
export const entriesAfter = (log: readonly LogEntry[], seq: number): LogEntry[] => log.filter((e) => e.seq > seq);
