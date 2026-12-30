import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = pathToFileURL(path.join(process.cwd(), "scripts", "gap-shards.mjs")).href;

let root: string;

function write(file: string, content: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), content);
}

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), "behavvy-gap-shards-"));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("the shards of a full oracle-gaps run", () => {
  const SIZES = { "src/a.ts": 90, "src/b.ts": 50, "src/c.ts": 40, "src/d.ts": 10, "src/e.ts": 0 };
  const sources = Object.keys(SIZES);

  const shards = async (total: number, given = sources): Promise<Array<Array<string>>> => {
    const { shardOf } = await import(SCRIPT);
    return Array.from({ length: total }, (_, i) => shardOf(given, `${i + 1}/${total}`, root));
  };

  beforeEach(() => {
    for (const [file, size] of Object.entries(SIZES)) write(file, "x".repeat(size));
  });

  it.each([1, 2, 3, 5])("give every source to exactly one of %i shards", async (total) => {
    expect((await shards(total)).flat().sort()).toEqual(sources);
  });

  it("are the same whatever order the sources come in", async () => {
    expect(await shards(3, [...sources].reverse())).toEqual(await shards(3));
  });

  it("keep the largest shard small", async () => {
    const size = (shard: Array<string>) =>
      shard.reduce((sum, file) => sum + SIZES[file as keyof typeof SIZES], 0);
    expect((await shards(2)).map(size)).toEqual([100, 90]);
  });

  it("are never empty, since an empty shard would pass without checking anything", async () => {
    await expect(shards(6)).rejects.toThrow("5 owned sources");
  });

  it.each(["0/3", "4/3", "1", "1/0", "a/b", "1/3/5", ""])("refuse %j", async (shard) => {
    const { shardOf } = await import(SCRIPT);
    expect(() => shardOf(sources, shard, root)).toThrow("--shard");
  });
});

describe("the authored mutants of a shard", () => {
  const A = { id: "a1", source: "src/a.ts" };
  const B = { id: "b1", source: "src/b.ts" };
  const C = { id: "c1", source: "src/c.ts" };

  beforeEach(() => {
    write("mutants/one.json", JSON.stringify([A, B]));
    write("mutants/two.json", JSON.stringify(C));
    write("mutants/README.md", "not mutants");
  });

  const sources = ["src/a.ts", "src/b.ts", "src/c.ts", "src/d.ts"];

  it("are those of its sources", async () => {
    const { mutantsOf } = await import(SCRIPT);
    const ofShard = (shard: Array<string>) => mutantsOf(shard, sources, path.join(root, "mutants"));
    expect(ofShard(["src/a.ts", "src/c.ts"])).toEqual([A, C]);
    expect(ofShard(["src/d.ts"])).toEqual([]);
  });

  it("refuse a mutant that no shard would run", async () => {
    const { mutantsOf } = await import(SCRIPT);
    expect(() =>
      mutantsOf(["src/a.ts"], ["src/a.ts", "src/b.ts"], path.join(root, "mutants")),
    ).toThrow("c1");
  });
});
