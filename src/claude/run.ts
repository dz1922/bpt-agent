/**
 * Thin wrapper around Claude Agent SDK's query(). Single seam for every stage.
 *
 * Each invocation is a *fresh session* with no cross-stage memory — that is
 * deliberate per the architecture (independent reviewer-style stages).
 */
import { query, type Options, type SDKMessage } from "@anthropic-ai/claude-agent-sdk";

import { config } from "../config.js";
import { logger } from "../logger.js";

export type RunOptions = Omit<Options, "model" | "maxTurns"> & {
  /** Override default model alias / id for this run */
  model?: string;
  /** Cap on agentic turns for this run */
  maxTurns?: number;
};

export interface RunResult {
  /** Concatenated text of all assistant `text` blocks across the session. */
  text: string;
  /** Number of agent turns the SDK actually used. */
  turns: number;
  /** Raw message stream, in case callers want to do their own post-processing. */
  messages: SDKMessage[];
}

/**
 * Run a Claude Agent SDK session and return aggregated assistant text.
 *
 * Designed for stages whose output is "produce a final text artifact" — the
 * `text` field is the union of every assistant text emitted, so multi-message
 * structured outputs (e.g. spec inside <SPEC>...</SPEC> markers) survive.
 */
export async function run(
  prompt: string,
  options: RunOptions = {},
): Promise<RunResult> {
  const model = options.model ?? config.claude.model;
  const maxTurns = options.maxTurns ?? config.claude.maxTurns;

  const opts: Options = {
    ...options,
    model,
    maxTurns,
  };

  logger.debug({ model, maxTurns }, "claude.run starting");

  const messages: SDKMessage[] = [];
  const texts: string[] = [];
  let turns = 0;

  for await (const msg of query({ prompt, options: opts })) {
    messages.push(msg);
    if (msg.type === "assistant") {
      turns += 1;
      for (const block of msg.message.content) {
        if (block.type === "text") {
          texts.push(block.text);
        }
      }
    }
  }

  const text = texts.join("\n");
  logger.debug({ turns, length: text.length }, "claude.run done");
  return { text, turns, messages };
}
