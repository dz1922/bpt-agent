#!/usr/bin/env node
/**
 * Operator CLI. Manual entrypoints for everything the daemon does
 * autonomously, plus operations the daemon shouldn't do without explicit
 * intent (reverse, validate-now, drain).
 */
import { Command } from "commander";

import { config } from "../config.js";
import { distillApiSurface } from "../indexer/views/api-surface.js";
import { distillProjectOverview } from "../indexer/views/project-overview.js";
import { githubClient } from "../github/client.js";
import { logger } from "../logger.js";
import { store } from "../state/store.js";

const program = new Command();

program
  .name("bpt")
  .description("Blueprint product agent — operator CLI")
  .version("0.0.1");

program
  .command("whoami")
  .description("show GitHub identity + token scopes")
  .action(async () => {
    const id = await githubClient.whoami();
    logger.info(id, "whoami");
  });

program
  .command("status")
  .description("show daemon state (queue, cursors, last poll)")
  .action(() => {
    const cursors = store.cursors();
    const size = store.size();
    logger.info({ cursors, size }, "status");
  });

const index = program
  .command("index")
  .description("rebuild a knowledge view");
index
  .command("project-overview")
  .description("distil _core/project-overview.md")
  .action(async () => {
    await distillProjectOverview();
  });
index
  .command("api-surface")
  .description("distil api/surface.md")
  .action(async () => {
    await distillApiSurface();
  });
index
  .command("all")
  .description("distil every implemented view")
  .action(async () => {
    await distillProjectOverview();
    await distillApiSurface();
  });

program
  .command("drain")
  .description("clear the event queue (testing)")
  .action(() => {
    const n = store.drainQueue();
    logger.info({ drained: n }, "queue drained");
  });

program
  .command("analyze")
  .argument("<issue-url>", "GitHub issue URL")
  .description("force the analyze stage on a single issue")
  .action(async (url: string) => {
    const ref = githubClient.parseIssueUrl(url);
    logger.info({ ref }, "analyze (stub) — stage impl pending");
  });

program
  .command("daemon")
  .description("run the long-running daemon (poller + dispatcher + scheduler)")
  .option("--foreground", "log to stdout, ignore systemd", false)
  .action(async () => {
    // Delegate to daemon entrypoint to keep this file pure routing.
    const { startDaemon } = await import("./daemon.js");
    await startDaemon();
  });

void program.parseAsync(process.argv).then(() => {
  // ensure config is touched (validates env eagerly)
  void config.github.org;
});
