/**
 * This oracle owns where a board goes and which workflow Behavvy puts into the repository of its
 * users, checked on a GitHub remote after each operation. It owns `publish-board.ts`,
 * `board-workflow.ts`, and `visibility.ts`.
 *
 * ```ts
 * publishBoard({ board, target: "github-pages", ...clone })
 * // → a private repository: { ok: false, code: "REPOSITORY_NOT_PUBLIC" }, and no push
 * publishBoard({ board, config: { publish: { target: "actions-artifact" } }, ...clone })
 * // → no workflow yet: { ok: false, workflow: { runner, content } }, and no push
 * placeBoardWorkflow({ repo, config, acknowledged: content, ...clone })
 * // → { ok: true }, and `behavvy-boards` holds the workflow
 * publishBoard(…) // → { ok: true, target: "actions-artifact", url }
 * ```
 *
 * A teammate removes the workflow while a board is on its way. The push loses the race and starts
 * again. If the check ran only the first time, the board would arrive where nothing uploads it.
 *
 * Boards for people who can read the repository travel through the branch `behavvy-boards`, where a
 * workflow uploads each one as an Artifact. That workflow runs in the CI of the repository, so
 * Behavvy shows its text first and a separate operation places it.
 *
 * - `publish-only-where-specified`: for every publish, the board reaches the specified destination
 *   or none, and Pages gets it only from a public repository or by the config's own word.
 * - `publish-through-known-workflow`: for every publish to the Artifact, the branch holds exactly
 *   the expected workflow, or nothing is written and its text comes back.
 * - `place-only-acknowledged-workflow`: for every placing, only the text that was acknowledged and
 *   is still right is written, and nothing else on the branch changes.
 * - `workflow-runner-from-default-branch`: for every config, the default branch names the runner.
 *
 * All four rest on docs/adr/0048-private-boards-as-actions-artifacts.md. A break shows up as a push
 * to the wrong branch, a push that should not be there, or a different workflow on the branch.
 *
 * The model keeps the boards on Pages and one record of `behavvy-boards`. It never sees the text of
 * a workflow: it names the runner, and the driver parses the YAML into the trigger, permissions,
 * runner, and steps that the ADR promises. Git is a fake that keeps the remote in memory, and so are
 * the files of its worktrees.
 *
 * Limits: up to four operations with two boards of one repository; one lost race per operation. A
 * clone of a fork (ADR-0038) and a moved head (ADR-0047) refuse every publish. Waiting for the
 * Artifact, the messages, git itself, and real files belong to the tests beside the sources and in
 * `tests/acceptance/`.
 */

import { differs, type Observation, oracleProperty, pass, violation } from "@tanstack/oracles";
import fc from "fast-check";
import { vi } from "vitest";
import { parse } from "yaml";
import {
  type Board,
  parseBehavvyConfig,
  placeBoardWorkflow,
  publishBoard,
} from "../../src/core/index.js";
import { CLONE, FakeRemote, type Files } from "./fake-remote.js";

// Only the functions the memory has: production that starts to use another one fails here, and does
// not reach the disk.
vi.mock("node:fs/promises", () => import("./memory-fs.js"));

const DECISION =
  "docs/adr/0048-private-boards-as-actions-artifacts.md; issue #204; Decision by Kei-naga (GitHub Kei-naga), 2026-12-27";
const LIMITS =
  "Up to four operations with two boards of one repository, and one lost race per operation. A clone of a fork (ADR-0038) and a moved head (ADR-0047) refuse every publish.";

// ---------------------------------------------------------------------------------------------
// The grammar: operations on one repository, each with the settings it runs under.
// ---------------------------------------------------------------------------------------------

const PAGES = "gh-pages";
const BOARDS = "behavvy-boards";
const WORKFLOW = ".github/workflows/behavvy-board.yml";
const BY_HAND = "# changed by hand\n";

type Target = "github-pages" | "actions-artifact";

/** The config on the default branch, and the runner it names; null when it names none. */
const DEFAULTS = {
  absent: { text: undefined, runner: ["ubuntu-slim"] },
  empty: { text: "", runner: ["ubuntu-slim"] },
  "no publish settings": { text: "language: ja\n", runner: ["ubuntu-slim"] },
  "one label": { text: "publish:\n  runner: self-hosted\n", runner: ["self-hosted"] },
  "a list of one": { text: "publish:\n  runner: [self-hosted]\n", runner: ["self-hosted"] },
  "a list": {
    text: "publish:\n  runner: [self-hosted, linux]\n",
    runner: ["self-hosted", "linux"],
  },
  "a label that YAML reads as a boolean": {
    text: 'publish:\n  runner: "true"\n',
    runner: ["true"],
  },
  "a runner beside Pages": {
    text: "publish:\n  target: github-pages\n  runner: self-hosted\n",
    runner: ["self-hosted"],
  },
  "an empty label": { text: 'publish:\n  runner: ""\n', runner: null },
  "an empty list": { text: "publish:\n  runner: []\n", runner: null },
  "an expression": { text: `publish:\n  runner: "\${{ github.head_ref }}"\n`, runner: null },
  "an expression in a list": {
    text: `publish:\n  runner: [linux, "\${{ github.head_ref }}"]\n`,
    runner: null,
  },
  "broken YAML": { text: "publish: [\n", runner: null },
  "another invalid setting": {
    text: "language: fr\npublish:\n  runner: self-hosted\n",
    runner: null,
  },
  unreadable: { text: new Error("503 Service Unavailable"), runner: null },
} satisfies Record<string, { text: string | undefined | Error; runner: Array<string> | null }>;
type Defaults = keyof typeof DEFAULTS;
const DEFAULT_NAMES = Object.keys(DEFAULTS) as Array<Defaults>;

