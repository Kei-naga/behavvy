import { execFileSync } from "node:child_process";
import { Octokit } from "@octokit/rest";
import {
  type PullRequestRef,
  parseRepoSlug,
  type ScmClient,
  type WorkflowRun,
  type WorkflowRunRef,
} from "../ports/index.js";
import {
  PrDataSchema,
  type PullRequestData,
  type PullRequestMeta,
  SCHEMA_VERSION,
} from "../schemas/index.js";
import { readGitChange } from "./git-change.js";

export interface ResolveGitHubTokenOptions {
  token?: string;
  env?: Readonly<Record<string, string | undefined>>;
  execGhAuthToken?: () => string;
}

export interface GitHubScmClientOptions extends ResolveGitHubTokenOptions {
  baseUrl?: string;
  fetch?: typeof globalThis.fetch;
  /** A directory in a clone of the repository of the pull requests to read. */
  repoDir: string;
}

function defaultExecGhAuthToken(): string {
  return execFileSync("gh", ["auth", "token"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 5_000,
  });
}

function nonEmpty(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed !== undefined && trimmed.length > 0 ? trimmed : undefined;
}

export function resolveGitHubToken(options: ResolveGitHubTokenOptions = {}): string {
  const env = options.env ?? process.env;
  const fromDirectOrEnv =
    nonEmpty(options.token) ?? nonEmpty(env.GITHUB_TOKEN) ?? nonEmpty(env.GH_TOKEN);
  if (fromDirectOrEnv !== undefined) {
    return fromDirectOrEnv;
  }

  const runGh = options.execGhAuthToken ?? defaultExecGhAuthToken;
  try {
    const fromGh = nonEmpty(runGh());
    if (fromGh !== undefined) {
      return fromGh;
    }
  } catch {
    // Fall through to unified actionable error message below.
  }

  throw new Error(
    "GitHub authentication token not found. Pass options.token, set GITHUB_TOKEN or GH_TOKEN, or authenticate with `gh auth login`.",
  );
}

const silent = () => undefined;

export function createOctokit(options: Omit<GitHubScmClientOptions, "repoDir">): Octokit {
  return new Octokit({
    auth: resolveGitHubToken(options),
    ...(options.baseUrl !== undefined ? { baseUrl: options.baseUrl } : {}),
    ...(options.fetch !== undefined ? { request: { fetch: options.fetch } } : {}),
    // Octokit logs every failed request, even one that is an answer to us. The others are thrown.
    log: { debug: silent, info: silent, warn: console.warn, error: silent },
  });
}

export class GitHubScmClient implements ScmClient {
  private readonly octokit: Octokit;
  private readonly repoDir: string;

  constructor(options: GitHubScmClientOptions) {
    this.octokit = createOctokit(options);
    this.repoDir = options.repoDir;
  }

  async getPullRequest(ref: PullRequestRef): Promise<PullRequestData> {
    const { owner, name } = parseRepoSlug(ref.repo);

    const pr = await this.fetchPullRequest(ref);
    const gitChange = await readGitChange(this.repoDir, {
      baseSha: pr.base.sha,
      headSha: pr.head.sha,
    });
    const pullRequest: PullRequestMeta = {
      number: pr.number,
      title: pr.title,
      body: pr.body ?? "",
      ...(pr.html_url !== undefined ? { url: pr.html_url } : {}),
      ...(pr.user?.login !== undefined ? { author: pr.user.login } : {}),
    };
    const change = PrDataSchema.parse({
      schemaVersion: SCHEMA_VERSION,
      repo: `${owner}/${name}`,
      pullRequest,
      ...gitChange,
    });
    return { ...change, pullRequest };
  }

  async getHeadSha(ref: PullRequestRef): Promise<string> {
    return (await this.fetchPullRequest(ref)).head.sha;
  }

  async isPublicRepository(repo: string): Promise<boolean> {
    const { owner, name } = parseRepoSlug(repo);
    const { data } = await this.octokit.rest.repos.get({ owner, repo: name });
    // Older GitHub Enterprise servers report no visibility.
    return data.private === false && (data.visibility ?? "public") === "public";
  }

  async getDefaultBranchFile(repo: string, path: string): Promise<string | undefined> {
    const { owner, name } = parseRepoSlug(repo);
    try {
      const { data } = await this.octokit.rest.repos.getContent({
        owner,
        repo: name,
        path,
        mediaType: { format: "raw" },
      });
      // Octokit types only the JSON answer; a raw file is its text.
      const content: unknown = data;
      if (typeof content !== "string") throw new Error(`${path} of ${repo} is not a file.`);
      return content;
    } catch (error) {
      if (!(error instanceof Error && "status" in error && error.status === 404)) throw error;
      // GitHub also answers 404 for a repository the token cannot read; this throws for that one.
      await this.octokit.rest.repos.get({ owner, repo: name });
      return undefined;
    }
  }

  async getWorkflowRun({
    repo,
    workflow,
    commit,
  }: WorkflowRunRef): Promise<WorkflowRun | undefined> {
    const target = parseRepoSlug(repo);
    const at = { owner: target.owner, repo: target.name };
    const { data } = await this.octokit.rest.actions.listWorkflowRunsForRepo({
      ...at,
      head_sha: commit,
    });
    // Not the runs of one workflow: GitHub answers 404 for a workflow that never ran.
    const run = data.workflow_runs.find((candidate) => candidate.path === workflow);
    if (run === undefined) return undefined;
    if (run.status !== "completed") {
      return { url: run.html_url, state: run.status === "in_progress" ? "running" : "queued" };
    }
    const { artifacts } = (
      await this.octokit.rest.actions.listWorkflowRunArtifacts({ ...at, run_id: run.id })
    ).data;
    const artifact = artifacts.find(({ expired }) => !expired);
    return {
      url: run.html_url,
      state: "finished",
      ...(artifact !== undefined
        ? { artifactUrl: `${run.html_url}/artifacts/${artifact.id}` }
        : {}),
    };
  }

  private async fetchPullRequest(ref: PullRequestRef) {
    if (!Number.isInteger(ref.prNumber) || ref.prNumber < 1) {
      throw new RangeError(`Invalid pull request number: ${String(ref.prNumber)}`);
    }
    const { owner, name } = parseRepoSlug(ref.repo);
    const { data } = await this.octokit.rest.pulls.get({
      owner,
      repo: name,
      pull_number: ref.prNumber,
    });
    return data;
  }
}
