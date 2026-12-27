import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import {
  type AnalyzePrOptions,
  analyzePrDeep,
  type BehavvyConfig,
  type BoardLanguage,
  type BoardStore,
  buildStickyComment,
  type Clock,
  CONFIG_PATH,
  collectPr,
  defaultGitHubPagesUrl,
  explainRefusal,
  FactsSchema,
  type GenerationMode,
  GitHubIssueComments,
  GitHubScmClient,
  type IssueCommentsPort,
  LocalFileBoardStore,
  type Narrative,
  PrDataSchema,
  type PublishableBoard,
  type PublishTarget,
  parseBehavvyConfig,
  placeBoardWorkflow,
  publishBoard,
  publishToGitHubPages,
  refuseMovedHead,
  renderAndSaveBoard,
  type ScmClient,
  SystemClock,
  upsertStickyComment,
  validateNarrative,
  verifyPublishableBoard,
} from "../core/index.js";
import { startHttpMcpServer, startStdioMcpServer } from "../mcp/index.js";
import { postToolUseContext, readPostToolUse } from "./hooks/claude-code.js";
import { type RunProgram, suggestBoard } from "./hooks/pr-create.js";

export interface CliRuntimeDeps {
  scm?: ScmClient;
  createScm?: () => ScmClient;
  createBoardStore?: (outDir: string) => BoardStore;
  createIssueComments?: () => IssueCommentsPort;
  clock?: Clock;
  sleep?: (ms: number) => Promise<unknown>;
  cwd?: string;
  stdout?: (text: string) => void;
  stderr?: (text: string) => void;
  detectRepo?: (cwd: string) => string | undefined;
  readStdin?: () => string;
  env?: Readonly<Record<string, string | undefined>>;
  runProgram?: RunProgram;
}

const HELP_TEXT = `behavvy - See at a glance how a pull request changes behavior

Usage:
  behavvy collect  --pr <number> [--repo <owner/name>] [--out <dir>]  (run it in a clone of the repository: the diffs come from git)
  behavvy analyze  <pr.json> [--config <file>] [--gitattributes <file>] [--repo-dir <dir>] [--out <facts.json>]
  behavvy validate <narrative.json> --facts <facts.json>
  behavvy render   --facts <facts.json> [--narrative <narrative.json>] [--out <dir>] [--lang ja|en] [--mode auto|manual|facts-only] [--generator <name>] [--model <name>] [--config <file>]
  behavvy publish  --board <board.json> --target github-pages (--push [--remote <name>] [--branch <name>] | --site-dir <dir>) [--base-url <url>] [--lang ja|en] [--config <file>]
  behavvy publish  --board <board.json> --target actions-artifact --push [--remote <name>] [--lang ja|en] [--config <file>]
  behavvy place-workflow [--accept <digest>] [--repo <owner/name>] [--target actions-artifact] [--remote <name>] [--config <file>]  (shows the workflow that --target actions-artifact needs, and places it once you accept it)
  behavvy comment  --board <board.json> [--board-url <url>] [--artifact-url <url>] [--author <login>] [--lang ja|en] [--config <file>]
  behavvy mcp      [--transport stdio|http] [--port <port>] [--repo <owner/name>] [--out <dir>] [--lang ja|en] [--config <file>] [--gitattributes <file>]
  behavvy hook     pr-create  (Claude Code PostToolUse hook: after \`gh pr create\`, asks the agent for the board)
`;

export function parseGitHubRemoteUrl(remote: string): string | undefined {
  const match = remote.trim().match(/github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?\/?$/i);
  return match?.[1];
}

function defaultDetectRepo(cwd: string): string | undefined {
  try {
    const remote = execFileSync("git", ["remote", "get-url", "origin"], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 3_000,
    });
    return parseGitHubRemoteUrl(remote);
  } catch {
    return undefined;
  }
}

function createLazyGitHubScm(repoDir: string): ScmClient {
  let client: GitHubScmClient | undefined;
  const resolve = (): GitHubScmClient => {
    client ??= new GitHubScmClient({ repoDir });
    return client;
  };
  return {
    getPullRequest: async (ref) => resolve().getPullRequest(ref),
    getHeadSha: async (ref) => resolve().getHeadSha(ref),
    isPublicRepository: async (repo) => resolve().isPublicRepository(repo),
    getDefaultBranchFile: async (repo, file) => resolve().getDefaultBranchFile(repo, file),
    getWorkflowRun: async (ref) => resolve().getWorkflowRun(ref),
  };
}

