import { resolve } from "node:path";
import { mkdirSync } from "node:fs";

import { config } from "../config.js";

export const knowledgePaths = {
  coreDir: () => ensure(resolve(config.knowledgeDir, "_core")),
  apiDir: () => ensure(resolve(config.knowledgeDir, "api")),
  dataDir: () => ensure(resolve(config.knowledgeDir, "data")),
  businessDir: () => ensure(resolve(config.knowledgeDir, "business")),
  frontendDir: () => ensure(resolve(config.knowledgeDir, "frontend")),
  infraDir: () => ensure(resolve(config.knowledgeDir, "infra")),
  driftDir: () => ensure(resolve(config.knowledgeDir, "drift")),

  projectOverview: () => resolve(knowledgePaths.coreDir(), "project-overview.md"),
  glossary: () => resolve(knowledgePaths.coreDir(), "glossary.md"),
  envMap: () => resolve(knowledgePaths.coreDir(), "env-map.md"),

  apiSurface: () => resolve(knowledgePaths.apiDir(), "surface.md"),
  awsResources: () => resolve(knowledgePaths.infraDir(), "aws-resources.md"),
} as const;

function ensure(dir: string): string {
  mkdirSync(dir, { recursive: true });
  return dir;
}
