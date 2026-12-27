import type { BehavvyConfig } from "../analyze/index.js";
import type { ScmClient } from "../ports/index.js";

export interface PagesRefusal {
  code: "REPOSITORY_NOT_PUBLIC" | "VISIBILITY_UNKNOWN";
  message: string;
}

const HOW_TO_CHOOSE =
  "Nothing was published. The people responsible for the repository choose where its boards go with `publish.target` in its Behavvy config (.behavvy.yml by default). `actions-artifact` shows them only to people who can read the repository. `github-pages` depends on the plan when the repository is private: Free has no Pages, on Pro and Team anyone can see them, and on Enterprise Cloud the site's visibility setting decides.";

/**
 * Why the boards of `repo` must not go to GitHub Pages, or undefined when they may (ADR-0030).
 * Call it before the first write: a pushed board stays in the branch history.
 */
export async function refusePrivatePages(
  scm: Pick<ScmClient, "isPublicRepository">,
  repo: string,
  config: BehavvyConfig | undefined,
): Promise<PagesRefusal | undefined> {
  if (config?.publish?.target === "github-pages") return undefined;
  try {
    if (await scm.isPublicRepository(repo)) return undefined;
  } catch (error) {
    return {
      code: "VISIBILITY_UNKNOWN",
      message: `Could not check whether ${repo} is public (${String(error)}), and GitHub Pages may show its boards to anyone. ${HOW_TO_CHOOSE}`,
    };
  }
  return {
    code: "REPOSITORY_NOT_PUBLIC",
    message: `${repo} is not public, but GitHub Pages may show its boards to anyone. ${HOW_TO_CHOOSE}`,
  };
}
