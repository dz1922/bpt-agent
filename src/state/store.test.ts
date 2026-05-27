import { existsSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";

import { config } from "../config.js";
import { store } from "./store.js";

const STATE_DIR = resolve(config.root, "state");

beforeEach(() => {
  if (existsSync(STATE_DIR)) rmSync(STATE_DIR, { recursive: true, force: true });
});
afterEach(() => {
  if (existsSync(STATE_DIR)) rmSync(STATE_DIR, { recursive: true, force: true });
});

it("round-trips a cursor", () => {
  store.setCursor("issues:foo", "2026-05-27T00:00:00Z");
  expect(store.cursors()["issues:foo"]).toBe("2026-05-27T00:00:00Z");
});

it("enqueues + drains an event", () => {
  store.enqueue({ kind: "issue.opened", payload: { number: 1 } });
  expect(store.pendingEvents()).toHaveLength(1);
  const drained = store.drainQueue();
  expect(drained).toBe(1);
  expect(store.pendingEvents()).toHaveLength(0);
});

it("persists per-issue state", () => {
  store.writeIssueState(42, { foo: "bar" });
  expect(store.readIssueState<{ foo: string }>(42, { foo: "" }).foo).toBe("bar");
});