function createLazyIssueComments(create: () => IssueCommentsPort): IssueCommentsPort {
  let port: IssueCommentsPort | undefined;
  const resolve = (): IssueCommentsPort => {
    port ??= create();
    return port;
  };
  return {
    currentUser: async () => resolve().currentUser(),
    list: (ref) => resolve().list(ref),
    create: (ref, body) => resolve().create(ref, body),
    update: (ref, commentId, body) => resolve().update(ref, commentId, body),
  };
}

function parsePositiveInt(raw: string | undefined, flagName: string): number {
  const num = Number(raw);
  if (raw === undefined || !Number.isInteger(num) || num < 1) {
    throw new RangeError(`Option ${flagName} must be a positive integer.`);
  }
  return num;
}

async function readOptionalFile(filePath: string | undefined): Promise<string | undefined> {
  if (filePath === undefined || !existsSync(filePath)) {
    return undefined;
  }
  return readFile(filePath, "utf8");
}

async function loadConfig(explicitPath: string, cwd: string): Promise<BehavvyConfig> {
  return parseBehavvyConfig(await readFile(path.resolve(cwd, explicitPath), "utf8"), explicitPath);
}

/** The config for what the person at this machine decides: the language, and publishing. */
async function loadOptionalConfig(
  explicitPath: string | undefined,
  cwd: string,
): Promise<BehavvyConfig | undefined> {
  if (explicitPath !== undefined) return loadConfig(explicitPath, cwd);
  const content = await readOptionalFile(path.join(cwd, CONFIG_PATH));
  return content !== undefined ? parseBehavvyConfig(content) : undefined;
}

/** Only the files named by options: the rest comes from the base of the change (ADR-0042). */
async function loadExplicitAnalysisSettings(
  { config, gitattributes }: { config?: string | undefined; gitattributes?: string | undefined },
  cwd: string,
): Promise<AnalyzePrOptions> {
  return {
    ...(config !== undefined ? { config: await loadConfig(config, cwd) } : {}),
    ...(gitattributes !== undefined
      ? { gitattributes: await readFile(path.resolve(cwd, gitattributes), "utf8") }
      : {}),
  };
}

function parseLanguage(raw: string | undefined): BoardLanguage | undefined {
  if (raw === undefined) return undefined;
  if (raw === "ja" || raw === "en") return raw;
  throw new RangeError(`Unsupported --lang "${raw}": expected "ja" or "en".`);
}

/** The language of text for readers: `--lang`, else the config; undefined leaves the default. */
function resolveLanguage(
  raw: string | undefined,
  config: BehavvyConfig | undefined,
): BoardLanguage | undefined {
  return parseLanguage(raw) ?? config?.language;
}

function parsePublishTarget(raw: string | undefined): PublishTarget {
  if (raw === "github-pages" || raw === "actions-artifact") return raw;
  throw new RangeError(
    `Unsupported --target "${raw ?? ""}": expected "github-pages" or "actions-artifact".`,
  );
}

function parseGenerationMode(raw: string | undefined): GenerationMode {
  if (raw === undefined) return "manual";
  if (raw === "auto" || raw === "manual" || raw === "facts-only") return raw;
  throw new RangeError(`Unsupported --mode "${raw}": expected "auto", "manual", or "facts-only".`);
}

async function readBoard(cwd: string, boardPath: string | undefined): Promise<PublishableBoard> {
  if (boardPath === undefined) {
    throw new RangeError("Option --board <board.json> is required.");
  }
  return verifyPublishableBoard(JSON.parse(await readFile(path.resolve(cwd, boardPath), "utf8")));
}

