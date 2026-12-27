import { describe, expect, it } from "vitest";
import type { WorkflowRun } from "../ports/index.js";
import { BoardArtifact } from "./board-artifact.js";
import { boardWorkflow } from "./board-workflow.js";
import { verifyPublishableBoard } from "./targets.js";

const RUN_URL = "https://github.com/Example/App/actions/runs/1";
const QUEUED: WorkflowRun = { url: RUN_URL, state: "queued" };
const RUNNING: WorkflowRun = { url: RUN_URL, state: "running" };

const board = verifyPublishableBoard({
  schemaVersion: 3,
  generatedAt: "2026-12-20T00:00:00.000Z",
  generation: { mode: "facts-only", generator: "behavvy-cli" },
  degraded: true,
  degradedReason: "No narrative was supplied.",
  facts: {
    schemaVersion: 3,
    change: {
      repo: "Example/App",
      pullRequest: { number: 83, title: "Publish boards", body: "" },
      baseSha: "aaaa1111",
      headSha: "bbbb2222",
    },
    files: [],
    verificationFiles: [],
    risks: [],
    coverage: {
      unjudged: [],
      repository: { depth: "head-and-base", sourcesRead: 1, sourcesTotal: 1 },
    },
    stats: {
      totalFiles: 0,
      includedFiles: 0,
      excludedFiles: 0,
      totalAdditions: 0,
      totalDeletions: 0,
      truncated: false,
    },
  },
  narrative: null,
});

/** Waits for the board while GitHub gives `answers` in turn, and then the last one for good. */
async function waitThrough(
  answers: Array<WorkflowRun | undefined>,
  runner: Array<string> = ["ubuntu-slim"],
) {
  let looks = 0;
  let waited = 0;
  const artifact = new BoardArtifact(board, {
    getWorkflowRun: async () => {
      looks += 1;
      return answers[Math.min(looks, answers.length) - 1];
    },
  });
  const result = await artifact.waitFor("c0ffee", boardWorkflow(runner), async (ms) => {
    waited += ms;
  });
  return { result, waited };
}

describe("waiting for the Artifact of a board", () => {
  it("returns its link as soon as the run has made it", async () => {
    const artifactUrl = `${RUN_URL}/artifacts/2`;

    const { result, waited } = await waitThrough([
      undefined,
      QUEUED,
      RUNNING,
      { url: RUN_URL, state: "finished", artifactUrl },
    ]);

    expect(result).toEqual({
      ok: true,
      target: "actions-artifact",
      url: artifactUrl,
      commit: "c0ffee",
    });
    expect(waited).toBe(6_000);
  });

  it("does not wait for a run that ended without an Artifact", async () => {
    const { result, waited } = await waitThrough([{ url: RUN_URL, state: "finished" }]);

    expect(result).toMatchObject({ ok: false, code: "ARTIFACT_MISSING", runUrl: RUN_URL });
    expect(waited).toBe(0);
  });

  it.each([
    ["no run starts", undefined, ["ubuntu-slim"], "Actions may be disabled"],
    ["no runner takes the run", QUEUED, ["mine"], "the label mine may be missing"],
    [
      "no runner has every label",
      QUEUED,
      ["self-hosted", "arm"],
      "all the labels self-hosted, arm",
    ],
    ["the run goes on", RUNNING, ["mine"], "has not finished yet"],
  ])("gives up within a minute when %s, and says so", async (_name, run, runner, reason) => {
    const { result, waited } = await waitThrough([run], runner);

    expect(result).toMatchObject({ ok: false, code: "ARTIFACT_NOT_READY" });
    expect(result).toHaveProperty("message", expect.stringContaining(reason));
    expect(result.ok ? undefined : result.runUrl).toBe(run?.url);
    expect(waited).toBeGreaterThan(30_000);
    expect(waited).toBeLessThan(60_000);
  });
});
