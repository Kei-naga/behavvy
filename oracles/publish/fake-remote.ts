/**
 * A GitHub remote held in memory, and the git commands that Behavvy publishes with. Worktrees are
 * real directories, since production writes the published files there itself.
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { GitRunner } from "../../src/core/index.js";

export type Files = Readonly<Record<string, string>>;

interface Tip {
  commit: string;
  files: Files;
}

interface Worktree {
  /** The commit the next one builds on; undefined on an orphan branch. */
  head?: Tip | undefined;
  fetched?: Tip | undefined;
  index: Files;
}

/** The only directory where git finds the clone. */
export const CLONE = "clone";

// What an orphan branch must not carry into the published tree.
const SOURCE: Tip = { commit: "source", files: { "src/app.ts": "export {};\n" } };

function readFiles(dir: string): Files {
  return Object.fromEntries(
    readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => {
        const file = path.join(entry.parentPath, entry.name);
        return [path.relative(dir, file).replaceAll("\\", "/"), readFileSync(file, "utf8")];
      }),
  );
}

function writeFiles(dir: string, files: Files): void {
  for (const [name, text] of Object.entries(files)) {
    const file = path.join(dir, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, text, "utf8");
  }
}

const sameFiles = (a: Files, b: Files): boolean => {
  const names = Object.keys(a);
  return names.length === Object.keys(b).length && names.every((name) => a[name] === b[name]);
};

export class FakeRemote {
  /** The branch of every push that Behavvy made and the remote accepted, with its commit. */
  readonly pushes: Array<{ branch: string; commit: string }> = [];
  private readonly tips = new Map<string, Tip>();
  private commits = 0;
  private rival: ((branch: string) => void) | undefined;

  constructor(private readonly url: string) {}

  files(branch: string): Files | undefined {
    return this.tips.get(branch)?.files;
  }

  /** A teammate's push, which starts the branch when it is missing. */
  write(branch: string, change: (files: Files) => Files): void {
    this.tips.set(branch, { commit: this.nextCommit(), files: change(this.files(branch) ?? {}) });
  }

  /** Runs `rival` just before the next push arrives, which makes that push lose. */
  race(rival: (branch: string) => void): void {
    this.rival = rival;
  }

  /** Forgets a race that no push started. */
  calm(): void {
    this.rival = undefined;
  }

  /** The commit at the end of `branch`. */
  tip(branch: string): string | undefined {
    return this.tips.get(branch)?.commit;
  }

  /** git in the clone at `CLONE`, with the URL of each of its remotes. */
  git(remotes: Readonly<Record<string, string>>): GitRunner {
    const worktrees = new Map<string, Worktree>();
    return async (args, cwd) => this.run(args, cwd, remotes, worktrees);
  }

  private nextCommit(): string {
    this.commits += 1;
    return this.commits.toString(16).padStart(40, "0");
  }

  private run(
    args: ReadonlyArray<string>,
    cwd: string,
    remotes: Readonly<Record<string, string>>,
    worktrees: Map<string, Worktree>,
  ): string {
    const [command, ...rest] = args;
    const last = rest.at(-1) ?? "";
    if (["config", "ls-remote", "worktree"].includes(command ?? "") && cwd !== CLONE) {
      throw new Error(`git ${command}: not a clone: ${cwd}`);
    }
    if (command === "config") {
      const url = Object.entries(remotes).find(([name]) => last === `remote.${name}.url`)?.[1];
      if (url === undefined) throw new Error("git config: the key is unset");
      return `${url}\n`;
    }
    if (command === "ls-remote" || command === "fetch" || command === "push") {
      const name = rest.at(-2) ?? "";
      if (remotes[name] !== this.url) throw new Error(`git ${command}: ${name} is another remote`);
    }
    if (command === "ls-remote") {
      const tip = this.tips.get(last.replace("refs/heads/", ""));
      return tip === undefined ? "" : `${tip.commit}\t${last}\n`;
    }
    if (command === "branch") return "";
    if (command === "worktree") {
      if (rest[0] === "add") worktrees.set(last, { head: SOURCE, index: SOURCE.files });
      return "";
    }
    const tree = worktrees.get(cwd);
    if (tree === undefined) throw new Error(`git ${args.join(" ")}: not a worktree: ${cwd}`);
    const reset = (tip: Tip | undefined): string => {
      if (tip === undefined) throw new Error("git checkout: nothing was fetched");
      for (const name of Object.keys(tree.index)) rmSync(path.join(cwd, name), { force: true });
      writeFiles(cwd, tip.files);
      tree.head = tip;
      tree.index = tip.files;
      return "";
    };
    switch (command) {
      case "fetch":
        tree.fetched = this.tips.get(last.replace("refs/heads/", ""));
        return "";
      case "checkout":
        if (rest[0] === "--orphan") {
          tree.head = undefined;
          return "";
        }
        return reset(last === "FETCH_HEAD" ? tree.fetched : SOURCE);
      case "rm":
        tree.index = {};
        return "";
      case "clean":
        for (const name of Object.keys(readFiles(cwd))) {
          if (tree.index[name] === undefined) rmSync(path.join(cwd, name));
        }
        return "";
      case "add":
        tree.index = readFiles(cwd);
        return "";
      case "status":
        return sameFiles(tree.index, tree.head?.files ?? {}) ? "" : " M files\n";
      case "commit":
        if (last === "") throw new Error("git commit: aborting due to empty commit message");
        tree.head = { commit: this.nextCommit(), files: tree.index };
        return "";
      case "rev-parse":
        return `${(last === "FETCH_HEAD" ? tree.fetched : tree.head)?.commit}\n`;
      case "push":
        return this.push(last.replace("HEAD:refs/heads/", ""), tree);
      default:
        throw new Error(`The fake remote does not know git ${args.join(" ")}.`);
    }
  }

  private push(branch: string, tree: Worktree): string {
    const rival = this.rival;
    this.rival = undefined;
    if (rival !== undefined) {
      rival(branch);
      throw new Error("git push: rejected, fetch first");
    }
    if (tree.head === undefined) throw new Error("git push: nothing to push");
    this.tips.set(branch, tree.head);
    this.pushes.push({ branch, commit: tree.head.commit });
    return "";
  }
}
