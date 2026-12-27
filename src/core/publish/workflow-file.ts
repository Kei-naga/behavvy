import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { type BoardWorkflow, WORKFLOW_PATH } from "./board-workflow.js";

export const PLACE_MESSAGE = "Place the workflow that makes boards Artifacts";

/** The workflow in a checkout of the boards branch, or undefined when it has none. */
export async function readWorkflow(dir: string): Promise<string | undefined> {
  try {
    return await readFile(path.join(dir, WORKFLOW_PATH), "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return undefined;
    throw error;
  }
}

export async function writeWorkflow(dir: string, { content }: BoardWorkflow): Promise<undefined> {
  const file = path.join(dir, WORKFLOW_PATH);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content, "utf8");
}

/** GitHub refuses a pushed workflow from a login without the scope for it. */
export function explainWorkflowScope(error: unknown): never {
  if (
    error instanceof Error &&
    /without [`']?workflows?[`']? (?:scope|permission)/.test(error.message)
  ) {
    throw new Error(
      "GitHub refused the workflow because the login git pushes with has no `workflow` scope. When git uses the login of the GitHub CLI, the user can add it with `gh auth refresh -s workflow`.",
      { cause: error },
    );
  }
  throw error;
}
