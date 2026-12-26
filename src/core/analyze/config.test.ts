import { describe, expect, it } from "vitest";
import { ConfigError, DEFAULT_MAX_CHANGED_LINES, parseBehavvyConfig } from "./config.js";

describe("parseBehavvyConfig", () => {
  it("returns default configuration for empty YAML", () => {
    expect(parseBehavvyConfig("")).toEqual({
      language: "en",
      ignore: [],
      tests: [],
      risk: { authPaths: [] },
      limits: { maxChangedLines: DEFAULT_MAX_CHANGED_LINES },
    });
  });

  it("parses ignore, tests, risk.auth_paths, language, and limits.max_changed_lines", () => {
    const yaml = `
language: en
ignore:
  - "examples/**"
  - "!examples/auth/**"
tests:
  - "qa/**"
risk:
  auth_paths:
    - "src/auth/**"
    - "src/middleware/session*"
limits:
  max_changed_lines: 5000
`;
    expect(parseBehavvyConfig(yaml)).toEqual({
      language: "en",
      ignore: ["examples/**", "!examples/auth/**"],
      tests: ["qa/**"],
      risk: { authPaths: ["src/auth/**", "src/middleware/session*"] },
      limits: { maxChangedLines: 5000 },
    });
  });

  it("keeps risk.public_api_paths apart from unset, so an explicit empty list names no surface", () => {
    expect(
      parseBehavvyConfig('risk:\n  public_api_paths: ["src/index.ts"]\n').risk.publicApiPaths,
    ).toEqual(["src/index.ts"]);
    expect(parseBehavvyConfig("risk:\n  public_api_paths: []\n").risk.publicApiPaths).toEqual([]);
    expect(parseBehavvyConfig("risk:\n  auth_paths: []\n").risk).not.toHaveProperty(
      "publicApiPaths",
    );
    expect(() => parseBehavvyConfig('risk:\n  public_api_paths: [""]\n')).toThrow();
  });

  it("reads risk.module_dependencies as a boolean only", () => {
    for (const value of [true, false]) {
      expect(
        parseBehavvyConfig(`risk:\n  module_dependencies: ${value}\n`).risk.moduleDependencies,
      ).toBe(value);
    }
    expect(() => parseBehavvyConfig("risk:\n  module_dependencies: [src]\n")).toThrow();
  });

  it("reads publish.allow_private_pages as a boolean only and leaves it unset by default", () => {
    for (const value of [true, false]) {
      expect(parseBehavvyConfig(`publish:\n  allow_private_pages: ${value}\n`).publish).toEqual({
        allowPrivatePages: value,
      });
    }
    expect(parseBehavvyConfig("language: en\n")).not.toHaveProperty("publish");
    expect(() => parseBehavvyConfig('publish:\n  allow_private_pages: "yes"\n')).toThrow();
    expect(() => parseBehavvyConfig("publish:\n  allow_private: true\n")).toThrow();
  });

  it("reads language, and falls back to English when the file does not name one", () => {
    expect(parseBehavvyConfig("language: ja\n").language).toBe("ja");
    expect(parseBehavvyConfig("ignore: []\n").language).toBe("en");
  });

  it.each([
    ["language: EN\n", 'language: expected "ja" or "en"'],
    ["risk: 1\n", "risk: expected a mapping of settings"],
    ["- a\n", "expected a mapping of settings"],
    ["ignore: gen/**\n", "ignore: expected a list"],
    ["tests: [a, 1]\n", "tests.1: expected text"],
    // YAML reads the unquoted glob as a tag, which leaves an empty text behind.
    ["ignore:\n  - !src/**\n", "ignore.0: expected a glob; put one that starts with ! in quotes"],
    ['noise:\n  extra: ["gen/**"]\n', 'unknown setting "noise"'],
    ["risk:\n  module_dependencies: [src]\n", "risk.module_dependencies: expected true or false"],
    ["limits:\n  max_changed_lines: many\n", "limits.max_changed_lines: expected a number"],
    ["limits:\n  max_changed_lines: 1.5\n", "limits.max_changed_lines: expected a whole number"],
    ["limits:\n  max_changed_lines: 0\n", "limits.max_changed_lines: expected 1 or more"],
    ["risk:\n  auth: []\n", 'risk: unknown setting "auth"'],
    ["a: 1\nlanguage: fr\n", 'language: expected "ja" or "en"; unknown setting "a"'],
  ])("says where %j is wrong, in one line without schema terms", (yaml, problem) => {
    expect(() => parseBehavvyConfig(yaml, "other.yml")).toThrow(
      new ConfigError("other.yml", problem),
    );
  });

  it("names the file and the line of a syntax error", () => {
    expect(() => parseBehavvyConfig("ignore: [\n")).toThrow(
      /^Invalid config \.behavvy\.yml: [^\n]+ at line \d+, column \d+$/,
    );
  });

  it("rejects invalid limit values, unsupported languages, and unknown keys", () => {
    expect(() => parseBehavvyConfig("limits:\n  max_changed_lines: 0\n")).toThrow();
    expect(() => parseBehavvyConfig("language: EN\n")).toThrow();
    expect(() => parseBehavvyConfig("language: fr\n")).toThrow();
    expect(() => parseBehavvyConfig("unknown_key: true\n")).toThrow();
  });
});
