export { type AnalyzePrOptions, analyzePr } from "./analyze-pr.js";
export { type AnalyzePrDeepOptions, analyzePrDeep } from "./analyze-pr-deep.js";
export { GITATTRIBUTES_PATH } from "./base-settings.js";
export {
  type CodeParser,
  createRegexCodeParser,
  createTreeSitterCodeParser,
  type ExportKind,
  type ParsedAbstraction,
  type ParsedExport,
  type ParsedFileFacts,
  type ParsedImplementation,
  type ParsedImport,
} from "./code-parser.js";
export {
  type BehavvyConfig,
  CONFIG_PATH,
  ConfigError,
  DEFAULT_BEHAVVY_CONFIG,
  DEFAULT_MAX_CHANGED_LINES,
  PUBLISH_TARGETS,
  type PublishTarget,
  parseBehavvyConfig,
} from "./config.js";
export {
  buildDependencyGraph,
  normalizeRepoPath,
  type RepoFileSnapshot,
  resolveImportToFilePath,
  toModuleDir,
} from "./dependency-graph.js";
export { matchGlob } from "./glob.js";
export { detectOverEngineeringSignals } from "./over-engineering.js";
export {
  detectExportChanges,
  detectPublicApiChanges,
  type FileContentPair,
} from "./public-api.js";
export {
  assertSafeRelativePath,
  type ReadOnlyWorktreeHandle,
  type RepoAnalysisSnapshot,
  SAFE_GIT_CONFIG_ARGS,
  tryLoadRepoAnalysisSnapshotFromGit,
  validateGitSha,
  withReadOnlyWorktree,
} from "./worktree.js";
