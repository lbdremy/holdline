import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    // Each test sits beside the code it tests, its helpers in a testing/ folder beside it; the
    // guardrails' test at the root.
    include: ["src/**/*.test.ts", "*.test.ts"],
  },
});
