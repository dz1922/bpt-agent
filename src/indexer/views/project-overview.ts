/**
 * View: _core/project-overview.md
 *
 * Single 3-5 paragraph overview of the whole Blueprint system, distilled by
 * scanning the three source repos (backend, mono, infra). Every downstream
 * stage loads this as core context.
 */
import { config } from "../../config.js";
import { distill } from "../distill.js";
import { knowledgePaths } from "../../knowledge/paths.js";

const PROMPT = `\
You are the indexer for a Blueprint product agent. Your only job here is to
produce \`_core/project-overview.md\` — the single piece of context that every
other agent stage will load on every invocation.

Read enough of these three source repos to understand what Blueprint is, who
it serves, and how the major pieces fit together:

- Backend:  ${config.sources.backend}
- Frontend (yarn monorepo: web, excel-add-in, docs, types): ${config.sources.mono}
- Infra (terraform + helm, per-customer envs):  ${config.sources.infra}

Each repo's own \`CLAUDE.md\` and \`README.md\` are authoritative. Use them
heavily. The dev environment is at https://dev.theblueprint.xyz and the dev API
at https://api-dev.theblueprint.xyz/blueprint-backend.

Produce a tight 5–7 paragraph overview covering:

1. What Blueprint is (the product, one paragraph). Domain it serves.
2. The three (or more) deployable pieces and how they relate (data flow / call
   direction). Mention concretely: the backend's Java/Spring layering, the
   monorepo's web + Excel add-in + docs, and infra's per-customer EKS+Aurora
   topology.
3. The core domain concepts the agent will see repeatedly (workspace, entity,
   portfolio, position, transaction, metric, risk-limit, audit). One line each.
4. Environments and how to reach them (dev / staging / customer envs;
   per-customer Auth0 tenant pattern).
5. Where extension happens: provider integrations (40+ providers), skills,
   design-docs.
6. What this agent treats as **golden source today**: the code. Briefly say
   why PRDs are not authoritative yet.
7. Anything else that materially affects how a product agent should reason
   about this system.

OUTPUT CONTRACT — strict. You are read-only; do not write any file.
Emit your overview between a line containing only \`<VIEW>\` and a line
containing only \`</VIEW>\`. Do not include anything inside the markers
except the final markdown overview body. Outside the markers, you may add a
3-line summary of what you looked at.
`;

export async function distillProjectOverview(): Promise<string> {
  return distill({
    name: "project-overview",
    cwd: config.sources.backend, // start in backend; Claude can navigate as needed
    outputPath: knowledgePaths.projectOverview(),
    prompt: PROMPT,
    options: {
      additionalDirectories: [config.sources.mono, config.sources.infra],
      maxTurns: 40,
    },
  });
}
