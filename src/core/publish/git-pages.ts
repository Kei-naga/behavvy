import { parseRepoSlug } from "../ports/index.js";
import { type GitRunner, pushToBranch, runGit } from "./git-branch.js";
import {
  type GitHubPagesInput,
  type PublishedBoard,
  publishToGitHubPages,
  verifyPublishableBoard,
} from "./targets.js";

export interface PushToGitHubPagesInput extends Omit<GitHubPagesInput, "siteDir" | "baseUrl"> {
  /** A clone of the repository whose remote receives the Pages branch. */
  repoDir: string;
  baseUrl?: string;
  remote?: string;
  branch?: string;
  git?: GitRunner;
}

export interface PushedBoard extends PublishedBoard {
  /** The Pages commit, or undefined when the branch already held this board. */
  commit?: string;
}

/** The default Pages URL of a repository: `https://<owner>.github.io/<name>/`. */
export function defaultGitHubPagesUrl(repo: string): string {
  const { owner, name } = parseRepoSlug(repo);
  return `https://${owner.toLowerCase()}.github.io/${name}/`;
}

/** Pushes the board to the branch that GitHub Pages serves. */
export async function pushToGitHubPages(input: PushToGitHubPagesInput): Promise<PushedBoard> {
  const { repo, headSha, pullRequest } = verifyPublishableBoard(input.board).facts.change;
  const baseUrl = input.baseUrl ?? defaultGitHubPagesUrl(repo);
  let published: PublishedBoard | undefined;
  const { commit } = await pushToBranch({
    repoDir: input.repoDir,
    remote: input.remote ?? "origin",
    branch: input.branch ?? "gh-pages",
    git: input.git ?? runGit,
    message: `Publish the board of #${pullRequest.number} at ${headSha}`,
    edit: async (siteDir) => {
      published = await publishToGitHubPages({ ...input, siteDir, baseUrl });
      return undefined;
    },
  });
  if (published === undefined) throw new Error("The board was never laid out.");
  return { ...published, ...(commit !== undefined ? { commit } : {}) };
}
