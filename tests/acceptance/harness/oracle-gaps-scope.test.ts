import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = path.join(process.cwd(), "scripts", "gaps-affected.mjs");

let repo: string;

function git(...args: string[]): void {
  execFileSync("git", ["-c", "user.name=gaps", "-c", "user.email=gaps@example.com", ...args], {
    cwd: repo,
    stdio: "ignore",
  });
}

function write(file: string, content: string): void {
  mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
  writeFileSync(path.join(repo, file), content);
}

function writeManifests(version: string, vitest: string): void {
  const devDependencies = { vitest };
  write("package.json", JSON.stringify({ name: "a", version, devDependencies }));
  const packages = {
    "": { name: "a", version, devDependencies },
    "node_modules/vitest": { version: vitest },
  };
  write("package-lock.json", JSON.stringify({ name: "a", version, packages }));
}

function commitAll(): void {
  git("add", "-A");
  git("commit", "-q", "-m", "change");
}

function run(base = "HEAD^1"): { status: number | null; out: string; err: string } {
  const result = spawnSync(process.execPath, [SCRIPT, base], { cwd: repo, encoding: "utf8" });
  return { status: result.status, out: result.stdout.trim(), err: result.stderr };
}

beforeEach(() => {
  repo = mkdtempSync(path.join(os.tmpdir(), "behavvy-gaps-affected-"));
  git("init", "-q");
  write("oracles/a.oracle.test.ts", 'x({ owns: ["src/owned.ts", "src/part.ts#only"] });\n');
  for (const file of ["src/owned.ts", "src/part.ts", "src/free.ts"]) write(file, "one\n");
  writeManifests("1.0.0", "5.0.0");
  commitAll();
});

afterEach(() => rmSync(repo, { recursive: true, force: true }));

describe("oracle-gaps on a pull request", () => {
  it.each([
    "src/owned.ts",
    "src/part.ts",
    "oracles/model.ts",
    "oracles/mutants/a.json",
    "oracles/日本語.ts",
    "scripts/run-gaps.mjs",
    "scripts/owned-sources.mjs",
    "scripts/gap-shards.mjs",
    "vitest.oracle.config.ts",
    "tsconfig.json",
    ".github/workflows/oracle-gaps.yml",
  ])("runs when %s changes, whatever else changes with it", (file) => {
    write(file, "two\n");
    write("README.md", "two\n");
    commitAll();
    expect(run()).toMatchObject({ status: 0, out: "affected=true" });
  });

  it.each([
    "src/free.ts",
    "src/owned.ts.md",
    "docs/adr/0001.md",
    "tests/acceptance/a.test.ts",
    "tests/support/world.ts",
    "scripts/other.mjs",
  ])("does not run when only %s changes", (file) => {
    write(file, "two\n");
    commitAll();
    expect(run()).toMatchObject({ status: 0, out: "affected=false" });
  });

  it("runs when a test helper changes that an oracle imports", () => {
    write("oracles/model.ts", 'import { world } from "../tests/support/world.js";\n');
    commitAll();
    write("tests/support/world.ts", "two\n");
    commitAll();
    expect(run()).toMatchObject({ status: 0, out: "affected=true" });
  });

  it("does not run when a release changes only the version of the package", () => {
    writeManifests("1.0.1", "5.0.0");
    commitAll();
    expect(run()).toMatchObject({ status: 0, out: "affected=false" });
  });

  it.each(["package.json", "package-lock.json"])(
    "runs when the version of a dependency changes in %s, even in a release",
    (file) => {
      writeManifests("1.0.1", "5.0.1");
      git("add", file);
      git("commit", "-q", "-m", "change");
      expect(run()).toMatchObject({ status: 0, out: "affected=true" });
    },
  );

  it("fails instead of skipping the check when a manifest cannot be read", () => {
    write("package.json", "not json");
    commitAll();
    const result = run();
    expect(result.status).not.toBe(0);
    expect(result.out).toBe("");
  });

  it("runs when an owned file is renamed away", () => {
    git("mv", "src/owned.ts", "src/moved.ts");
    commitAll();
    expect(run()).toMatchObject({ status: 0, out: "affected=true" });
  });

  it("fails instead of skipping the check when the base is unknown", () => {
    const result = run("no-such-ref");
    expect(result.status).not.toBe(0);
    expect(result.out).toBe("");
  });

  it("fails instead of skipping the check when an oracle declares no literal owned file", () => {
    write("oracles/b.oracle.test.ts", "x({ owns: OWNED });\n");
    commitAll();
    const result = run();
    expect(result.status).not.toBe(0);
    expect(result.out).toBe("");
    expect(result.err).toContain("b.oracle.test.ts");
  });
});
