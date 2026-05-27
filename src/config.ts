/**
 * Central configuration. All paths + env in one place.
 * Source repos default to ~/agentme/<repo> since that's where they currently live;
 * override via env vars when running on a different machine or in CI.
 */
import { config as loadDotenv } from "dotenv";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";

const ENV_FILE = resolve(homedir(), "agentme/.bpt-agent.env");
if (existsSync(ENV_FILE)) {
  loadDotenv({ path: ENV_FILE });
}
loadDotenv();

const env = (key: string, fallback?: string): string => {
  const v = process.env[key] ?? fallback;
  if (v === undefined) {
    throw new Error(`Missing env var ${key}`);
  }
  return v;
};

const fromHome = (rel: string): string => resolve(homedir(), rel);

export const config = {
  /** repo root for bpt-agent itself (auto-detected at runtime) */
  root: resolve(import.meta.dirname, ".."),

  /** Where distilled knowledge views land on disk. Indexer writes, workflow reads. */
  knowledgeDir: process.env.BPT_KNOWLEDGE_DIR ?? resolve(import.meta.dirname, "..", "knowledge"),

  /** Per-issue working artifacts (per-run logs, generated specs in flight, etc.) */
  runsDir: process.env.BPT_RUNS_DIR ?? resolve(import.meta.dirname, "..", "runs"),

  /** Source repos to read from. All read-only. */
  sources: {
    backend: process.env.BPT_REPO_BACKEND ?? fromHome("agentme/blueprint"),
    mono: process.env.BPT_REPO_MONO ?? fromHome("agentme/blueprint-mono"),
    infra: process.env.BPT_REPO_INFRA ?? fromHome("agentme/pms-infra"),
    /** Read-only reference, vendored from for e2e fixtures/selectors */
    watcher: process.env.BPT_REPO_WATCHER ?? fromHome("agentme/blueprint-watcher"),
  },

  /** dev environment endpoints (per Q3 confirmation) */
  dev: {
    web: process.env.BPT_DEV_WEB ?? "https://dev.theblueprint.xyz",
    api: process.env.BPT_DEV_API ?? "https://api-dev.theblueprint.xyz/blueprint-backend",
  },

  /** GitHub coordinates */
  github: {
    org: process.env.BPT_GH_ORG ?? "blueprint-infrastructure",
    productRepo: process.env.BPT_GH_PRODUCT_REPO ?? "product-management",
    token: () => env("GITHUB_TOKEN"),
  },

  /** Claude model + Agent SDK knobs */
  claude: {
    model: process.env.BPT_CLAUDE_MODEL ?? "claude-opus-4-7",
    maxTurns: Number(process.env.BPT_CLAUDE_MAX_TURNS ?? "30"),
  },

  /** AWS read-only identity comes from ~/.aws/credentials default profile */
  aws: {
    region: process.env.AWS_DEFAULT_REGION ?? "us-east-1",
  },
} as const;

export type Config = typeof config;
