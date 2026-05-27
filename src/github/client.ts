/**
 * GitHub access surface. Single Octokit instance + helpers for the operations
 * the workflow stages and poller actually use. Keep this thin — callers should
 * not reach for the full Octokit API directly elsewhere.
 */
import { Octokit } from "@octokit/rest";
import { graphql as graphqlClient } from "@octokit/graphql";

import { config } from "../config.js";

let _rest: Octokit | undefined;
let _graphql: typeof graphqlClient | undefined;

function rest(): Octokit {
  if (!_rest) {
    _rest = new Octokit({
      auth: config.github.token(),
      userAgent: "bpt-agent/0.0.1",
    });
  }
  return _rest;
}

function graphql(): typeof graphqlClient {
  if (!_graphql) {
    _graphql = graphqlClient.defaults({
      headers: { authorization: `token ${config.github.token()}` },
    });
  }
  return _graphql;
}

export interface IssueRef {
  owner: string;
  repo: string;
  /** Octokit calls this `issue_number`; we use the shorter form internally. */
  number: number;
}

function ghRef(ref: IssueRef): { owner: string; repo: string; issue_number: number } {
  return { owner: ref.owner, repo: ref.repo, issue_number: ref.number };
}

export const githubClient = {
  /** Parse an https://github.com/<owner>/<repo>/issues/<n> URL. */
  parseIssueUrl(url: string): IssueRef {
    const m = /github\.com\/([^/]+)\/([^/]+)\/issues\/(\d+)/.exec(url);
    if (!m || !m[1] || !m[2] || !m[3]) throw new Error(`not an issue url: ${url}`);
    return { owner: m[1], repo: m[2], number: Number(m[3]) };
  },

  async getIssue(ref: IssueRef) {
    const r = await rest().issues.get(ghRef(ref));
    return r.data;
  },

  async listIssueComments(ref: IssueRef) {
    const r = await rest().issues.listComments({ ...ghRef(ref), per_page: 100 });
    return r.data;
  },

  async commentIssue(ref: IssueRef, body: string) {
    const r = await rest().issues.createComment({ ...ghRef(ref), body });
    return r.data;
  },

  async setIssueLabels(ref: IssueRef, labels: string[]) {
    const r = await rest().issues.setLabels({ ...ghRef(ref), labels });
    return r.data;
  },

  async addIssueLabel(ref: IssueRef, label: string) {
    const r = await rest().issues.addLabels({ ...ghRef(ref), labels: [label] });
    return r.data;
  },

  async removeIssueLabel(ref: IssueRef, label: string) {
    await rest().issues.removeLabel({ ...ghRef(ref), name: label });
  },

  /** List issues updated since the given timestamp; used by the poller cursor. */
  async listUpdatedIssues(repo: { owner: string; repo: string }, since: string) {
    const r = await rest().issues.listForRepo({
      ...repo,
      since,
      state: "all",
      per_page: 100,
      sort: "updated",
      direction: "asc",
    });
    // listForRepo returns issues + pull requests; strip PRs
    return r.data.filter((i) => !i.pull_request);
  },

  /** Whoami — used by `bpt status` and to detect token misconfiguration early. */
  async whoami(): Promise<{ login: string; scopes: string[] }> {
    const r = await rest().request("GET /user");
    const scopes = (r.headers["x-oauth-scopes"] ?? "")
      .toString()
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    return { login: (r.data as { login: string }).login, scopes };
  },

  /** Status of latest workflow run for a SHA on the bpt-agent repo. */
  async ciStatusFor(sha: string): Promise<"success" | "failure" | "pending" | "missing"> {
    const r = await rest().checks.listForRef({
      owner: config.github.org,
      repo: "bpt-agent",
      ref: sha,
    });
    const runs = r.data.check_runs;
    if (runs.length === 0) return "missing";
    if (runs.some((c) => c.status !== "completed")) return "pending";
    return runs.every((c) => c.conclusion === "success") ? "success" : "failure";
  },

  graphql,
};

export type GithubClient = typeof githubClient;