const runnerOf = (defaults: Defaults): Array<string> | null => DEFAULTS[defaults].runner;

interface Op {
  /** `edit` and `drop` are a teammate's: they change or remove the workflow by hand. */
  op: "publish" | "place" | "edit" | "drop";
  board: 0 | 1;
  /** The target that the command names. */
  target: Target | null;
  /** The target in the local config file. */
  config: Target | null;
  /** What else the local config says, which must not matter. */
  local: "nothing" | "a language" | "a runner";
  visibility: "public" | "private" | "unknown";
  defaults: Defaults;
  /** The text a placing acknowledges: the one shown now, or for the operation before. */
  ack: "now" | "before" | "altered" | "none";
  /** What a teammate pushes just before Behavvy's first push. */
  race: "none" | "drops" | "edits" | "places" | "adds";
  head: "same" | "moved";
  /** Where the remote pushes to; a clone of a fork can name its `upstream` instead. */
  origin: "own" | "fork" | "fork with upstream";
  /** Whether GitHub still has the runs of earlier pushes, with their Artifacts. */
  runs: "kept" | "gone";
}

type Plan = Array<Op>;

const TITLES = ["Total the cart", "Rename the cart"] as const;
const BOARD_OF_TEAMMATE = "Paint the cart";

const targetArb = fc.constantFrom<Target | null>(null, "github-pages", "actions-artifact");
const mostly = <T>(usual: T, ...others: Array<T>): fc.Arbitrary<T> =>
  fc.oneof(
    { weight: 5, arbitrary: fc.constant(usual) },
    { weight: 2, arbitrary: fc.constantFrom(...others) },
  );
const opArb: fc.Arbitrary<Op> = fc.record({
  op: fc.constantFrom("publish", "publish", "publish", "place", "place", "edit", "drop"),
  board: fc.constantFrom(0, 1),
  target: targetArb,
  config: targetArb,
  local: fc.constantFrom("nothing", "a language", "a runner"),
  visibility: fc.constantFrom("public", "private", "unknown"),
  defaults: fc.constantFrom(...DEFAULT_NAMES),
  ack: mostly<Op["ack"]>("now", "before", "altered", "none"),
  race: mostly<Op["race"]>("none", "drops", "edits", "places", "adds"),
  head: mostly<Op["head"]>("same", "moved"),
  origin: mostly<Op["origin"]>("own", "fork", "fork with upstream"),
  runs: fc.constantFrom("kept", "gone"),
});
const plansArb: fc.Arbitrary<Plan> = fc.array(opArb, { minLength: 1, maxLength: 4 });

// ---------------------------------------------------------------------------------------------
// The model: the boards on Pages, and what `behavvy-boards` holds.
// ---------------------------------------------------------------------------------------------

interface Workflow {
  on: unknown;
  permissions: unknown;
  jobs: Array<{ runner: Array<string>; steps: Array<unknown> }>;
}

interface Branch {
  workflow: Workflow | "none" | "by hand";
  board: string | null;
  others: Array<string>;
}

interface Seen {
  ok: boolean;
  /** The destination that an accepted publish reports, and its link. */
  to: Target | null;
  url: string | null;
  /** The branch that ends in the reported commit. */
  commit: string | null;
  pushed: Array<string>;
  shown: { runner: Array<string>; workflow: Branch["workflow"] } | null;
  /** The code of a refusal, and which of `TERMS` a refused Pages publish explains itself with. */
  code: string | null;
  told: Array<string>;
  pages: Array<string>;
  branch: Branch | null;
}

interface Expected extends Seen {
  /** The rule that decided this operation. */
  why: string;
}

/** The workflow that ADR-0048 promises, for a runner. */
const workflowFor = (runner: Array<string>): Workflow => ({
  on: { push: { branches: [BOARDS], paths: ["published.json"] } },
  permissions: { contents: "read" },
  jobs: [
    {
      runner,
      steps: [
        { uses: "actions/checkout@<commit>", with: { "persist-credentials": false } },
        {
          uses: "actions/upload-artifact@<commit>",
          with: {
            path: "board.html",
            archive: false,
            "if-no-files-found": "error",
            "retention-days": 30,
          },
        },
      ],
    },
  ],
});

const FORBIDDEN = "403 Forbidden";
/** What a user needs to hear when a board may not go to Pages. */
const TERMS = ["Example/App", "`publish.target`", FORBIDDEN];
const ARTIFACT_URL = "https://github.com/Example/App/actions/runs/1/artifacts/2";
const pageUrl = (board: 0 | 1): string => `https://example.github.io/App/changes/a1..b${board}/`;

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
const EMPTY: Branch = { workflow: "none", board: null, others: [] };
const withFile = (names: Array<string>, name: string): Array<string> =>
  [...new Set([...names, name])].sort();

