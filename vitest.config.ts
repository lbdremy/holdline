import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    // Set once here (.oxlintrc.json turns vitest/require-test-timeout off for that reason). The process
    // tests spawn holdline through tsx, and the real-tool tests run Oxlint, Knip or tsc, several times
    // per case: 4 to 6s each on CI, past vitest's default 5s.
    testTimeout: 30_000,
    // Each test sits beside the code it tests, its helpers in a testing/ folder beside it; the
    // guardrails' test at the root.
    include: ["src/**/*.test.ts", "*.test.ts"],
  },
});