export async function runCli(
  argv: ReadonlyArray<string>,
  deps: CliRuntimeDeps = {},
): Promise<number> {
  const cwd = deps.cwd ?? process.cwd();
  const stdout = deps.stdout ?? ((text: string) => process.stdout.write(`${text}\n`));
  const stderr = deps.stderr ?? ((text: string) => process.stderr.write(`${text}\n`));
  const clock = deps.clock ?? new SystemClock();
  const detectRepo = deps.detectRepo ?? defaultDetectRepo;
  const resolveScm = (): ScmClient => deps.scm ?? deps.createScm?.() ?? createLazyGitHubScm(cwd);
  const resolveIssueComments = (): IssueCommentsPort =>
    deps.createIssueComments?.() ?? new GitHubIssueComments();
  const resolveBoardStore = (outDir: string): BoardStore =>
    deps.createBoardStore?.(outDir) ?? new LocalFileBoardStore(outDir);

  const [command, ...rest] = argv;
  if (command === undefined || command === "--help" || command === "-h") {
    stdout(HELP_TEXT);
    return 0;
  }

  try {
    switch (command) {
      case "collect": {
        const { values } = parseArgs({
          args: [...rest],
          options: {
            pr: { type: "string" },
            repo: { type: "string" },
            out: { type: "string" },
          },
          allowPositionals: false,
        });
        const prNumber = parsePositiveInt(values.pr, "--pr");
        const repo = values.repo ?? detectRepo(cwd);
        if (!repo) {
          throw new RangeError("Repository slug is required. Pass `--repo owner/name`.");
        }
        const outputBaseDir = path.resolve(cwd, values.out ?? ".behavvy");
        const result = await collectPr({
          scm: resolveScm(),
          repo,
          prNumber,
          outputBaseDir,
        });
        stdout(JSON.stringify({ outputPath: result.outputPath, headSha: result.pr.headSha }));
        return 0;
      }

      case "analyze": {
        const { values, positionals } = parseArgs({
          args: [...rest],
          options: {
            config: { type: "string" },
            gitattributes: { type: "string" },
            "repo-dir": { type: "string" },
            out: { type: "string" },
          },
          allowPositionals: true,
        });
        const prPathArg = positionals[0];
        if (!prPathArg) {
          throw new RangeError("Path to pr.json is required: `behavvy analyze <pr.json>`.");
        }
        const prPath = path.resolve(cwd, prPathArg);
        const prData = PrDataSchema.parse(JSON.parse(await readFile(prPath, "utf8")));
        const repoDir =
          values["repo-dir"] !== undefined ? path.resolve(cwd, values["repo-dir"]) : cwd;
        const facts = await analyzePrDeep(prData, {
          ...(await loadExplicitAnalysisSettings(values, cwd)),
          repoDir,
        });
        const outPath =
          values.out !== undefined
            ? path.resolve(cwd, values.out)
            : path.join(path.dirname(prPath), "facts.json");
        await mkdir(path.dirname(outPath), { recursive: true });
        await writeFile(outPath, `${JSON.stringify(facts, null, 2)}\n`, "utf8");
        stdout(JSON.stringify({ outputPath: outPath, stats: facts.stats }));
        return 0;
      }

      case "validate": {
        const { values, positionals } = parseArgs({
          args: [...rest],
          options: {
            facts: { type: "string" },
          },
          allowPositionals: true,
        });
        const narrativePathArg = positionals[0];
        if (!narrativePathArg || !values.facts) {
          throw new RangeError(
            "Both <narrative.json> and --facts <facts.json> are required: `behavvy validate <narrative.json> --facts <facts.json>`.",
          );
        }
        const facts = FactsSchema.parse(
          JSON.parse(await readFile(path.resolve(cwd, values.facts), "utf8")),
        );
        const rawNarrative: unknown = JSON.parse(
          await readFile(path.resolve(cwd, narrativePathArg), "utf8"),
        );
        const result = validateNarrative(rawNarrative, facts);
        if (!result.ok) {
          stderr(JSON.stringify({ ok: false, issues: result.issues }, null, 2));
          return 1;
        }
        stdout(JSON.stringify({ ok: true }));
        return 0;
      }

      case "render": {
        const { values } = parseArgs({
          args: [...rest],
          options: {
            facts: { type: "string" },
            narrative: { type: "string" },
            out: { type: "string" },
            lang: { type: "string" },
            mode: { type: "string" },
            generator: { type: "string" },
            model: { type: "string" },
            config: { type: "string" },
          },
          allowPositionals: false,
        });
        if (!values.facts) {
          throw new RangeError("Option --facts <facts.json> is required.");
        }
        const mode = parseGenerationMode(values.mode);
        if (mode === "facts-only" && values.narrative !== undefined) {
          throw new RangeError("Option --narrative cannot be combined with --mode facts-only.");
        }
        const facts = FactsSchema.parse(
          JSON.parse(await readFile(path.resolve(cwd, values.facts), "utf8")),
        );
        let validatedNarrative: Narrative | null = null;
        if (values.narrative !== undefined && !facts.stats.truncated) {
          const rawNarrative: unknown = JSON.parse(
            await readFile(path.resolve(cwd, values.narrative), "utf8"),
          );
          const checked = validateNarrative(rawNarrative, facts);
          if (!checked.ok) {
            stderr(JSON.stringify({ ok: false, issues: checked.issues }, null, 2));
            return 1;
          }
          validatedNarrative = checked.value;
        }

        const outDir = path.resolve(cwd, values.out ?? ".behavvy");
        const config = await loadOptionalConfig(values.config, cwd);
        const language = resolveLanguage(values.lang, config);
        const generator = values.generator?.trim() || "behavvy-cli";
        const model = values.model?.trim();
        const saved = await renderAndSaveBoard({
          facts,
          narrative: validatedNarrative,
          clock,
          generation: {
            mode,
            generator,
            ...(model ? { model } : {}),
          },
          store: resolveBoardStore(outDir),
          ...(language !== undefined ? { language } : {}),
        });
        stdout(
          JSON.stringify({
            boardPath: saved.boardPath,
            htmlPath: saved.htmlPath,
            degraded: saved.board.degraded,
          }),
        );
        return 0;
      }

      case "publish": {
        const { values } = parseArgs({
          args: [...rest],
          options: {
            board: { type: "string" },
            target: { type: "string" },
            "site-dir": { type: "string" },
            "base-url": { type: "string" },
            push: { type: "boolean" },
            remote: { type: "string" },
            branch: { type: "string" },
            lang: { type: "string" },
            config: { type: "string" },
          },
          allowPositionals: false,
        });
        const board = await readBoard(cwd, values.board);
        const config = await loadOptionalConfig(values.config, cwd);
        const language = resolveLanguage(values.lang, config);
        const target = parsePublishTarget(values.target);
        const siteDir = values["site-dir"];
        const baseUrl = values["base-url"];
        const { push, remote, branch } = values;
        if (target === "actions-artifact") {
          for (const name of ["site-dir", "base-url", "branch"] as const) {
            if (values[name] !== undefined) {
              throw new RangeError(`Option --${name} is only for --target github-pages.`);
            }
          }
        }
        // Every target renders again from the validated board.json, so the published HTML never
        // depends on files the generating job (where the AI ran) could have left behind.
        if (push === true) {
          if (siteDir !== undefined) {
            throw new RangeError("Option --push cannot be combined with --site-dir.");
          }
          const result = await publishBoard({
            board,
            target,
            repoDir: cwd,
            scm: resolveScm(),
            clock,
            ...(config !== undefined ? { config } : {}),
            ...(language !== undefined ? { language } : {}),
            ...(remote !== undefined ? { remote } : {}),
            ...(branch !== undefined ? { branch } : {}),
            ...(baseUrl !== undefined ? { baseUrl } : {}),
            ...(deps.sleep !== undefined ? { sleep: deps.sleep } : {}),
          });
          if (!result.ok) {
            const next =
              result.code === "WORKFLOW_NEEDED"
                ? ` Look at it with \`behavvy place-workflow --repo ${board.facts.change.repo} --target ${target}\`, then publish again.`
                : "";
            throw new Error(`${explainRefusal(result)}${next}`);
          }
          const { ok: _ok, ...published } = result;
          stdout(JSON.stringify(published));
          return 0;
        }
        if (target === "actions-artifact") {
          throw new RangeError("Option --push is required for --target actions-artifact.");
        }
        if (siteDir === undefined) {
          throw new RangeError(
            "Option --push or --site-dir <dir> is required for --target github-pages.",
          );
        }
        const published = await publishToGitHubPages({
          board,
          ...(language !== undefined ? { language } : {}),
          siteDir: path.resolve(cwd, siteDir),
          baseUrl: baseUrl ?? defaultGitHubPagesUrl(board.facts.change.repo),
        });
        stdout(JSON.stringify(published));
        return 0;
      }

      case "place-workflow": {
        const { values } = parseArgs({
          args: [...rest],
          options: {
            accept: { type: "string" },
            repo: { type: "string" },
            target: { type: "string" },
            remote: { type: "string" },
            config: { type: "string" },
          },
          allowPositionals: false,
        });
        const repo = values.repo ?? detectRepo(cwd);
        if (!repo) {
          throw new RangeError("Repository slug is required. Pass `--repo owner/name`.");
        }
        const config = await loadOptionalConfig(values.config, cwd);
        const place = (acknowledged?: string) =>
          placeBoardWorkflow({
            repo,
            repoDir: cwd,
            scm: resolveScm(),
            ...(config !== undefined ? { config } : {}),
            ...(values.target !== undefined ? { target: parsePublishTarget(values.target) } : {}),
            ...(values.remote !== undefined ? { remote: values.remote } : {}),
            ...(acknowledged !== undefined ? { acknowledged } : {}),
          });
        const shown = await place();
        if (shown.ok || shown.workflow === undefined) {
          throw new Error(shown.ok ? "The workflow was placed unseen." : explainRefusal(shown));
        }
        const { content } = shown.workflow;
        const digest = createHash("sha256").update(content).digest("hex");
        if (values.accept === digest) {
          const placed = await place(content);
          if (!placed.ok) throw new Error(explainRefusal(placed));
          const { ok: _ok, ...result } = placed;
          stdout(JSON.stringify(result));
          return 0;
        }
        stdout(content);
        stderr(
          `${shown.message}\nTo agree to the content above, run the same command with \`--accept ${digest}\`.`,
        );
        return values.accept === undefined ? 0 : 1;
      }

      case "comment": {
        const { values } = parseArgs({
          args: [...rest],
          options: {
            board: { type: "string" },
            "board-url": { type: "string" },
            "artifact-url": { type: "string" },
            author: { type: "string" },
            lang: { type: "string" },
            config: { type: "string" },
          },
          allowPositionals: false,
        });
        const board = await readBoard(cwd, values.board);
        const config = await loadOptionalConfig(values.config, cwd);
        const language = resolveLanguage(values.lang, config);
        const body = buildStickyComment(board, {
          ...(values["board-url"] !== undefined ? { boardUrl: values["board-url"] } : {}),
          ...(values["artifact-url"] !== undefined ? { artifactUrl: values["artifact-url"] } : {}),
          ...(language !== undefined ? { language } : {}),
        });
        const moved = await refuseMovedHead(resolveScm(), board);
        if (moved !== undefined) throw new Error(moved.message);
        const comments = resolveIssueComments();
        const { change } = board.facts;
        const result = await upsertStickyComment(
          comments,
          { repo: change.repo, prNumber: change.pullRequest.number },
          body,
          values.author !== undefined ? { author: values.author } : {},
        );
        stdout(JSON.stringify(result));
        return 0;
      }

      case "mcp": {
        const { values } = parseArgs({
          args: [...rest],
          options: {
            transport: { type: "string" },
            port: { type: "string" },
            repo: { type: "string" },
            out: { type: "string" },
            lang: { type: "string" },
            config: { type: "string" },
            gitattributes: { type: "string" },
          },
          allowPositionals: false,
        });
        const transport = values.transport ?? "stdio";
        const outDir = path.resolve(cwd, values.out ?? ".behavvy");
        const config = await loadOptionalConfig(values.config, cwd);
        const language = parseLanguage(values.lang);
        const defaultRepo = values.repo ?? detectRepo(cwd);
        const mcpDeps = {
          scm: resolveScm(),
          boardStore: resolveBoardStore(outDir),
          clock,
          repoDir: cwd,
          // Credentials are resolved on the first publish, so a server that never publishes
          // starts without a GitHub token.
          publish: {
            repoDir: cwd,
            comments: createLazyIssueComments(resolveIssueComments),
            ...(deps.sleep !== undefined ? { sleep: deps.sleep } : {}),
          },
          ...(defaultRepo !== undefined ? { defaultRepo } : {}),
          ...(config !== undefined ? { config } : {}),
          analysis: await loadExplicitAnalysisSettings(values, cwd),
          ...(language !== undefined ? { language } : {}),
        };

        if (transport === "stdio") {
          await startStdioMcpServer(mcpDeps);
          return 0;
        }
        if (transport === "http") {
          const port = values.port !== undefined ? parsePositiveInt(values.port, "--port") : 3100;
          const started = await startHttpMcpServer(mcpDeps, { port });
          stderr(`Behavvy MCP server listening at ${started.url}`);
          return 0;
        }
        throw new RangeError(`Unsupported --transport "${transport}": expected "stdio" or "http".`);
      }

      case "hook": {
        const { positionals } = parseArgs({ args: [...rest], options: {}, allowPositionals: true });
        if (positionals.length !== 1 || positionals[0] !== "pr-create") {
          throw new RangeError("The hook to run is required: `behavvy hook pr-create`.");
        }
        let stdin: string;
        try {
          stdin = deps.readStdin?.() ?? readFileSync(0, "utf8");
        } catch {
          // A hook that cannot tell what ran has nothing to say, and must not look like a failure.
          return 0;
        }
        const projectDir = (deps.env ?? process.env).CLAUDE_PROJECT_DIR;
        const finished = readPostToolUse(stdin, projectDir, cwd);
        const context =
          finished !== undefined ? suggestBoard(finished, deps.runProgram) : undefined;
        if (context !== undefined) stdout(postToolUseContext(context));
        return 0;
      }

      default:
        stderr(`Unknown command: ${command}\n\n${HELP_TEXT}`);
        return 1;
    }
  } catch (error) {
    stderr(error instanceof Error ? error.message : String(error));
    return 1;
  }
}
