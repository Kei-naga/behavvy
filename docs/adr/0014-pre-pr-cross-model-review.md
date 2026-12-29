# ADR-0014: Review with a different model family before opening a PR

- Status: Accepted
- Date: 2026-12-16

## Context

Previously, we opened a PR, got a GitHub Copilot code review, and went back and forth on its findings on the PR. Many of those findings can be fixed before opening the PR, so the back-and-forth on the PR is not worth the effort.

Claude writes most of the code. When the same model reviews its own code, it tends to repeat the same blind spots. We therefore need a model from a different family to look at it. The model from a different family available locally is agy (Antigravity CLI).

We measured agy's accuracy on ReviewBench, a public benchmark of real PRs with ground-truth findings verified by a person. The conditions were:

- Target: 8 of the 25 PRs in the test set
- Judge model: Claude Sonnet 5
- agy model: default Gemini 4 Neon, effort high

| Setup | Recall on high-severity issues | Precision on high-severity issues | agy tokens per PR |
|---|---|---|---|
| agy alone | 40.9% (9 of 22) | 100% | about 170,000 |
| agy + Open Code Review (delegate) | 50.0% (11 of 22) | 100% | about 200,000 |
| Reference: Copilot code review (Balanced, 219 PRs) | 58.2% | 96.9% | — |

- **Precision matched Copilot.** Recall was somewhat lower, though with only 22 ground-truth findings the margin of error is close to ±20 percentage points.
- Adding Open Code Review only made a difference of 2 high-severity findings. Overall recall was actually higher with agy alone. The added benefit is unclear.
- On a PR with a 14,000-line diff, neither setup caught a single ground-truth finding.
- Precision by severity (with the Open Code Review setup) was 100% for high, 83% for medium, and 71% for low. About 30% of low findings were false positives.
- We also considered OpenQodex. It does not run on Windows, and it runs agy in a read-only mode. In staged mode, token usage grows proportionally with the number of sessions. For these reasons, we did not adopt it.

## Decision

- **Review the current branch with agy alone before opening a PR.**
  - The entry point is `npm run review:agy` (`scripts/agy-review.mjs`).
  - The procedure lives in the `agy-review` skill (`.agents/skills/agy-review/SKILL.md`).
  - Do not put an intermediate layer like Open Code Review in between.
- **Handle findings by severity.**
  - Fix every critical, high, and medium finding, or dismiss it with a reason.
  - For low findings, fix only the ones that are cheap and clearly right. Dismiss the rest with a reason.
- **Decide whether to run another round based on severity too.**
  - In rounds 1 and 2, run another round if any new critical, high, or medium finding comes up. Do not run another round for low findings alone.
  - Pass dismissed findings and their reasons to agy in the next round. If agy repeats the same finding without new grounds, do not count it as a new finding.
- **Group rounds into "cycles" for each set of changes being reviewed.**
  - The first cycle reviews the whole branch. A cycle ends on a round that produces no finding requiring another round. Later commits go into the next cycle, which reviews only the diff from the last reviewed point. If you rebase or merge in commits from main that were not in the cycle's starting point, review the whole branch again.
  - Originally, we limited each branch to 3 rounds. However, fixes after round 3 and responses to Copilot findings either went out without review or had to be escalated to a person. By scoping cycles to each diff, follow-up fixes go through the same standard, and each round only needs tokens for the size of that diff.
- **Make round 3 and later in a cycle lighter.**
  - From round 3 of a cycle onward, run agy with `--effort medium` (rounds 1 and 2 use high). Do not change the model. We measured Neon on ReviewBench, so switching to another model would give unmeasured accuracy. We expect changing only the effort level will not drift far from the measured accuracy.
  - From round 3 onward, run another round only if a critical or high finding comes up. Still fix or dismiss medium findings, but do not run another round for them alone.
  - Reason: while cycles were capped at 3 rounds, one PR ran 7 rounds and used 110,000 to 140,000 tokens per round. Most medium findings in the later rounds were minor gaps in the review setup itself, so continuing at high effort was not worth it. Rounds at medium effort used about 60,000 tokens.
- **Cap each cycle at 5 rounds (a safety valve).**
  - If round 5 still has findings that require another round, stop the cycle there. The script will not automatically start a later cycle.
  - A person decides what to do next. To proceed as is, write the reason in an `Agy-Review-Skip` trailer (this passes even after fixing a high finding). To review in a new cycle, run with `--next-cycle`.
  - Do not cap the number of cycles. A new cycle only starts when new changes are added, whereas an endless review loop happens within a cycle.
- **Warn when the diff exceeds 5,000 lines.** Recommend splitting the PR.
- **Run agy's review in a temporary checkout with workspace hooks removed.**
  - Even with `-p`, agy runs hooks from `.agents/hooks.json`. The Stop hook runs `npm run check` and asks the agent to keep working if it fails. Left as is, a read-only reviewer could start editing code.
  - There is no flag to disable hooks. Removing the workspace from trusted workspaces via session-scoped `--settings` did not stop them either.
  - So we temporarily check out HEAD with `git worktree`, delete `.agents/hooks.json` and `.agents/hooks/`, and then launch agy. When it finishes, we delete the temporary checkout.
- **Do not include it in routine checks (ADR-0010).**
  - agy is a networked AI, and its results are not deterministic.
  - For this reason, do not call it from `npm run check` or the Stop hook. Run it explicitly before opening a PR.
- **Block pushing and creating PRs for unreviewed code.**
  - Writing the procedure in a skill was not enough to get it followed. On the PR for this ADR, we added responses to Copilot findings and new logic after the final round and pushed them without showing them to agy. Copilot found a medium issue in the new logic.
  - The safety-gate hook (ADR-0012) blocks `git push` and `gh pr create`. The hook never calls AI; it only checks the review record and git history, so it stays compatible with ADR-0010. We do not run agy automatically on every push because even a small fix for a Copilot finding uses about 100,000 tokens.
  - The hook allows the command in these cases: on the main branch, when only `docs/` and `.md` files changed, or when the last round covered up to HEAD and every finding has a decided disposition.
  - Any code commit after the last round needs either another round or an `Agy-Review-Skip: <reason>` trailer. Use the trailer for low fixes or small fixes that follow a review finding directly. After fixing a finding severe enough to require another round (critical, high, or medium in rounds 1 and 2; critical or high from round 3 onward), the hook still requires another round even if the trailer is present.
- **Keep Copilot code review enabled alongside agy for now.**
  - Watch for a while to see whether Copilot still raises new findings on PRs where agy finds nothing more.
  - Decide whether to remove it in a separate ADR based on those results.

## Consequences

- Back-and-forth on review findings on PRs should drop. In return, each pre-PR round uses about 170,000 agy tokens.
- Review records are stored in `$(git rev-parse --git-path agy-review)/<branch-name>/`. Any run of characters in the branch name other than ASCII letters, digits, `_`, `.`, or `-` is replaced with `_` (`chore/x` becomes `chore_x`). These records are not committed. Write a summary in the PR description.
- If we change the model used for agy reviews, measure it again the same way before deciding.
