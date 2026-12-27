import type { PullRequestData } from "../schemas/index.js";

export interface RepoRef {
  owner: string;
  name: string;
}

export interface PullRequestRef {
  repo: string;
  prNumber: number;
}

export interface WorkflowRunRef {
  repo: string;
  /** The path of the workflow file in the repository. */
  workflow: string;
  commit: string;
}

export interface WorkflowRun {
  url: string;
  state: "queued" | "running" | "finished";
  /** Where to open the Artifact the run made; absent before it exists and after it expired. */
  artifactUrl?: string;
}

export interface ScmClient {
  getPullRequest(ref: PullRequestRef): Promise<PullRequestData>;
  /** The commit the pull request's head is at now. */
  getHeadSha(ref: PullRequestRef): Promise<string>;
  /** Whether anyone can read the repository; rejects when that cannot be told. */
  isPublicRepository(repo: string): Promise<boolean>;
  /** The text of a file on the default branch, or undefined when that branch has no such file. */
  getDefaultBranchFile(repo: string, path: string): Promise<string | undefined>;
  /** The newest run that the push of `commit` started of a workflow, or undefined before any. */
  getWorkflowRun(ref: WorkflowRunRef): Promise<WorkflowRun | undefined>;
}

const VALID_REPO_SEGMENT = /^[A-Za-z0-9._-]+$/;

export function parseRepoSlug(repo: string): RepoRef {
  const parts = repo.split("/");
  if (parts.length !== 2) {
    throw new RangeError(`Invalid repository slug "${repo}": expected "owner/name".`);
  }
  const [owner, name] = parts;
  if (
    owner === undefined ||
    name === undefined ||
    !VALID_REPO_SEGMENT.test(owner) ||
    !VALID_REPO_SEGMENT.test(name) ||
    owner === "." ||
    owner === ".." ||
    name === "." ||
    name === ".."
  ) {
    throw new RangeError(`Invalid repository slug "${repo}": expected "owner/name".`);
  }
  return { owner, name };
}
