# ADR-0041: Start making a board in one call and target the same change to the end

- Status: Accepted
- Date: 2026-12-26
- Updates how ADR-0008 splits the tools, and updates ADR-0024's tool arguments and the steps the hook gives

## Context

When making a board, the AI called `get_pr_facts` for every page, then called `get_board_schema`, and finally called `render_board`. This caused two problems.

- Every tool took only a PR number and fetched the PR again on each call. If someone pushed midway, it saved descriptions written from the old diff as the board for the new change. Fetching and analysis also ran again on every call.
- Each page returned the same summary and risks, and truncated each file's diff partway through. There was no way to read past the cutoff.

## Decision

- **Use four tools: `start_board`, `read_changes`, `render_board`, and `publish_board`.**
  - `start_board` returns everything needed to start writing (summary, risks, files and diffs, writing instructions, and schema) in a single call.
  - `read_changes` returns only the diffs and file list that did not fit in `start_board`.
  - Do not keep the old tool names. Clients fetch the tool list on every connection, so no user remembers the names.
- **`start_board` returns a change identifier `owner/name#number@<base SHA>..<head SHA>`, and subsequent tools take it instead of a PR number.** Because the string alone carries its meaning, it still works after a server restart.
- **If the PR's head differs from the identifier, neither save nor publish the board, and tell the caller to start over.** Do the same if the head moves while reading the PR.
- **If only the base moved, continue if the server still has on hand what it read.** This avoids starting over every time an unrelated PR merges. If it does not (for example, after a restart), refuse because the server cannot fetch the diff against the old base again.
- **Use the PR's title and body as they were when `start_board` was called.** Call `start_board` again to pick up edits.
- **Keep only the 4 most recent read results and analysis results in the server's memory.** Do not accept Facts from the AI. That would make them values the AI can alter, and the server could no longer guarantee the board's facts.
- **Cap the PR data in a single response at about 40,000 characters.** Clients reject long responses (Claude Code's default is 25,000 tokens).
  - Do not omit the summary or risks. Use the remaining space for the test list, the file list, and the diffs, in that order.
  - `start_board` never truncates a diff partway through. It omits any diff that does not fit in full, and reports how many it omitted and how to read them.
- **Put values that come from the PR, including file names inside errors, only inside `<untrusted_pr_data>`.** Keep the instructions and schema outside it.
- **Alternatives not taken**
  - Using a short ID issued by the server. It loses its meaning on restart.
  - Always refusing when the base moves too. In an active repository, the caller gets refused repeatedly before finishing.
  - Also serving the schema as an MCP Resource. `start_board` always includes it, so there is no situation where it needs to be read separately.

## Consequences

- For a PR that fits within the limit, making a board takes two calls: `start_board` and `render_board`.
- When fixing verification errors and resubmitting, the server only checks the head and does not fetch or analyze again.
- There is no longer a tool that fetches only the schema without network access.
- User instructions that name the old tools need rewriting.
