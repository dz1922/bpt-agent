/**
 * Long-running daemon. Single Node process, three concerns:
 *
 *   1. Scheduler   — periodic tasks (poll, dispatch, indexer cron)
 *   2. Poller      — pulls GitHub events into the queue
 *   3. Dispatcher  — drains the queue into stage workers
 *
 * No `src/upgrade/` — deployment is push-driven by a self-hosted GitHub
 * Actions runner. This process is restarted by systemd after deploy.
 */
import http from "node:http";

import { dispatcher } from "../workflow/dispatcher.js";
import { githubClient } from "../github/client.js";
import { logger } from "../logger.js";
import { poller } from "../github/poller.js";
import { store } from "../state/store.js";

const POLL_INTERVAL_MS = Number(process.env.BPT_POLL_INTERVAL_MS ?? 30_000);
const DISPATCH_INTERVAL_MS = Number(process.env.BPT_DISPATCH_INTERVAL_MS ?? 5_000);
const HEALTH_PORT = Number(process.env.BPT_HEALTH_PORT ?? 7777);

interface DaemonStatus {
  startedAt: string;
  lastPollAt?: string;
  lastDispatchAt?: string;
  pollErrors: number;
  dispatchErrors: number;
}

const status: DaemonStatus = {
  startedAt: new Date().toISOString(),
  pollErrors: 0,
  dispatchErrors: 0,
};

export async function startDaemon(): Promise<void> {
  const me = await githubClient.whoami();
  logger.info({ identity: me, port: HEALTH_PORT }, "daemon starting");

  const healthServer = startHealthServer();

  // Poller loop
  const pollTimer = setInterval(() => {
    void runPoll();
  }, POLL_INTERVAL_MS);
  // Dispatcher loop
  const dispatchTimer = setInterval(() => {
    void runDispatch();
  }, DISPATCH_INTERVAL_MS);

  // Run once immediately so /health turns green fast.
  await runPoll();
  await runDispatch();

  // Graceful shutdown — gives systemd a clean stop.
  const shutdown = (sig: NodeJS.Signals): void => {
    logger.info({ sig }, "shutting down");
    clearInterval(pollTimer);
    clearInterval(dispatchTimer);
    healthServer.close(() => process.exit(0));
    // Hard exit if close hangs
    setTimeout(() => process.exit(1), 5_000).unref();
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);

  // Hold process alive (timers do, but make intent explicit)
  await new Promise<void>(() => {});
}

async function runPoll(): Promise<void> {
  try {
    const r = await poller.tick();
    status.lastPollAt = new Date().toISOString();
    logger.debug({ ...r }, "poll done");
  } catch (err) {
    status.pollErrors += 1;
    logger.error({ err }, "poll failed");
  }
}

async function runDispatch(): Promise<void> {
  try {
    const n = await dispatcher.drain();
    status.lastDispatchAt = new Date().toISOString();
    if (n > 0) logger.info({ handled: n }, "dispatch done");
  } catch (err) {
    status.dispatchErrors += 1;
    logger.error({ err }, "dispatch failed");
  }
}

function startHealthServer(): http.Server {
  const server = http.createServer((req, res) => {
    if (req.url === "/health") {
      const queue = store.size();
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, ...status, queue }));
      return;
    }
    res.writeHead(404).end();
  });
  server.listen(HEALTH_PORT);
  return server;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  // Allow `node dist/bin/daemon.js` to invoke directly without CLI wrapper.
  void startDaemon();
}
