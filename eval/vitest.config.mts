import { defineConfig } from "vitest/config";

// `npm run eval` only: runs the labelled evaluation, not the unit tests.
export default defineConfig({
  test: { include: ["eval/**/*.eval.ts"], testTimeout: 10 * 60 * 1000 },
});
