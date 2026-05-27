/**
 * Shared distillation primitive. A "view" asks Claude to read N source repos
 * (read-only sandbox) and emit a single markdown artifact between <VIEW>
 * markers. The orchestrator extracts and persists; Claude never writes files.
 */
import { writeFileSync } from "node:fs";

import { run, type RunOptions } from "../claude/run.js";
import { logger } from "../logger.js";

const VIEW_RE = /<VIEW>\s*\n([\s\S]*?)\n\s*<\/VIEW>/;

export interface DistillSpec {
  /** Friendly name for logs */
  name: string;
  /** Absolute path to the source repo Claude will read from. */
  cwd: string;
  /** Output file path the orchestrator writes after extracting the <VIEW> block. */
  outputPath: string;
  /** Prompt body. Must instruct Claude to emit content between <VIEW> markers. */
  prompt: string;
  /** Extra options for the underlying Agent SDK run. */
  options?: RunOptions;
}

export async function distill(spec: DistillSpec): Promise<string> {
  logger.info({ view: spec.name, cwd: spec.cwd }, "distill start");
  const res = await run(spec.prompt, {
    ...spec.options,
    cwd: spec.cwd,
    permissionMode: "plan", // strictly read-only on the source repo
  });

  const m = VIEW_RE.exec(res.text);
  if (!m || !m[1]) {
    throw new Error(
      `View "${spec.name}" did not emit <VIEW>...</VIEW>. ` +
        `First 800 chars of output:\n${res.text.slice(0, 800)}`,
    );
  }
  const body = `${m[1].trim()}\n`;
  writeFileSync(spec.outputPath, body, "utf-8");
  logger.info(
    { view: spec.name, bytes: body.length, turns: res.turns, out: spec.outputPath },
    "distill done",
  );
  return body;
}
