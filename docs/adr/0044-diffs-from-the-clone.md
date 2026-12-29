# ADR-0044: Read diffs from git in the local clone and use the merge base as the base

- Status: Accepted
- Date: 2026-12-26
- Updates the meaning of base SHA in ADR-0040, how ADR-0041 handles the base moving, and where ADR-0042 reads settings from

## Context

Behavvy read PR diffs from the GitHub API and the file contents before and after the change from local git. This caused two problems.

- GitHub omits diffs for large files and returns at most 3,000 files and 250 commits. For omitted files, Behavvy could not detect disabled tests or secrets, and could not show that it was unable to do so (#158).
- Although GitHub's diff compares against the merge base, Behavvy read the contents before the change from the tip of the base branch. It falsely reported that the PR had deleted exports added to the base branch after branching.

## Decision

- **Read diffs, the file list, commits, and base settings from git in the local clone.** Read only the PR's title, body, author, URL, and head and base commits from the GitHub API.
- **Set the change's base SHA to the merge base of the base branch and head.** The diff, the contents before the change, the settings, the change identifier, and the board all point to the same commit.
- **If a commit is not available locally, fetch it from `origin`.** Do not change branches, tags, or the working tree.
- **In the following cases, stop and show how to fix the problem instead of falling back to GitHub's diff.**
  - Behavvy is not running in a clone of the target repository.
  - A commit cannot be fetched.
  - The clone is shallow and the merge base cannot be found.
- **Pin the diff format with options so it does not depend on the user's git configuration.** Do not run external diff tools or textconv.
- **Alternatives not taken**
  - Keeping GitHub's diff and showing omitted files as "Not judged". That would skip checking files whose contents are available locally, and would need changes whenever GitHub changes its limits.
  - Falling back to GitHub's diff when there is no clone. Even for the same PR, the result would change depending on where you run it.
  - Keeping base SHA as the tip of the base branch and using the merge base only when comparing. That would give a single change two bases and make the same mix-up as the false report above likely.

## Consequences

- You cannot make a board for a PR in a repository you have not cloned.
- For private repositories, git must be able to fetch from `origin`, separately from your `gh` login.
- The change identifier does not change just because the base branch moves forward.
- Changes made later to `.behavvy.yml` on the base branch do not take effect until the PR brings them in.
