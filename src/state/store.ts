/**
 * File-backed state store. No DB. Everything the daemon needs to survive a
 * crash lives in `state/` next to the repo. Grep-able, hand-editable in a
 * pinch, recoverable.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { config } from "../config.js";

const STATE_DIR = resolve(config.root, "state");
const QUEUE_DIR = resolve(STATE_DIR, "queue");
const ISSUES_DIR = resolve(STATE_DIR, "issues");
const CURSOR_PATH = resolve(STATE_DIR, "cursor.json");

function ensure(d: string): string {
  mkdirSync(d, { recursive: true });
  return d;
}

function readJson<T>(path: string, fallback: T): T {
  if (!existsSync(path)) return fallback;
  return JSON.parse(readFileSync(path, "utf-8")) as T;
}

function writeJson(path: string, value: unknown): void {
  mkdirSync(resolve(path, ".."), { recursive: true });
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 2));
  renameSync(tmp, path);
}

export type PollCursors = {
  /** ISO timestamp of last seen `updated_at` per polled resource. */
  [resourceKey: string]: string;
};

export interface QueuedEvent {
  id: string;
  ts: string;
  kind: "issue.opened" | "issue.edited" | "issue.labeled" | "issue.comment" | "pr.merged";
  payload: Record<string, unknown>;
}

export const store = {
  cursors(): PollCursors {
    ensure(STATE_DIR);
    return readJson<PollCursors>(CURSOR_PATH, {});
  },

  setCursor(key: string, isoTs: string): void {
    const cur = store.cursors();
    cur[key] = isoTs;
    writeJson(CURSOR_PATH, cur);
  },

  enqueue(event: Omit<QueuedEvent, "id" | "ts"> & Partial<Pick<QueuedEvent, "id" | "ts">>): QueuedEvent {
    ensure(QUEUE_DIR);
    const ts = event.ts ?? new Date().toISOString();
    const id = event.id ?? `${ts}-${Math.random().toString(36).slice(2, 8)}`;
    const full: QueuedEvent = { id, ts, kind: event.kind, payload: event.payload };
    writeJson(resolve(QUEUE_DIR, `${id}.json`), full);
    return full;
  },

  pendingEvents(): QueuedEvent[] {
    ensure(QUEUE_DIR);
    return readdirSync(QUEUE_DIR)
      .filter((f) => f.endsWith(".json"))
      .sort()
      .map((f) => readJson<QueuedEvent>(resolve(QUEUE_DIR, f), { id: "", ts: "", kind: "issue.edited", payload: {} }))
      .filter((e) => e.id !== "");
  },

  ackEvent(id: string): void {
    const p = resolve(QUEUE_DIR, `${id}.json`);
    if (existsSync(p)) rmSync(p);
  },

  drainQueue(): number {
    const events = store.pendingEvents();
    for (const e of events) store.ackEvent(e.id);
    return events.length;
  },

  issueStatePath(num: number): string {
    return resolve(ensure(ISSUES_DIR), `${num}.json`);
  },

  readIssueState<T>(num: number, fallback: T): T {
    return readJson<T>(store.issueStatePath(num), fallback);
  },

  writeIssueState(num: number, value: unknown): void {
    writeJson(store.issueStatePath(num), value);
  },

  /** Total bytes used on disk by the state dir. Cheap, for `bpt status`. */
  size(): { queued: number; issues: number } {
    ensure(QUEUE_DIR);
    ensure(ISSUES_DIR);
    return {
      queued: readdirSync(QUEUE_DIR).filter((f) => f.endsWith(".json")).length,
      issues: readdirSync(ISSUES_DIR).filter((f) => f.endsWith(".json")).length,
    };
  },
};
