import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { removeWorktreeAdminDir } from "../analyze/worktree.js";

const execFileAsync = promisify(execFile);
const PUSH_ATTEMPTS = 3;
const SAFE_REMOTE = /^[A-Za-z0-9][\w.-]*$/;
const SAFE_BRANCH = /^[A-Za-z0-9][\w./-]*$/;

// The worktree holds no source, so the repository's hooks (lint-staged, pre-push) cannot run there
// and must not block the publish. A symlink on the branch becomes a plain file, so writing a board
// never follows it out of the worktree. Line endings stay as written, or a file read back on Windows
// would differ from what was pushed.
const PUBLISH_GIT_CONFIG: ReadonlyArray<string> = [
  "-c",
  "core.hooksPath=",
  "-c",
  "core.fsmonitor=false",
  "-c",
  "submodule.recurse=false",
  "-c",
  "core.autocrlf=false",
  "-c",
  "core.symlinks=false",
];

/** Runs git with `args` in `cwd` and resolves to its stdout. */
export type GitRunner = (args: ReadonlyArray<string>, cwd: string) => Promise<string>;

export const runGit: GitRunner = async (args, cwd) => {
  const { stdout } = await execFileAsync("git", [...PUBLISH_GIT_CONFIG, ...args], {
    cwd,
    encoding: "utf8",
  });
  return stdout;
};

export interface PushToBranchInput<Stop> {
  /** A clone of the repository whose remote receives the branch. */
  repoDir: string;
  remote: string;
  branch: string;
  message: string;
  git: GitRunner;
  /**
   * Edits a checkout of the remote tip, or an empty directory when the remote has no such branch.
   * It runs again on the new tip after a push that lost a race. A result other than undefined
   * stops without a push.
   */
  edit: (dir: string, tip: string | undefined) => Promise<Stop | undefined>;
}

export interface PushToBranchResult<Stop> {
  /** The pushed commit; absent when `edit` stopped or changed nothing. */
  commit?: string;
  stopped?: Stop;
}

function checkedRemoteAndBranch(remote: string, branch: string): void {
  if (!SAFE_REMOTE.test(remote)) {
    throw new RangeError(`Unsafe git remote name "${remote}".`);
  }
  if (!SAFE_BRANCH.test(branch) || branch.includes("..") || branch.endsWith("/")) {
    throw new RangeError(`Unsafe git branch name "${branch}".`);
  }
}

async function remoteBranchExists(
  git: GitRunner,
  repoDir: string,
  remote: string,
  branch: string,
): Promise<boolean> {
  const heads = await git(["ls-remote", "--heads", remote, `refs/heads/${branch}`], repoDir);
  return heads.trim().length > 0;
}

/**
 * Commits what `edit` makes of the branch from a throwaway worktree and pushes it, starting the
 * branch when it does not exist. A push that loses a race starts again from the new remote tip.
 */
export async function pushToBranch<Stop = never>(
  input: PushToBranchInput<Stop>,
): Promise<PushToBranchResult<Stop>> {
  const { repoDir, remote, branch, git } = input;
  checkedRemoteAndBranch(remote, branch);
  // Unique per call, so a retry or a concurrent publish never meets a branch it did not start.
  const orphan = `behavvy-publish-${randomUUID()}`;
  let workDir: string | undefined;
  let worktreeAdded = false;
  let orphanStarted = false;
  try {
    workDir = await mkdtemp(path.join(os.tmpdir(), "behavvy-publish-"));
    await git(["worktree", "add", "--detach", "--no-checkout", workDir], repoDir);
    worktreeAdded = true;
    for (let attempt = 1; ; attempt += 1) {
      let tip: string | undefined;
      if (await remoteBranchExists(git, repoDir, remote, branch)) {
        await git(["fetch", remote, `refs/heads/${branch}`], workDir);
        await git(["checkout", "--detach", "--force", "FETCH_HEAD"], workDir);
        tip = (await git(["rev-parse", "HEAD"], workDir)).trim();
      } else {
        if (orphanStarted) {
          // Leave the orphan of the lost attempt before starting it again from nothing.
          await git(["checkout", "--detach", "--force"], workDir);
          await git(["branch", "-D", orphan], workDir);
        }
        // The worktree starts from the current commit; an orphan keeps source out of the branch.
        await git(["checkout", "--orphan", orphan], workDir);
        orphanStarted = true;
        await git(["rm", "-r", "-f", "--quiet", "--cached", "--ignore-unmatch", "."], workDir);
      }
      await git(["clean", "-fdx"], workDir);
      const stopped = await input.edit(workDir, tip);
      if (stopped !== undefined) return { stopped };
      await git(["add", "--all"], workDir);
      if ((await git(["status", "--porcelain"], workDir)).trim().length === 0) return {};
      await git(["commit", "--quiet", "-m", input.message], workDir);
      try {
        await git(["push", "--quiet", remote, `HEAD:refs/heads/${branch}`], workDir);
      } catch (error) {
        if (attempt >= PUSH_ATTEMPTS) throw error;
        continue;
      }
      return { commit: (await git(["rev-parse", "HEAD"], workDir)).trim() };
    }
  } finally {
    if (workDir !== undefined) {
      const dir = workDir;
      if (worktreeAdded) {
        await git(["worktree", "remove", "--force", dir], repoDir).catch(() =>
          removeWorktreeAdminDir(dir, repoDir),
        );
      }
      await rm(dir, { recursive: true, force: true });
    }
    await git(["branch", "-D", orphan], repoDir).catch(() => undefined);
  }
}
