/**
 * The part of `node:fs/promises` that publishing uses, held in memory. The oracle runs once for each
 * mutant and opens hundreds of worktrees each time, and on a real disk most of that time is waiting
 * for files. The tests beside the sources and in `tests/acceptance/` publish through real ones.
 */
import path from "node:path";

const files = new Map<string, string>();
const directories = new Set<string>();
let made = 0;

const inside = (dir: string) => {
  const prefix = path.join(path.resolve(dir), path.sep);
  return (name: string): boolean => name.startsWith(prefix);
};

const missing = (call: string, name: string): Error =>
  Object.assign(new Error(`ENOENT: no such file or directory, ${call} '${name}'`), {
    code: "ENOENT",
  });

/** The files under `dir`, by their path from there with forward slashes. */
export const readTree = (dir: string): Record<string, string> =>
  Object.fromEntries(
    [...files]
      .filter(([name]) => inside(dir)(name))
      .map(([name, text]) => [path.relative(dir, name).replaceAll("\\", "/"), text]),
  );

export async function mkdtemp(prefix: string): Promise<string> {
  made += 1;
  const dir = path.resolve(`${prefix}${made}`);
  directories.add(dir);
  return dir;
}

export async function mkdir(
  dir: string,
  { recursive = false }: { recursive?: boolean } = {},
): Promise<void> {
  if (!recursive) throw new Error("The files in memory only know a recursive mkdir.");
  for (let at = path.resolve(dir); !directories.has(at); at = path.dirname(at)) {
    if (at === path.dirname(at)) return;
    directories.add(at);
  }
}

export async function writeFile(file: string, text: string): Promise<void> {
  const name = path.resolve(file);
  if (!directories.has(path.dirname(name))) throw missing("open", name);
  files.set(name, text);
}

export async function readFile(file: string): Promise<string> {
  const name = path.resolve(file);
  const text = files.get(name);
  if (text === undefined) throw missing("open", name);
  return text;
}

export async function rm(
  target: string,
  { recursive = false, force = false }: { recursive?: boolean; force?: boolean } = {},
): Promise<void> {
  const name = path.resolve(target);
  if (directories.has(name)) {
    if (!recursive) throw new Error(`EISDIR: is a directory, rm '${name}'`);
    for (const held of [files, directories]) {
      for (const other of [...held.keys()].filter(inside(name))) held.delete(other);
    }
    directories.delete(name);
  } else if (!files.delete(name) && !force) {
    throw missing("rm", name);
  }
}
