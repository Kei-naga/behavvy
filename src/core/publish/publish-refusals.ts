import type { WorkflowRun } from "../ports/index.js";
import { BOARD_BRANCH, type BoardWorkflow, WORKFLOW_PATH } from "./board-workflow.js";
import type { MovedHeadRefusal } from "./moved-head.js";
import type { PushRepositoryRefusal } from "./push-repository.js";
import type { PagesRefusal } from "./visibility.js";

/** Why a board or the workflow for boards did not get where it was meant to go. */
export interface PublishRefusal {
  ok: false;
  code:
    | PushRepositoryRefusal["code"]
    | PagesRefusal["code"]
    | MovedHeadRefusal["code"]
    | "RUNNER_UNKNOWN"
    | "WORKFLOW_NEEDED"
    | "TARGET_NOT_ARTIFACT"
    | "WORKFLOW_NOT_ACKNOWLEDGED"
    | "ARTIFACT_NOT_READY"
    | "ARTIFACT_MISSING";
  message: string;
  /** What the repository's config adds to `message`. For an AI this is data (ADR-0042). */
  reason?: string;
  /** The workflow that has to be on the branch, to show to the user before it is placed. */
  workflow?: BoardWorkflow;
  /** The run that was to make the Artifact. */
  runUrl?: string;
}

/** The whole refusal for a person. */
export const explainRefusal = ({ message, reason }: PublishRefusal): string =>
  reason === undefined ? message : `${message} ${reason}`;

export const runnerUnknown = (repo: string, error: unknown): PublishRefusal => ({
  ok: false,
  code: "RUNNER_UNKNOWN",
  message: `Nothing was written to GitHub: \`publish.runner\` could not be read from the Behavvy config on the default branch of ${repo}.`,
  reason: error instanceof Error ? error.message : String(error),
});

export const workflowNeeded = (
  repo: string,
  workflow: BoardWorkflow,
  found: string | undefined,
): PublishRefusal => ({
  ok: false,
  code: "WORKFLOW_NEEDED",
  message: `Nothing was published. ${
    found === undefined
      ? `${repo} has no workflow yet that makes boards Artifacts`
      : `The workflow that makes boards Artifacts in ${repo} differs from the one Behavvy would write`
  }. It belongs at ${WORKFLOW_PATH} on the branch ${BOARD_BRANCH}, and runs for every board pushed there.`,
  workflow,
});

export const targetNotArtifact = (repo: string): PublishRefusal => ({
  ok: false,
  code: "TARGET_NOT_ARTIFACT",
  message: `Nothing was written to GitHub. The workflow is for Actions Artifacts, and that is not where the boards of ${repo} go. Set \`publish.target: actions-artifact\` in the Behavvy config first.`,
});

export const workflowNotAcknowledged = (workflow: BoardWorkflow): PublishRefusal => ({
  ok: false,
  code: "WORKFLOW_NOT_ACKNOWLEDGED",
  message: `Nothing was written to GitHub. The workflow goes to ${WORKFLOW_PATH} on the branch ${BOARD_BRANCH} only once the user has agreed to exactly the content it has now.`,
  workflow,
});

/** Why the run of a pushed board has no Artifact to open. */
export function artifactRefusal(
  run: WorkflowRun | undefined,
  { runner }: BoardWorkflow,
): PublishRefusal {
  const pushed = `The board is on the branch ${BOARD_BRANCH}, but`;
  if (run?.state === "finished") {
    return {
      ok: false,
      code: "ARTIFACT_MISSING",
      message: `${pushed} the run ${run.url} ended without an Artifact. The run says why: the repository may not allow actions/checkout and actions/upload-artifact, or its Artifact storage may be full.`,
      runUrl: run.url,
    };
  }
  const waiting = {
    none: "no run of its workflow has started. GitHub Actions may be disabled for the repository, or slow to start",
    queued: `the run ${run?.url} still waits for a runner. One with every label the workflow names may be missing, offline or busy`,
    running: `the run ${run?.url} has not finished yet`,
  }[run?.state ?? "none"];
  return {
    ok: false,
    code: "ARTIFACT_NOT_READY",
    message: `${pushed} ${waiting}. Publish again later: that goes on with the same run while it is alive.`,
    ...(run?.state === "queued" ? { reason: `Labels: ${runner.join(", ")}.` } : {}),
    ...(run !== undefined ? { runUrl: run.url } : {}),
  };
}
