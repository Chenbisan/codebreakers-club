// Game version: MAJOR.MINOR.PATCH plus a stage letter: "a" = alpha, "b" = beta,
// none = release. Bump it with every published update and add a matching
// "## <version> — <date>" entry at the top of CHANGELOG.md
// (tests/version.test.ts fails the build if they disagree).
export const APP_VERSION = "0.1.0a";

export const CHANGELOG_URL = "https://github.com/Chenbisan/codebreakers-club/blob/main/CHANGELOG.md";

const STAGE: Record<string, string> = { a: "alpha", b: "beta" };

/** "alpha" / "beta" / "" for a release. */
export const versionStage = (v = APP_VERSION) => STAGE[v.slice(-1)] ?? "";
