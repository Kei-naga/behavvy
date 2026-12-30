// Splits a full oracle-gaps run into shards that together check everything the full run checks.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

// Every job works out the same split on its own, so the split depends only on the checked-out files.
// The size of a file stands in for its cost.
export function shardOf(sources, shard, root) {
  const [index, total] = /^[1-9]\d*\/[1-9]\d*$/.test(shard) ? shard.split("/").map(Number) : [];
  if (index === undefined || index > total) {
    throw new Error(`--shard must be <index>/<total>, such as 1/3, not "${shard}"`);
  }
  if (total > sources.length) {
    throw new Error(`--shard ${shard} would leave a shard empty: ${sources.length} owned sources`);
  }
  const shards = Array.from({ length: total }, () => ({ cost: 0, sources: [] }));
  const costs = sources
    .map((source) => ({ source, cost: statSync(path.join(root, source)).size + 1 }))
    .sort((a, b) => b.cost - a.cost || (a.source < b.source ? -1 : 1));
  for (const { source, cost } of costs) {
    const lightest = shards.reduce((a, b) => (b.cost < a.cost ? b : a));
    lightest.cost += cost;
    lightest.sources.push(source);
  }
  return shards[index - 1].sources.sort();
}

export function mutantsOf(shard, sources, directory) {
  const mutants = readdirSync(directory)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .flatMap((name) => JSON.parse(readFileSync(path.join(directory, name), "utf8")));
  const stray = mutants.find((mutant) => !sources.includes(mutant.source));
  if (stray) {
    throw new Error(
      `No shard would run authored mutant ${stray.id}: no oracle owns ${stray.source}`,
    );
  }
  return mutants.filter((mutant) => shard.includes(mutant.source));
}
