/** The branch that carries boards to the workflow; it holds no source (ADR-0048). */
export const BOARD_BRANCH = "behavvy-boards";
export const WORKFLOW_PATH = ".github/workflows/behavvy-board.yml";
export const ARTIFACT_FILE = "board.html";
/** Changes with every publish, so the same board can be uploaded again. */
export const PUBLISHED_FILE = "published.json";

export const DEFAULT_RUNNER: ReadonlyArray<string> = ["ubuntu-slim"];

/** The workflow that makes boards Artifacts, and the labels of the runner it uses. */
export interface BoardWorkflow {
  runner: ReadonlyArray<string>;
  content: string;
}

/**
 * The only workflow Behavvy publishes through. It runs in the repository's CI, so it holds no
 * secret and no shell command, and its actions are pinned to commits.
 */
export function boardWorkflow(runner: ReadonlyArray<string> = DEFAULT_RUNNER): BoardWorkflow {
  // JSON quotes a label that YAML would read as something else, such as "true".
  const runsOn = JSON.stringify(runner.length === 1 ? runner[0] : runner);
  return {
    runner,
    content: `# Behavvy wrote this file. It uploads each board pushed to this branch as an Actions Artifact,
# which only people who can read this repository can open.
# Behavvy stops publishing while this file differs from what it would write.
on:
  push:
    branches: [${BOARD_BRANCH}]
    paths: [${PUBLISHED_FILE}]
permissions:
  contents: read
jobs:
  board:
    runs-on: ${runsOn}
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      - uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2
        with:
          path: ${ARTIFACT_FILE}
          archive: false
          if-no-files-found: error
          retention-days: 30
`,
  };
}