function afterRace(branch: Branch | null, op: Op): Branch | null {
  const held = branch ?? EMPTY;
  const runner = runnerOf(op.defaults);
  switch (op.race) {
    case "none":
      return branch;
    case "drops":
      return { ...held, workflow: "none" };
    case "edits":
      return { ...held, workflow: "by hand" };
    case "places":
      return { ...held, workflow: runner === null ? "none" : workflowFor(runner) };
    case "adds":
      return { ...held, board: BOARD_OF_TEAMMATE };
  }
}

function model(plan: Plan): Array<Expected> {
  let pages: Array<string> = [];
  let pagesTouched = false;
  let branch: Branch | null = null;
  /** The board whose own push the branch ends in; any other push starts no run. */
  let running: string | null = null;
  return plan.map((op, index): Expected => {
    const outcome = (why: string, given: Partial<Seen> = {}): Expected => ({
      why,
      ok: false,
      to: null,
      url: null,
      commit: null,
      pushed: [],
      shown: null,
      code: null,
      told: [],
      pages: pagesTouched ? withFile(pages, "(a teammate's file)") : pages,
      branch,
      ...given,
    });
    const target = op.target ?? op.config;
    const runner = runnerOf(op.defaults);

    if (op.op === "edit") {
      const held: Branch = branch ?? EMPTY;
      running = null;
      branch = { ...held, workflow: "by hand", others: withFile(held.others, "README.md") };
      return outcome("a teammate edits the workflow", { ok: true });
    }
    if (op.op === "drop") {
      running = null;
      if (branch !== null) branch = { ...branch, workflow: "none" };
      return outcome("a teammate removes the workflow", { ok: true });
    }
    if (op.origin === "fork") {
      return outcome(`${op.op}: the clone pushes to a fork`, { code: "REPOSITORY_MISMATCH" });
    }

    if (op.op === "place") {
      if (target !== "actions-artifact") {
        return outcome("place: the Artifact is not the target", { code: "TARGET_NOT_ARTIFACT" });
      }
      if (runner === null) {
        return outcome("place: no runner is known", { code: "RUNNER_UNKNOWN" });
      }
      const expected = workflowFor(runner);
      const before = plan[index - 1];
      const acknowledged =
        op.ack === "now" ||
        (op.ack === "before" && before !== undefined && same(runnerOf(before.defaults), runner));
      if (!acknowledged) {
        return outcome(`place: acknowledged ${op.ack}`, {
          code: "WORKFLOW_NOT_ACKNOWLEDGED",
          shown: { runner, workflow: expected },
        });
      }
      if (same(branch?.workflow, expected)) return outcome("place: already there", { ok: true });
      running = null;
      branch = afterRace(branch, op);
      if (same(branch?.workflow, expected)) {
        return outcome("place: a teammate placed it first", { ok: true });
      }
      const why =
        op.race !== "none"
          ? "place: a race that left another workflow"
          : (branch?.board ?? null) !== null
            ? "place: beside a board"
            : "place: on a branch without a board";
      branch = { ...(branch ?? EMPTY), workflow: expected };
      return outcome(why, { ok: true, commit: BOARDS, pushed: [BOARDS] });
    }

    // A setting that refuses the board comes first: a new board would be refused as well.
    const moved = () => outcome("publish: the head moved", { code: "CHANGE_MOVED" });
    const title = TITLES[op.board];
    if (target !== "actions-artifact") {
      if (op.visibility !== "public" && op.config !== "github-pages") {
        return outcome(
          op.target === "github-pages"
            ? "publish: only the command sends a private board to Pages"
            : "publish: nothing sends a private board anywhere",
          op.visibility === "unknown"
            ? { code: "VISIBILITY_UNKNOWN", told: TERMS }
            : { code: "REPOSITORY_NOT_PUBLIC", told: TERMS.slice(0, 2) },
        );
      }
      if (op.head === "moved") return moved();
      const accepted = { ok: true, to: "github-pages", url: pageUrl(op.board) } as const;
      if (pages.includes(title)) return outcome("publish: already on Pages", accepted);
      pages = withFile(pages, title);
      if (op.race !== "none") pagesTouched = true;
      return outcome(
        op.visibility === "public"
          ? "publish: a public board to Pages"
          : `publish: the config sends a board to Pages, visibility ${op.visibility}`,
        { ...accepted, commit: PAGES, pushed: [PAGES] },
      );
    }

    if (runner === null) return outcome("publish: no runner is known", { code: "RUNNER_UNKNOWN" });
    if (op.head === "moved") return moved();
    const expected = workflowFor(runner);
    const needed = { code: "WORKFLOW_NEEDED", shown: { runner, workflow: expected } };
    if (!same(branch?.workflow, expected)) {
      const held = branch?.workflow ?? "none";
      const why = typeof held === "string" ? held : "for another runner";
      return outcome(`publish: the workflow is ${why}`, needed);
    }
    const accepted = {
      ok: true,
      to: "actions-artifact",
      url: ARTIFACT_URL,
      commit: BOARDS,
    } as const;
    if (running === title && op.runs === "kept") {
      return outcome("publish: the run of this board is still there", accepted);
    }
    branch = afterRace(branch, op);
    if (op.race !== "none") running = null;
    if (!same(branch?.workflow, expected)) {
      return outcome(`publish: a race that ${op.race} the workflow`, needed);
    }
    branch = { ...(branch ?? EMPTY), board: title };
    running = title;
    return outcome(
      op.race === "none"
        ? "publish: through the expected workflow"
        : "publish: a race that kept the workflow",
      { ...accepted, pushed: [BOARDS] },
    );
  });
}

