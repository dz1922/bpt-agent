/**
 * Cursor-based event poller. Reads recently-updated issues + comments in
 * product-management and PRs in source repos, diffs against state, and
 * enqueues new events for the dispatcher.
 *
 * Polling is the only ingestion path in v0 (no webhooks, no GH Actions
 * trampoline). Cadence is set in src/bin/daemon.ts.
 */
import { config } from "../config.js";
import { githubClient } from "./client.js";
import { logger } from "../logger.js";
import { store } from "../state/store.js";

const PRODUCT_REPO = { owner: config.github.org, repo: config.github.productRepo };

const epoch0 = "1970-01-01T00:00:00Z";

export const poller = {
  /** One poll iteration. Safe to call repeatedly. */
  async tick(): Promise<{ scanned: number; enqueued: number }> {
    let scanned = 0;
    let enqueued = 0;

    const cursorKey = `issues:${PRODUCT_REPO.owner}/${PRODUCT_REPO.repo}`;
    const since = store.cursors()[cursorKey] ?? epoch0;

    const issues = await githubClient.listUpdatedIssues(PRODUCT_REPO, since);
    scanned = issues.length;

    for (const issue of issues) {
      const prevState = store.readIssueState<{ updated_at?: string; comments?: number }>(
        issue.number,
        {},
      );
      const prevUpdated = prevState.updated_at;
      const prevComments = prevState.comments ?? 0;

      // First time seen → opened
      if (prevUpdated === undefined) {
        store.enqueue({
          kind: "issue.opened",
          payload: { number: issue.number, title: issue.title },
        });
        enqueued += 1;
      } else if (issue.updated_at !== prevUpdated) {
        // updated_at changed → could be edit, label change, or new comment.
        // Distinguish by comments count delta; otherwise treat as "edited".
        if ((issue.comments ?? 0) > prevComments) {
          store.enqueue({
            kind: "issue.comment",
            payload: { number: issue.number, comments: issue.comments },
          });
          enqueued += 1;
        } else {
          store.enqueue({
            kind: "issue.edited",
            payload: { number: issue.number },
          });
          enqueued += 1;
        }
      }

      store.writeIssueState(issue.number, {
        updated_at: issue.updated_at,
        comments: issue.comments,
        labels: issue.labels.map((l) => (typeof l === "string" ? l : l.name)),
      });
    }

    if (issues.length > 0) {
      const lastSeenIssue = issues[issues.length - 1];
      if (lastSeenIssue?.updated_at) {
        store.setCursor(cursorKey, lastSeenIssue.updated_at);
      }
    }

    logger.debug({ scanned, enqueued }, "poller tick");
    return { scanned, enqueued };
  },
};
