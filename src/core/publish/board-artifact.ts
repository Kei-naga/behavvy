import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { ScmClient, WorkflowRun } from "../ports/index.js";
import { type BoardLanguage, renderBoardHtml } from "../render/index.js";
import {
  ARTIFACT_FILE,
  type BoardWorkflow,
  PUBLISHED_FILE,
  WORKFLOW_PATH,
} from "./board-workflow.js";
import { artifactRefusal, type PublishRefusal } from "./publish-refusals.js";
import type { PublishableBoard } from "./targets.js";

const POLL_MS = 2_000;
// Below the minute after which MCP clients commonly give up on a tool call.
const MAX_WAITS = 22;

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** One board on its way through the boards branch to the Artifact a run makes of it. */
export class BoardArtifact {
  readonly commitMessage: string;
  private readonly html: string;

  constructor(
    private readonly board: PublishableBoard,
    private readonly scm: Pick<ScmClient, "getWorkflowRun">,
    language?: BoardLanguage,
  ) {
    const { repo, headSha, pullRequest } = board.facts.change;
    this.commitMessage = `Publish the board of #${pullRequest.number} at ${headSha}`;
    this.html = renderBoardHtml(board, {
      // An Artifact never changes, so the comment on the pull request knows the latest board.
      latestUrl: `https://github.com/${repo}/pull/${pullRequest.number}`,
      ...(language !== undefined ? { language } : {}),
    });
  }

  /** Whether `tip` already carries this board and its run made an Artifact or still can. */
  async isOnItsWay(dir: string, tip: string): Promise<boolean> {
    const held = await readFile(path.join(dir, ARTIFACT_FILE), "utf8").catch(() => undefined);
    if (held !== this.html) return false;
    const run = await this.runOf(tip);
    return run !== undefined && (run.state !== "finished" || run.artifactUrl !== undefined);
  }

  async write(dir: string, publishedAt: Date): Promise<void> {
    const { repo, pullRequest, baseSha, headSha } = this.board.facts.change;
    const published = {
      repo,
      pullRequest: pullRequest.number,
      baseSha,
      headSha,
      publishedAt: publishedAt.toISOString(),
    };
    await writeFile(path.join(dir, ARTIFACT_FILE), this.html, "utf8");
    await writeFile(path.join(dir, PUBLISHED_FILE), `${JSON.stringify(published, null, 2)}\n`);
  }

  async waitFor(
    commit: string | undefined,
    workflow: BoardWorkflow,
    sleep: (ms: number) => Promise<unknown> = pause,
  ): Promise<
    { ok: true; target: "actions-artifact"; url: string; commit: string } | PublishRefusal
  > {
    if (commit === undefined) throw new Error("The board was never pushed.");
    for (let waits = 0; ; waits += 1) {
      const run = await this.runOf(commit);
      if (run?.artifactUrl !== undefined) {
        return { ok: true, target: "actions-artifact", url: run.artifactUrl, commit };
      }
      if (run?.state === "finished" || waits === MAX_WAITS) return artifactRefusal(run, workflow);
      await sleep(POLL_MS);
    }
  }

  private runOf(commit: string): Promise<WorkflowRun | undefined> {
    const { repo } = this.board.facts.change;
    return this.scm.getWorkflowRun({ repo, workflow: WORKFLOW_PATH, commit });
  }
}
