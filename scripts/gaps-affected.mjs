// Prints whether the changes since a base commit can change the result of oracle-gaps, as a GitHub
// Actions output. Any failure exits non-zero, so an undecided pull request never skips the check.
//   node scripts/gaps-affected.mjs <base>
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { discoverOwnedSources } from "./owned-sources.mjs";

const FILES = [
  "scripts/run-gaps.mjs",
  "scripts/owned-sources.mjs",
  "scripts/gap-shards.mjs",
  "vitest.oracle.config.ts",
  "tsconfig.json",
  ".github/workflows/oracle-gaps.yml",
];
// A release changes only the version in these, and no oracle reads it.
const MANIFESTS = ["package.json", "package-lock.json"];

const base = process.argv[2];
if (!base) throw new Error("usage: node scripts/gaps-affected.mjs <base>");

const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

function withoutOwnVersion(text) {
  const manifest = JSON.parse(text);
  delete manifest.version;
  delete manifest.packages?.[""]?.version;
  return JSON.stringify(manifest);
}

const changesMoreThanVersion = (file) =>
  withoutOwnVersion(git("show", `${base}:${file}`)) !==
  withoutOwnVersion(git("show", `HEAD:${file}`));

const oraclesImportTests = readdirSync("oracles", { recursive: true })
  .filter((file) => file.endsWith(".ts"))
  .some((file) => /["'`](?:\.\.\/)+tests\//.test(readFileSync(path.join("oracles", file), "utf8")));

const directories = oraclesImportTests ? ["oracles/", "tests/"] : ["oracles/"];
const relevant = new Set([...FILES, ...discoverOwnedSources(path.resolve("oracles"))]);
const affecting = git("diff", "--name-only", "--no-renames", "-z", base, "HEAD")
  .split("\0")
  .filter(
    (file) =>
      relevant.has(file) ||
      directories.some((dir) => file.startsWith(dir)) ||
      (MANIFESTS.includes(file) && changesMoreThanVersion(file)),
  );

console.error(
  affecting.length === 0
    ? "oracle-gaps is not needed: no oracle, owned source, or gap check setting changed."
    : `oracle-gaps is needed for:\n  ${affecting.join("\n  ")}`,
);
console.log(`affected=${affecting.length > 0}`);
