# Behavvy Concept

**English** | [日本語](ja/CONCEPT.md)

> A document summarizing what Behavvy aims to achieve and what it values.

---

## 1. In brief

**Let people see at a glance whether the behavior of a PR's changes matches its purpose.**

Whenever a PR is created or updated, Behavvy checks what the change is for (its purpose) against how behavior actually changed as a result, and summarizes on a single board whether that behavior is backed by automated verification and where it is not backed. This lets you notice any drift between purpose and behavior without reading the code diff.

- Tagline draft: "Check behavior, not code."

---

## 2. The problem we want to solve

- AI now writes code, so both the number and size of PRs exceed what people can read.
- To cope with this, more tools summarize diffs to make them easier to read. However, summaries drop information. Bugs, broken logic, edge cases, and security holes hide in the details that were cut. Approving after reading a summary does not guarantee quality; it tends to leave only the reassurance that "a person checked it."
- It is more reliable to guarantee the correctness of the code itself (how it was built) through mechanical verification such as types, static analysis, tests, property-based tests, and contract tests, and the field is moving in that direction.
- Even so, a system cannot judge from the inside whether the behavior fits the purpose in the first place, or whether verification accurately expresses the intent. Only a person can judge that.
- In today's PRs, however, the material needed for that judgment (purpose, behavior changes, and backing from verification) is scattered across the diff. As a result, you face a binary choice: read the diff from top to bottom, or approve without reading it.

---

## 3. What we want to achieve

### 3.1 Check behavior against purpose

Within the first few dozen seconds of opening a PR, you can see the following, **centered on externally observable behavior changes**:

- **What** this change was needed for (purpose)
- **What approach** was taken to implement it
- **What behavior changed and how** as a result (before, As-Is → after, To-Be)
- Whether those behavior changes **match the purpose**, and whether any change cannot be explained by the purpose or the PR description
- **Where** users, callers, or the system are affected

### 3.2 See what is backed and what is not

- For each changed behavior, show whether automated verification (such as types, tests, oracles, or contract tests) protects it.
- Highlight changes to verification itself (adding, removing, changing expected values of, or disabling tests) as a change of promise.
- Point to behavior changes that are not backed by verification as places where a person needs to judge.

### 3.3 See where human judgment is needed

- Show specification and constraint changes (public APIs, data structures, configuration, permissions, dependencies, and architecture boundaries) separately from code changes.
- Highlight changes that are hard to reverse or have a wide impact, such as data migrations, public contract changes, and authentication changes.
- Set aside items that do not need judgment, such as generated files and follow-up edits, after showing **what was excluded and why**.

### 3.4 Each person decides whether to read the code

- Behavvy is neither a tool to stop you from reading code nor a tool to make you read it.
- It lets you follow links from the board to the code as evidence for behavior whenever needed. How far to trace it is up to each team's and person's style.

### 3.5 The board arrives without extra effort

- Whenever a PR is created or receives new pushes, a board is created automatically and can be opened from the PR.
- Without asking anyone or doing anything, a board is already there when you open a PR.
- Every push updates the board. Even if you open an older board, you can see that it is not the latest and move straight to the latest one.

### 3.6 Low adoption cost

- Teams can adopt Behavvy without heavy infrastructure or new service subscriptions. All you need is a small place to store and view the team's boards.
- AI runs on subscriptions or API keys the team already has. Behavvy is not tied to any specific AI product.
- When needed, you can also generate a board on the spot from the AI assistant you normally use.

### 3.7 Share the same understanding across the team

- Everyone on the team sees the same board for the same PR.
- Team members who do not use AI can also view the board in a browser.

---

## 4. Who this is for

