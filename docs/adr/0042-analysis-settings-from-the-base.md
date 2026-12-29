# ADR-0042: Use analysis settings from the base of the change

- Status: Accepted
- Date: 2026-12-26
- Updates how ADR-0005 reads `.gitattributes`.

## Context

Analysis used `.behavvy.yml` and `.gitattributes` from the local working directory. This caused three problems.

- If the local checkout was on the PR branch, exclusion settings added by the PR itself took effect on that PR's board. An author could hide changes they wanted to conceal within the same PR.
- Inspecting a PR in another repository applied unrelated settings.
- Even for the same PR, results changed depending on the local state.

Errors for invalid settings printed the validation library's raw JSON, so you could not tell which file or where to fix.

## Decision

- **Read analysis settings (`noise`, `risk`, `limits`, and `.gitattributes`) from the base commit of the change.** Only settings that have already passed review take effect.
- **Read them when fetching the change, and carry their contents in the fetched data.** Both MCP and the CLI use the same settings, and analysis does not connect to the network.
- **Read only `language` and `publish` from local files.** Language is the reader's preference, and the person publishing locally decides permission to publish (ADR-0030).
- **When you pass `--config` or `--gitattributes`, that file takes precedence over the base settings.**
- **If the base settings are invalid, stop instead of continuing with defaults.** Continuing with defaults silently drops risks that `auth_paths` and other settings should raise. You can make a board for a PR that fixes the settings by passing `--config`. Also stop if fetching the settings fails (except when the file does not exist).
- **When a PR changes the settings, report that as a risk.** This covers the root `.behavvy.yml`, and the root `.gitattributes` when the PR changes `linguist-` lines.
- **Report configuration errors on one line as "file name: key: expected value".** In MCP, put the part that contains the contents of the settings inside `<untrusted_pr_data>`.
- **Alternatives not taken**
  - Using the settings from head and warning if they changed. If you overlook the warning, you will not notice hidden changes.
  - Adding a settings-read operation to `ScmClient`. The CLI's `analyze` runs only on saved data, so the settings still need to go into the data.

## Consequences

- On a PR that adds `.behavvy.yml` for the first time, its settings do not take effect yet. They take effect starting with PRs after it is merged.
- Because `pr.json` files saved by earlier versions do not contain settings, `analyze` runs with defaults.
- Each fetch makes 2 additional requests to GitHub.