// ---------------------------------------------------------------------------------------------
// The driver: production on clones of one remote, and a GitHub that has already run the workflow.
// ---------------------------------------------------------------------------------------------

type ScmClient = Parameters<typeof publishBoard>[0]["scm"];

const REPO = "Example/App";
const OWN = `https://github.com/${REPO}.git`;
const FORK = "https://github.com/me/App.git";
const headShaOf = (board: 0 | 1): string => `b${board}`;

const boardFor = (index: 0 | 1): Board => ({
  schemaVersion: 3,
  generatedAt: "2026-12-20T00:00:00.000Z",
  generation: { mode: "manual", generator: "claude-code" },
  degraded: true,
  degradedReason: "No narrative was supplied.",
  facts: {
    schemaVersion: 3,
    change: {
      repo: REPO,
      pullRequest: { number: 83 + index, title: TITLES[index], body: "" },
      baseSha: "a1",
      headSha: headShaOf(index),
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

const titleIn = (html: string | undefined): string | null =>
  html === undefined
    ? null
    : ([...TITLES, BOARD_OF_TEAMMATE].find((title) => html.includes(title)) ?? "(unknown board)");

const PINNED = /@[0-9a-f]{40}$/;

function readWorkflow(text: string | undefined): Branch["workflow"] {
  if (text === undefined) return "none";
  if (text.includes(BY_HAND)) return "by hand";
  const { on, permissions, jobs, ...rest } = parse(text);
  return {
    on,
    permissions,
    jobs: Object.values(jobs as Record<string, Record<string, unknown>>).map(
      ({ "runs-on": runsOn, steps, ...other }) => ({
        runner: [runsOn].flat() as Array<string>,
        steps: (steps as Array<{ uses?: string }>).map((step) =>
          step.uses === undefined
            ? step
            : { ...step, uses: step.uses.replace(PINNED, "@<commit>") },
        ),
        ...other,
      }),
    ),
    ...rest,
  };
}

function readBranch(files: Files | undefined): Branch | null {
  if (files === undefined) return null;
  const known = [WORKFLOW, "board.html", "published.json"];
  return {
    workflow: readWorkflow(files[WORKFLOW]),
    board: titleIn(files["board.html"]),
    others: Object.keys(files)
      .filter((name) => !known.includes(name))
      .sort(),
  };
}

function readPages(files: Files = {}): Array<string> {
  const boards = Object.entries(files).flatMap(([name, text]) =>
    /^changes\/a1\.\.b[01]\/index\.html$/.test(name) ? [titleIn(text) ?? ""] : [],
  );
  return [
    ...boards,
    ...(files["teammate.txt"] === undefined ? [] : ["(a teammate's file)"]),
  ].sort();
}

const without = (files: Files, name: string): Files =>
  Object.fromEntries(Object.entries(files).filter(([other]) => other !== name));

type Operations = {
  publish: typeof publishBoard;
  place: typeof placeBoardWorkflow;
};

const PRODUCTION: Operations = {
  publish: (input) => publishBoard(input),
  place: (input) => placeBoardWorkflow(input),
};

const driving =
  (operations: Operations) =>
  async (plan: Plan, observe: (checkpoint: string, value: unknown) => void): Promise<void> => {
    const remote = new FakeRemote(OWN);
    let time = Date.parse("2026-12-27T00:00:00.000Z");
    const clock = {
      now: () => {
        time += 1000;
        return new Date(time);
      },
    };

    const scmFor = (op: Op, pushesBefore: number): ScmClient => ({
      getPullRequest: () => Promise.reject(new Error("Publishing reads no pull request.")),
      getHeadSha: async () => (op.head === "same" ? headShaOf(op.board) : "ff"),
      isPublicRepository: async () => {
        if (op.visibility === "unknown") throw new Error(FORBIDDEN);
        return op.visibility === "public";
      },
      getDefaultBranchFile: async (_repo, path) => {
        const { text } = DEFAULTS[op.defaults];
        if (text instanceof Error) throw text;
        return path === ".behavvy.yml" ? text : undefined;
      },
      getWorkflowRun: async ({ commit }) =>
        remote.pushes
          .slice(op.runs === "kept" ? 0 : pushesBefore)
          .some((push) => push.commit === commit)
          ? {
              url: "https://github.com/Example/App/actions/runs/1",
              state: "finished",
              artifactUrl: ARTIFACT_URL,
            }
          : undefined,
    });

    const branchAt = (commit: string | undefined): string =>
      [PAGES, BOARDS].find((name) => commit !== undefined && remote.tip(name) === commit) ??
      "(no branch)";

    /** The text that asking to place it shows, from a healthy clone. */
    const askFor = async (op: Op): Promise<string | undefined> => {
      const answer = await operations.place({
        repo: REPO,
        target: "actions-artifact",
        repoDir: CLONE,
        scm: scmFor(op, 0),
        git: remote.git({ origin: OWN }),
      });
      return answer.ok ? undefined : answer.workflow?.content;
    };

    const editByHand = (files: Files): Files => ({
      ...files,
      [WORKFLOW]: `${files[WORKFLOW] ?? ""}${BY_HAND}`,
    });

    const teammate = (op: Op, now: string | undefined) => (pushedTo: string) => {
      if (pushedTo === PAGES) {
        remote.write(PAGES, (files) => ({ ...files, "teammate.txt": "mine\n" }));
        return;
      }
      remote.write(BOARDS, (files) => {
        switch (op.race) {
          case "drops":
            return without(files, WORKFLOW);
          case "edits":
            return editByHand(files);
          case "places":
            return { ...files, [WORKFLOW]: now ?? "" };
          default:
            return { ...files, "board.html": BOARD_OF_TEAMMATE, "published.json": "{}\n" };
        }
      });
    };

    for (const [index, op] of plan.entries()) {
      const pushesBefore = remote.pushes.length;
      const report = (seen: Omit<Seen, "pushed" | "pages" | "branch">): void =>
        observe(`operation ${index}`, {
          ...seen,
          pushed: remote.pushes.slice(pushesBefore).map(({ branch }) => branch),
          pages: readPages(remote.files(PAGES)),
          branch: readBranch(remote.files(BOARDS)),
        } satisfies Seen);
      if (op.op === "edit" || op.op === "drop") {
        if (op.op === "edit") {
          remote.write(BOARDS, (files) => ({ ...editByHand(files), "README.md": "Boards\n" }));
        } else if (remote.files(BOARDS) !== undefined) {
          remote.write(BOARDS, (files) => without(files, WORKFLOW));
        }
        report({ ok: true, to: null, url: null, commit: null, shown: null, code: null, told: [] });
        continue;
      }
      try {
        const now = await askFor(op);
        const before = plan[index - 1];
        const settings = [
          ...(op.config !== null ? [`  target: ${op.config}\n`] : []),
          ...(op.local === "a runner" ? ["  runner: local-only\n"] : []),
        ];
        const config = [
          ...(op.local === "a language" ? ["language: ja\n"] : []),
          ...(settings.length > 0 ? ["publish:\n", ...settings] : []),
        ].join("");
        const common = {
          ...(op.target !== null ? { target: op.target } : {}),
          ...(config !== "" ? { config: parseBehavvyConfig(config) } : {}),
          repoDir: CLONE,
          scm: scmFor(op, pushesBefore),
          git: remote.git(op.origin === "own" ? { origin: OWN } : { origin: FORK, upstream: OWN }),
          ...(op.origin === "fork with upstream" ? { remote: "upstream" } : {}),
        };
        const acknowledged = {
          now,
          before: before === undefined ? undefined : await askFor(before),
          altered: `${now}${BY_HAND}`,
          none: undefined,
        }[op.ack];
        if (op.race !== "none") remote.race(teammate(op, now));
        let accepted: Pick<Seen, "to" | "url"> = { to: null, url: null };
        let result: Awaited<ReturnType<Operations["publish"] | Operations["place"]>>;
        if (op.op === "publish") {
          const published = await operations.publish({
            ...common,
            board: boardFor(op.board),
            clock,
            sleep: async () => {},
          });
          if (published.ok) accepted = { to: published.target, url: published.url };
          result = published;
        } else {
          result = await operations.place({
            ...common,
            repo: REPO,
            ...(acknowledged !== undefined ? { acknowledged } : {}),
          });
        }
        const workflow = result.ok ? undefined : result.workflow;
        report({
          ok: result.ok,
          ...accepted,
          commit: result.ok && "commit" in result ? branchAt(result.commit) : null,
          shown:
            workflow === undefined
              ? null
              : { runner: [...workflow.runner], workflow: readWorkflow(workflow.content) },
          code: result.ok ? null : result.code,
          told: result.ok ? [] : TERMS.filter((term) => result.message.includes(term)),
        });
      } catch (error) {
        observe(
          `operation ${index}`,
          `threw ${error instanceof Error ? error.message : String(error)}`,
        );
        return;
      } finally {
        remote.calm();
      }
    }
  };

const drive = driving(PRODUCTION);

// ---------------------------------------------------------------------------------------------
// Checks: each law compares its own part of every operation it speaks about.
// ---------------------------------------------------------------------------------------------

/** `part` returns undefined for an operation that the law does not speak about. */
function checkEach(law: string, part: (seen: Seen, op: Op, expected: Expected) => unknown) {
  return (plan: Plan, observations: ReadonlyArray<Observation>, expected: Array<Expected>) => {
    for (const [index, op] of plan.entries()) {
      const checkpoint = `operation ${index}`;
      const seen = observations.find((obs) => obs.checkpoint === checkpoint)?.value;
      const owed = expected[index];
      if (owed === undefined || seen === undefined || typeof seen === "string") {
        return violation(checkpoint, "the operation gave no result", law, {
          actual: seen,
          expected: owed,
        });
      }
      const wrong = differs(
        checkpoint,
        law,
        part(seen as Seen, op, owed),
        part(owed, op, owed),
        `not what the rule "${owed.why}" gives`,
      );
      if (wrong !== undefined) return wrong;
    }
    return pass;
  };
}

const intended = (op: Op): Target => op.target ?? op.config ?? "github-pages";

// ---------------------------------------------------------------------------------------------
// Constructions: named operations first, with generated ones after them.
// ---------------------------------------------------------------------------------------------

const USUAL: Op = {
  op: "publish",
  board: 0,
  target: null,
  config: "actions-artifact",
  local: "nothing",
  visibility: "private",
  defaults: "absent",
  ack: "now",
  race: "none",
  head: "same",
  origin: "own",
  runs: "gone",
};
const publish = (given: Partial<Op> = {}): Op => ({ ...USUAL, ...given });
const place = (given: Partial<Op> = {}): Op => ({ ...USUAL, op: "place", ...given });
const edit: Op = { ...USUAL, op: "edit" };
const drop: Op = { ...USUAL, op: "drop" };

function historiesFrom(cases: Record<string, Array<Op>>) {
  const states = Object.keys(cases);
  return {
    arbitrary: plansArb,
    runs: 25,
    fixedSeeds: [204],
    bases: 2,
    states,
    measured: ALL_RULES.filter((rule) => !states.includes(rule)),
    constructed: Object.entries(cases).map(([state, ops]) => ({
      name: state,
      enters: [state],
      build: (base: Plan): Plan => [...ops, ...base].slice(0, 4),
    })),
  };
}

const reached = (plan: Plan): Array<string> => [...new Set(model(plan).map(({ why }) => why))];

const DESTINATION_CASES = {
  "publish: a public board to Pages": [
    publish({ visibility: "public", config: null, local: "a language" }),
    publish({ visibility: "public", config: null, board: 1, race: "adds" }),
  ],
  "publish: already on Pages": [
    publish({ visibility: "public", config: "github-pages" }),
    publish({ visibility: "public", config: "github-pages" }),
  ],
  "publish: the config sends a board to Pages, visibility private": [
    publish({ config: "github-pages", origin: "fork with upstream" }),
  ],
  "publish: the config sends a board to Pages, visibility unknown": [
    publish({ config: "github-pages", visibility: "unknown", target: "github-pages" }),
  ],
  "publish: only the command sends a private board to Pages": [
    publish({ config: null, target: "github-pages" }),
    publish({ config: "actions-artifact", target: "github-pages" }),
    publish({ config: null, target: "github-pages", visibility: "unknown" }),
  ],
  "publish: nothing sends a private board anywhere": [
    publish({ config: null }),
    publish({ config: null, local: "a runner", visibility: "unknown" }),
    publish({ config: null, head: "moved" }),
  ],
  "publish: through the expected workflow": [
    place(),
    publish({ visibility: "public" }),
    publish({ config: "github-pages", target: "actions-artifact" }),
  ],
  "publish: the clone pushes to a fork": [
    publish({ origin: "fork", visibility: "public", config: null }),
    place(),
    publish({ origin: "fork" }),
  ],
  "publish: the head moved": [
    publish({ head: "moved", visibility: "public", config: null }),
    place(),
    publish({ head: "moved" }),
  ],
};

const PUBLISH_CASES = {
  "publish: the workflow is none": [publish(), place(), drop, publish()],
  "publish: the workflow is by hand": [place(), edit, publish()],
  "publish: the workflow is for another runner": [place(), publish({ defaults: "one label" })],
  "publish: through the expected workflow": [place(), publish(), publish(), publish({ board: 1 })],
  "publish: the run of this board is still there": [
    place(),
    publish({ origin: "fork with upstream" }),
    publish({ runs: "kept", race: "drops" }),
    publish({ runs: "kept", defaults: "one label" }),
  ],
  "publish: a race that drops the workflow": [place(), publish({ race: "drops" }), publish()],
  "publish: a race that edits the workflow": [place(), publish({ race: "edits" }), publish()],
  "publish: a race that kept the workflow": [
    place(),
    publish({ race: "adds" }),
    publish({ race: "places" }),
  ],
};

const PLACE_CASES = {
  "place: the clone pushes to a fork": [place({ origin: "fork" })],
  "place: the Artifact is not the target": [
    place({ config: null, local: "a language" }),
    place({ config: "github-pages" }),
    place({ target: "github-pages" }),
  ],
  "place: no runner is known": [place({ defaults: "an empty list" })],
  "place: acknowledged none": [place({ ack: "none" }), place(), place({ ack: "none" })],
  "place: acknowledged before": [
    place({ defaults: "one label" }),
    place({ ack: "before", defaults: "a list" }),
  ],
  "place: acknowledged altered": [place({ ack: "altered" })],
  "place: already there": [
    place({ defaults: "one label" }),
    place({ ack: "before", defaults: "a list of one" }),
  ],
  "place: on a branch without a board": [
    edit,
    place({ config: "github-pages", target: "actions-artifact", head: "moved" }),
  ],
  "place: beside a board": [
    place({ origin: "fork with upstream" }),
    publish(),
    place({ defaults: "one label" }),
  ],
  "place: a teammate placed it first": [place({ race: "places" })],
  "place: a race that left another workflow": [
    place({ race: "adds" }),
    drop,
    place({ race: "edits" }),
  ],
};

const RUNNER_CASES = {
  "publish: no runner is known": [
    place(),
    publish({ defaults: "unreadable" }),
    publish({ defaults: "an expression" }),
    publish({ defaults: "another invalid setting", local: "a runner", head: "moved" }),
  ],
  "place: no runner is known": [
    place({ defaults: "an empty label" }),
    place({ defaults: "an empty list" }),
    place({ defaults: "an expression in a list" }),
    place({ defaults: "broken YAML", local: "a runner" }),
  ],
  "place: on a branch without a board": [
    place({ defaults: "a label that YAML reads as a boolean", local: "a runner" }),
    place({ defaults: "a list" }),
    place({ defaults: "empty" }),
    place({ defaults: "a runner beside Pages" }),
  ],
  "publish: the workflow is none": [
    publish({ defaults: "no publish settings", local: "a runner" }),
    publish({ defaults: "a list of one" }),
  ],
};

const ALL_RULES = [
  ...new Set([
    "a teammate edits the workflow",
    "a teammate removes the workflow",
    ...Object.keys(DESTINATION_CASES),
    ...Object.keys(PUBLISH_CASES),
    ...Object.keys(PLACE_CASES),
    ...Object.keys(RUNNER_CASES),
  ]),
];

/** Production called with other input than the user gave. */
const calling = (changed: Partial<Operations>) => driving({ ...PRODUCTION, ...changed });

oracleProperty({
  id: "publish-only-where-specified",
  owns: ["src/core/publish/publish-board.ts", "src/core/publish/visibility.ts"],
  law: {
    statement:
      "For every visibility and setting, a board is published to the specified destination or nowhere. A repository that is not confirmed to be public goes to GitHub Pages only when the config file says `target: github-pages`.",
    authority: `${DECISION}; docs/adr/0030-refuse-private-pages.md`,
    limits: `${LIMITS} Whether a publish to the Artifact succeeds is \`publish-through-known-workflow\`'s promise.`,
  },
  histories: historiesFrom(DESTINATION_CASES),
  model,
  reached,
  driver: drive,
  check: checkEach("publish-only-where-specified", (seen, op, owed) => {
    if (op.op !== "publish") return undefined;
    const refusedPushes = seen.ok ? [] : seen.pushed;
    return intended(op) === "github-pages"
      ? {
          ok: seen.ok,
          to: seen.to,
          url: seen.url,
          commit: seen.commit,
          pushed: seen.pushed,
          pages: seen.pages,
          code: seen.code,
          // Only a refusal of Pages itself has to explain the setting.
          told: owed.told.length > 0 ? seen.told : [],
        }
      : {
          strayed: seen.pushed.filter((branch) => branch !== BOARDS),
          claims: seen.ok && seen.to !== "actions-artifact",
          refusedPushes,
          pages: seen.pages,
        };
  }),
  calibrations: [
    {
      name: "the command's own target allows Pages",
      law: "publish-only-where-specified",
      history: { constructed: "publish: only the command sends a private board to Pages" },
      driver: calling({
        publish: (input) =>
          publishBoard({
            ...input,
            ...(input.target !== undefined
              ? { config: parseBehavvyConfig(`publish: { target: ${input.target} }`) }
              : {}),
          }),
      }),
    },
    {
      name: "the visibility chooses the destination",
      law: "publish-only-where-specified",
      history: { constructed: "publish: through the expected workflow" },
      driver: calling({
        publish: async (input) =>
          publishBoard({
            ...input,
            target: (await input.scm.isPublicRepository(REPO).catch(() => false))
              ? "github-pages"
              : "actions-artifact",
          }),
      }),
    },
  ],
});

oracleProperty({
  id: "publish-through-known-workflow",
  owns: ["src/core/publish/publish-board.ts", "src/core/publish/board-workflow.ts"],
  law: {
    statement:
      "For every publish to the Artifact, the board is published without confirmation only when the workflow on `behavvy-boards` equals the expected content. If it is missing or different, nothing is written to GitHub, and the content and the runner are returned. The check runs again when a push that lost a race is retried.",
    authority: DECISION,
    limits: LIMITS,
  },
  histories: historiesFrom(PUBLISH_CASES),
  model,
  reached,
  driver: drive,
  check: checkEach("publish-through-known-workflow", (seen, op) =>
    op.op === "publish" && intended(op) === "actions-artifact"
      ? {
          ok: seen.ok,
          url: seen.url,
          commit: seen.commit,
          pushed: seen.pushed,
          code: seen.code,
          shown: seen.shown,
          branch: seen.branch,
        }
      : undefined,
  ),
  calibrations: [
    {
      name: "a missing workflow is placed without asking",
      law: "publish-through-known-workflow",
      history: { constructed: "publish: the workflow is none" },
      driver: calling({
        publish: async (input) => {
          const first = await publishBoard(input);
          if (first.ok || first.workflow === undefined) return first;
          const { board: _board, clock: _clock, sleep: _sleep, ...clone } = input;
          await placeBoardWorkflow({ ...clone, repo: REPO, acknowledged: first.workflow.content });
          return publishBoard(input);
        },
      }),
    },
    {
      name: "a board arrives after a race removed the workflow",
      law: "publish-through-known-workflow",
      history: { constructed: "publish: a race that drops the workflow" },
      corrupt: (trace) =>
        trace.map((obs) =>
          obs.checkpoint === "operation 1"
            ? {
                ...obs,
                value: {
                  ...(obs.value as Seen),
                  ok: true,
                  to: "actions-artifact",
                  pushed: [BOARDS],
                  shown: null,
                  branch: { workflow: "none", board: TITLES[0], others: [] },
                },
              }
            : obs,
        ),
    },
  ],
});

oracleProperty({
  id: "place-only-acknowledged-workflow",
  owns: ["src/core/publish/publish-board.ts", "src/core/publish/board-workflow.ts"],
  law: {
    statement:
      "For every placing operation, the workflow is placed only when the Artifact is the specified target and the acknowledged content equals what should be placed now. Only the workflow file changes, and otherwise nothing is written.",
    authority: DECISION,
    limits: `${LIMITS} The workflow is compared as parsed YAML, with each action pinned to some commit.`,
  },
  histories: historiesFrom(PLACE_CASES),
  model,
  reached,
  driver: drive,
  check: checkEach("place-only-acknowledged-workflow", (seen, op) =>
    op.op === "place"
      ? {
          ok: seen.ok,
          commit: seen.commit,
          pushed: seen.pushed,
          code: seen.code,
          shown: seen.shown,
          pages: seen.pages,
          branch: seen.branch,
        }
      : undefined,
  ),
  calibrations: [
    {
      name: "whatever should be placed now counts as acknowledged",
      law: "place-only-acknowledged-workflow",
      history: { constructed: "place: acknowledged before" },
      driver: calling({
        place: async (input) => {
          const first = await placeBoardWorkflow(input);
          return first.ok || first.workflow === undefined || input.acknowledged === undefined
            ? first
            : placeBoardWorkflow({ ...input, acknowledged: first.workflow.content });
        },
      }),
    },
    {
      name: "placing assumes the Artifact",
      law: "place-only-acknowledged-workflow",
      history: { constructed: "place: the Artifact is not the target" },
      driver: calling({
        place: (input) => placeBoardWorkflow({ ...input, target: "actions-artifact" }),
      }),
    },
  ],
});

oracleProperty({
  id: "workflow-runner-from-default-branch",
  owns: ["src/core/publish/publish-board.ts", "src/core/publish/board-workflow.ts"],
  law: {
    statement:
      "For every config, the workflow's runner equals `publish.runner` on the default branch, or `ubuntu-slim` when it is unset. The local config has no effect. A config that is invalid or cannot be read stops the operation.",
    authority: DECISION,
    limits: `${LIMITS} Fifteen configs of the default branch.`,
  },
  histories: historiesFrom(RUNNER_CASES),
  model,
  reached,
  driver: drive,
  check: checkEach("workflow-runner-from-default-branch", (seen, op, owed) => {
    if (op.op === "edit" || op.op === "drop") return undefined;
    const runnersIn = (workflow: Branch["workflow"] | undefined): unknown =>
      typeof workflow === "object" ? workflow.jobs.map(({ runner }) => runner) : null;
    return {
      shown: seen.shown && [seen.shown.runner, runnersIn(seen.shown.workflow)],
      placed: runnersIn(seen.branch?.workflow),
      ...(owed.why.endsWith("no runner is known") ? { ok: seen.ok, pushed: seen.pushed } : {}),
    };
  }),
  calibrations: [
    {
      name: "the local config names the runner",
      law: "workflow-runner-from-default-branch",
      history: { constructed: "publish: the workflow is none" },
      driver: calling({
        publish: (input) =>
          publishBoard({
            ...input,
            scm: {
              ...input.scm,
              getDefaultBranchFile: async () =>
                `publish: { runner: ${JSON.stringify(input.config?.publish?.runner ?? "ubuntu-slim")} }`,
            },
          }),
      }),
    },
    {
      name: "a config that cannot be read counts as unset",
      law: "workflow-runner-from-default-branch",
      history: { constructed: "publish: no runner is known" },
      driver: calling({
        publish: (input) =>
          publishBoard({
            ...input,
            scm: {
              ...input.scm,
              getDefaultBranchFile: (repo, path) =>
                input.scm.getDefaultBranchFile(repo, path).catch(() => undefined),
            },
          }),
      }),
    },
  ],
});
