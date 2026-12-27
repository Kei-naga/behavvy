import { describe, expect, it } from "vitest";
import { explainWorkflowScope } from "./workflow-file.js";

describe("explainWorkflowScope", () => {
  it.each([
    "refusing to allow an OAuth App to create or update workflow `a.yml` without `workflow` scope",
    "refusing to allow a GitHub App to create or update workflow `a.yml` without `workflows` permission",
  ])("says how to get the scope when GitHub answers: %s", (message) => {
    expect(() => explainWorkflowScope(new Error(message))).toThrow(/gh auth refresh -s workflow/);
  });

  it("passes on any other error", () => {
    const error = new Error("could not read from remote repository");

    expect(() => explainWorkflowScope(error)).toThrow(error);
  });
});
