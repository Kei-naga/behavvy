import {
  type BehavvyConfig,
  CONFIG_PATH,
  type PublishTarget,
  parseBehavvyConfig,
} from "../analyze/index.js";
import type { Clock, ScmClient } from "../ports/index.js";
import type { BoardLanguage } from "../render/index.js";
import type { Board } from "../schemas/index.js";
import { BoardArtifact } from "./board-artifact.js";
import { BOARD_BRANCH, type BoardWorkflow, boardWorkflow } from "./board-workflow.js";
import { type GitRunner, pushToBranch, runGit } from "./git-branch.js";
import { pushToGitHubPages } from "./git-pages.js";
import { refuseMovedHead } from "./moved-head.js";
import {
  type PublishRefusal,
  runnerUnknown,
  targetNotArtifact,
  workflowNeeded,
  workflowNotAcknowledged,
} from "./publish-refusals.js";
import { refuseOtherRepository } from "./push-repository.js";
import { type PublishableBoard, verifyPublishableBoard } from "./targets.js";
import { refusePrivatePages } from "./visibility.js";
import {
  explainWorkflowScope,
  PLACE_MESSAGE,
  readWorkflow,
  writeWorkflow,
} from "./workflow-file.js";

interface PublishSettings {
  /** The local config; its word is what allows GitHub Pages for a repository that is not public. */
  config?: BehavvyConfig;
  /** The destination the user names now, ahead of the config's. */
  target?: PublishTarget;
  /** A clone whose remote is the repository of the board. */
  repoDir: string;
  scm: ScmClient;
  git?: GitRunner;
  remote?: string;
}

export interface PublishBoardInput extends PublishSettings {
  board: Board;
  language?: BoardLanguage;
  /** The branch GitHub Pages serves. */
  branch?: string;
  /** The GitHub Pages site root. */
  baseUrl?: string;
  clock: Clock;
  sleep?: (ms: number) => Promise<unknown>;
}

export type PublishBoardResult =
  | { ok: true; target: PublishTarget; url: string; commit?: string }
  | PublishRefusal;

export interface PlaceBoardWorkflowInput extends PublishSettings {
  repo: string;
  /** The content the user agreed to; without it the workflow is only shown. */
  acknowledged?: string;
}

export type PlaceBoardWorkflowResult = { ok: true; commit?: string } | PublishRefusal;

/** The workflow `repo` should have. Only its default branch decides, so no clone changes it back. */
async function expectedWorkflow(
  scm: ScmClient,
  repo: string,
): Promise<{ workflow: BoardWorkflow } | { refusal: PublishRefusal }> {
  try {
    const config = parseBehavvyConfig((await scm.getDefaultBranchFile(repo, CONFIG_PATH)) ?? "");
    return { workflow: boardWorkflow(config.publish?.runner) };
  } catch (error) {
    return { refusal: runnerUnknown(repo, error) };
  }
}

async function publishAsArtifact(
  input: PublishBoardInput,
  board: PublishableBoard,
  git: GitRunner,
  remote: string,
): Promise<PublishBoardResult> {
  const { scm, repoDir } = input;
  const { repo } = board.facts.change;
  const expected = await expectedWorkflow(scm, repo);
  if ("refusal" in expected) return expected.refusal;
  const { workflow } = expected;
  const moved = await refuseMovedHead(scm, board);
  if (moved !== undefined) return { ok: false, ...moved };

  const artifact = new BoardArtifact(board, scm, input.language);
  const { commit, stopped } = await pushToBranch<PublishRefusal | { reuse: string }>({
    repoDir,
    remote,
    git,
    branch: BOARD_BRANCH,
    message: artifact.commitMessage,
    // Again for every attempt: whoever won the race may have changed the workflow.
    edit: async (dir, tip) => {
      const found = await readWorkflow(dir);
      if (found !== workflow.content) return workflowNeeded(repo, workflow, found);
      if (tip !== undefined && (await artifact.isOnItsWay(dir, tip))) return { reuse: tip };
      await artifact.write(dir, input.clock.now());
      return undefined;
    },
  });
  if (stopped !== undefined && "ok" in stopped) return stopped;
  return artifact.waitFor(stopped?.reuse ?? commit, workflow, input.sleep);
}

/**
 * Publishes the board to the destination that was specified, or refuses and writes nothing
 * (ADR-0048). The caller writes the pull request comment.
 */
export async function publishBoard(input: PublishBoardInput): Promise<PublishBoardResult> {
  const { board: given, ...settings } = input;
  const { config, repoDir, scm, git = runGit, remote = "origin" } = settings;
  const board = verifyPublishableBoard(given);
  const { repo } = board.facts.change;
  const mismatch = await refuseOtherRepository({ git, repoDir, remote, repo });
  if (mismatch !== undefined) return { ok: false, ...mismatch };
  if ((input.target ?? config?.publish?.target) === "actions-artifact") {
    return publishAsArtifact(input, board, git, remote);
  }
  const refusal =
    (await refusePrivatePages(scm, repo, config)) ?? (await refuseMovedHead(scm, board));
  if (refusal !== undefined) return { ok: false, ...refusal };
  const { url, commit } = await pushToGitHubPages({ ...settings, board });
  return { ok: true, target: "github-pages", url, ...(commit !== undefined ? { commit } : {}) };
}

/**
 * Places the workflow that makes boards Artifacts, once the user has agreed to its content. A
 * separate operation, because it adds something that runs in the repository's CI (ADR-0048).
 */
export async function placeBoardWorkflow(
  input: PlaceBoardWorkflowInput,
): Promise<PlaceBoardWorkflowResult> {
  const { config, repo, repoDir, scm, git = runGit, remote = "origin" } = input;
  const mismatch = await refuseOtherRepository({ git, repoDir, remote, repo });
  if (mismatch !== undefined) return { ok: false, ...mismatch };
  if ((input.target ?? config?.publish?.target) !== "actions-artifact") {
    return targetNotArtifact(repo);
  }
  const expected = await expectedWorkflow(scm, repo);
  if ("refusal" in expected) return expected.refusal;
  const { workflow } = expected;
  if (input.acknowledged !== workflow.content) return workflowNotAcknowledged(workflow);
  const { commit } = await pushToBranch({
    repoDir,
    remote,
    git,
    branch: BOARD_BRANCH,
    message: PLACE_MESSAGE,
    edit: (dir) => writeWorkflow(dir, workflow),
  }).catch(explainWorkflowScope);
  return { ok: true, ...(commit !== undefined ? { commit } : {}) };
}
