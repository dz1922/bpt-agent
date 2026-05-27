/**
 * View: api/surface.md
 *
 * Enumeration of every REST endpoint exposed by blueprint-backend, with
 * method, path, controller class, auth/audit/FGA decorators, request/response
 * shape pointers, and a one-line purpose. This is the "API map" downstream
 * stages grep before suggesting any change to the surface.
 */
import { config } from "../../config.js";
import { distill } from "../distill.js";
import { knowledgePaths } from "../../knowledge/paths.js";

const PROMPT = `\
You are the indexer building \`api/surface.md\`. List every REST endpoint
exposed by the Blueprint backend at \`${config.sources.backend}\`.

Method:
- Find every controller class under
  \`src/main/java/xyz/theblueprint/**/controller/**/*Controller.java\` and the
  public-api package.
- For each class, list every \`@*Mapping\`-annotated method.
- Read the class's CLAUDE.md / developing-features skill once for context on
  layering, audit, and FGA rules — these affect what to record per row.

For each endpoint, record one row:

| Method | Path | Controller#method | Auth | Audit | FGA | Request | Response | Purpose |

- **Path** is the full effective path (class \`@RequestMapping\` prefix +
  method mapping).
- **Auth** is "JWT" if the controller uses \`@AuthenticationPrincipal Jwt\` or
  the project's JWT pattern, "public" otherwise, "apikey" for public-api
  endpoints that use API key.
- **Audit** is the \`@Auditable(item=..., op=...)\` value, or "—".
- **FGA** is the FGA resource type checked, or "—". Note "inherited via X" if
  inheritance is used.
- **Request / Response** are the DTO class names (or "void", "multipart",
  "presigned-url", etc.).
- **Purpose** is one short sentence.

Group the table by controller class. Inside each group, sort by HTTP method
(GET, POST, PUT, DELETE).

You are read-only — do not write any file. Emit the full markdown table
between a line containing only \`<VIEW>\` and a line containing only
\`</VIEW>\`. Outside the markers, add a 3-line summary: total endpoints,
controllers covered, anything you skipped and why.
`;

export async function distillApiSurface(): Promise<string> {
  return distill({
    name: "api-surface",
    cwd: config.sources.backend,
    outputPath: knowledgePaths.apiSurface(),
    prompt: PROMPT,
    options: { maxTurns: 80 },
  });
}
