/**
 * Drains the event queue. For each event, decides which stage to invoke based
 * on the event kind + current issue labels (the state machine).
 *
 * Stages themselves are stubs in v0 — this scaffolding lets the daemon run
 * end-to-end (poll → enqueue → dispatch → log) before stages are real.
 */
import { config } from "../config.js";
import { githubClient } from "../github/client.js";
import { logger } from "../logger.js";
import { store, type QueuedEvent } from "../state/store.js";

export const dispatcher = {
  /** Process every pending event. Returns count handled. */
  async drain(): Promise<number> {
    const events = store.pendingEvents();
    for (const ev of events) {
      try {
        await handle(ev);
        store.ackEvent(ev.id);
      } catch (err) {
        logger.error({ err, ev }, "dispatch failed; leaving on queue");
      }
    }
    return events.length;
  },
};

async function handle(ev: QueuedEvent): Promise<void> {
  const number = ev.payload["number"] as number | undefined;
  if (number === undefined) {
    logger.warn({ ev }, "event missing issue number; skipping");
    return;
  }
  const ref = { owner: config.github.org, repo: config.github.productRepo, number };
  const issue = await githubClient.getIssue(ref);
  const labelNames = issue.labels.map((l) => (typeof l === "string" ? l : l.name ?? ""));
  const status = pickStatus(labelNames);

  logger.info({ kind: ev.kind, number, status }, "dispatch");

  // v0: stages are wired later. This switch establishes routing only.
  switch (ev.kind) {
    case "issue.opened":
      // analyze stage will go here
      break;
    case "issue.edited":
    case "issue.comment":
      // refine stage (when status is in-review)
      break;
    case "issue.labeled":
      // status transition triggers — re-eval current stage
      break;
    case "pr.merged":
      // plan + validate stage
      break;
  }
  void status;
}

function pickStatus(labels: string[]): string | undefined {
  const status = labels.find((l) => l.startsWith("status:"));
  return status?.slice("status:".length);
}
