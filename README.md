# bpt-agent

Blueprint product agent. Lives between PMs and the dev environment. Two core
capabilities:

1. **PRD refinement with PM** — react to GitHub issues in
   `blueprint-infrastructure/product-management`, ground every analysis in the
   actual code, push fuzzy PRDs toward the "excellent PRD" quality bar.
2. **Live dev verification** — after a feature ships, construct Playwright
   acceptance tests from the PRD's acceptance criteria, run them against the
   real dev environment, report PASS / FAIL back on the issue.

Code is the golden source today. As PRDs reach "excellent", they become the
source for future verification.

## How it runs

- **Local long-running daemon** on this machine (`systemd --user`). Polls
  GitHub, drains an internal queue, runs Claude Agent SDK stages.
- **CI** on github-hosted runners (typecheck + test + build on every PR).
- **CD** via a self-hosted GitHub Actions runner on the same host. Push to
  `main` → workflow re-verifies → rsyncs into the deploy dir → restarts the
  systemd unit → curls `/health`.
- No self-poll, no self-update inside the daemon. Branch protection + the
  deploy workflow do that job.

## Repo layout

```
src/
  config.ts             central config + env loading
  logger.ts             pino
  claude/run.ts         Agent SDK wrapper
  github/
    client.ts           Octokit + GraphQL helpers
    poller.ts           cursor-based event poller
  state/store.ts        file-backed queue + per-issue state + cursors
  workflow/
    dispatcher.ts       routes events to stages (state machine)
    stages/             individual stage implementations (analyze/refine/...)
  indexer/
    distill.ts          shared "Claude reads source repo -> writes view" primitive
    views/              one file per knowledge view
  knowledge/paths.ts    paths to knowledge/_core, knowledge/api, etc.
  bin/
    cli.ts              `bpt` operator command
    daemon.ts           long-running daemon entrypoint

knowledge/              committed to git; indexer writes, workflow reads
e2e/                    Playwright project (will be vendored from blueprint-watcher)
deploy/
  bpt-agent.service     systemd --user unit
  install.sh            installer
.github/workflows/
  ci.yml                PR + push (github-hosted)
  deploy.yml            push to main (self-hosted runner)
```

## Operator commands

```
yarn cli whoami                              # GitHub identity + scopes
yarn cli status                              # daemon queue + cursors
yarn cli index project-overview              # distil one knowledge view
yarn cli index all                           # distil every implemented view
yarn cli analyze <issue-url>                 # force analyze a single issue
yarn cli drain                               # clear the event queue (testing)
yarn cli daemon                              # run the daemon in the foreground
```

## Install on this host

```
yarn install
yarn build
bash deploy/install.sh
sudo loginctl enable-linger $USER            # keep daemon alive across logout
curl -s http://127.0.0.1:7777/health
```

GitHub token, source repo paths, and dev URLs come from
`~/agentme/.bpt-agent.env` (see `.env.sample`).

## Why the daemon polls instead of webhooks

Polling avoids exposing a public ingress on the developer's host. The blast
radius of a dropped poll is one cycle (≤ 30 s). Webhooks can be added later
behind a Cloudflare tunnel without changing the dispatcher.

## What it intentionally does not do

- Does **not** merge PRs (always a human gate).
- Does **not** auto-deploy itself by polling git — the self-hosted runner does.
- Does **not** carry context between stages — each Claude session is fresh, so
  the reviewer never sees the implementer's reasoning.