- **Primary users**: People who own the specification and constraints of a change and judge whether the PR's behavior matches its purpose.
- **Others involved**: PR authors (who check that their change's behavior matches its purpose and is backed by verification), and team members who want to know the impact of the change.

---

## 5. What we value

### 5.1 Stay neutral

Behavvy does not say "safe to approve" or "no need to check." It does not say a change is safe just because verification passes. It goes no further than reporting facts and signals worth attention. People make the judgment.

### 5.2 Separate fact from inference

Visually distinguish mechanically verifiable facts (such as behavior diffs and the presence or changes of verification) from AI interpretations. Make it possible to trace each claim to its evidence.

### 5.3 Do not hide things

Do not drop details in a summary and leave people with the impression that they have checked the change. Make omissions, low-confidence points, and anything not backed by verification clearly visible as such.

### 5.4 Show freshness

Always show which point in time the board reflects, and make it clear when the board becomes outdated.

### 5.5 Keep it lightweight

Minimize adoption and operational effort. Do not assume heavy infrastructure or new service subscriptions.

### 5.6 Do not hold users' code

Do not send users' code or credentials anywhere other than the destination they chose. Do not operate a service that hosts other people's code.

### 5.7 Stay independent of any specific AI

Deliver the same value regardless of which AI assistant a team uses.

### 5.8 Lead with behavior (Behavior-First, Code-as-Evidence)

Center on changes to externally observable behavior, inputs and outputs, state transitions, and the experience of users and callers, and check them against the purpose. Position implementation structure and code diffs as evidence and drill-down destinations that back those behavior changes.

### 5.9 Put quality guarantees in verification (Verification over Reading)

Treat code correctness as something guaranteed by mechanical verification, not by people reading code. A board does not replace verification; it shows what verification backs and what it does not.

### 5.10 Stay independent of any specific workflow

Deliver the same value regardless of which service manages changes or how a team reviews them.

---

## 6. What a board communicates

Rather than a long document that flattens every piece of information vertically, "a single board" is designed as **one unified, interactive board space**: an overview that lets you grasp how behavior maps to purpose and the material for judgment in the first few dozen seconds, paired with drill-down views by focus (such as flow and impact, verification backing, changed files, risks and discrepancies, and full view).

| What it communicates | Contents |
|---|---|
| Purpose and summary of the change | One-line headline, purpose, approach, behavior changes, and user impact (with notes on implementation diffs where needed) |
| Before and after (As-Is → To-Be) | Comparison of how behavior at user, caller, and system boundaries changes between before and after |
| Drift from purpose and description | Behavior changes not explained by the purpose or PR description, and changes mentioned in the description but not implemented |
| Verification backing | Whether each changed behavior has automated verification, plus additions, removals, expected-value changes, and disabling of verification itself |
| Specification and constraint changes | Changes to public APIs, data structures, configuration, permissions, dependencies, and architecture boundaries |
| Flow and change map | A visual flow of behavior and state transitions, showing which parts changed and where the impact spreads |
| Key changed files | Files that serve as evidence for behavior, with their roles and reasons. Summaries of all files, plus what was excluded and why |
| Risks and side effects | Changes that are hard to reverse, changes with wide impact, added dependencies, authentication-related changes, signs of over-engineering, and similar concerns |
| Board metadata | Which point in time the board reflects, and who generated it with which AI |

---

## 7. How it is used

- **Default (automatic)**: When a PR is created or pushed to, a board is created automatically and linked from the PR. You open the PR and use the board to check the purpose, behavior changes, and verification backing. If there are changes that are not backed, specification and constraint changes, or changes that are hard to reverse, you judge those (tracing into the code if needed). PR authors can also check the board to confirm that their change comes across in line with its purpose and is backed.
- **Supplementary (manual)**: For a PR in a repository without automatic generation, or for a local working branch, you ask your AI assistant to "make a board" and generate one on the spot.

---

## 8. How it differs from competitors

### 8.1 Positioning

```
                Visual overview (big picture)
                              │
                              │   ★ Behavvy
                              │   (Whole PR on one board: check purpose and behavior)
    Storybook / Chromatic
    (UI component visuals)
                              │
  Micro (component / line) ───┼─── Macro (whole PR / design)
                              │
                              │   AI review tools
                              │   (Comment summaries and line-by-line feedback)
                              │
                        Text / inline
```

### 8.2 Comparison

| Compared with | What it does | How Behavvy differs |
|---|---|---|
| AI review tools (CodeRabbit, Qodo PR-Agent, GitHub Copilot code review, etc.) | Comments with diff summaries and diagrams, plus line-by-line findings and fix suggestions. **Assists or replaces** a person reading the code | Instead of shortening the diff to make it easier to read, Behavvy shows whether the behavior matches its purpose and is backed by verification. It stays neutral without making findings or judging for you, and separates fact from inference |
| AI-written PR descriptions (GitHub Copilot PR summaries, etc.) | Reduces the effort for PR authors to write descriptions | Built for the **person judging**, not the author. It shows where the description and the actual behavior disagree |
| Preview environments (Vercel Preview, etc.) | Let you actually run the change and check how it looks and behaves | Lets you grasp behavior changes (including backend and logic) and their backing without setting up a runtime environment |
| UI catalogs (Storybook / Chromatic, etc.) | Check visual changes per UI component | Gives a high-level view of the whole PR's behavior against its purpose, rather than individual components |

### 8.3 Axes of differentiation

Having diagrams or summaries is not a differentiator on its own, since AI review tools already offer them. Behavvy differentiates itself on the following points:

1. **Focused on checking behavior against purpose**: Rather than making the diff easier to read, it gives you only the material needed to check whether behavior matches purpose.
2. **Shows verification backing**: It shows what automated verification protects and what it does not, narrowing down where human judgment is needed.
3. **Neutral**: It does not say "safe to approve"; it only provides material for judgment.
4. **Trustworthy**: It separates mechanically checked facts from AI inference, and lets you trace claims to their evidence.
5. **Easy to scan**: It presents information in an interactive board with prioritization and progressive disclosure, free from the constraints of comment threads and plain-text markup.
6. **Lightweight**: It can be adopted without heavy infrastructure or new service subscriptions, runs on the AI subscriptions or API keys a team already has, and does not hold users' code.
7. **Independent of any specific AI**: It delivers the same value from any AI assistant.

### 8.4 Coexistence

Behavvy aims to work alongside AI review tools and automated verification rather than compete with them. The intended split is to leave code-level details to automated verification and existing review tools, and use Behavvy to check whether the behavior matches its purpose.

---

## 9. What Behavvy will not do

- Fine-grained code feedback or automatic fixes
- Approval or merge decisions, or automating them
- Treating a diff summary as a substitute for checking the code
- Replacing automated verification (it shows what verification backs, but does not perform verification itself)
- Operating a hosting service that holds users' code
- User management or billing features

---

## 10. What success looks like

- It takes less time from opening a PR to being able to judge whether its behavior matches its purpose.
- People catch behavior that drifts from the purpose, or behavior changes not backed by verification, before merge.
- Users feel that the board's contents are accurate.
- Teams build the habit of sharing and using boards.
