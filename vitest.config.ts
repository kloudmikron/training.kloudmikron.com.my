import { defineConfig } from "vitest/config";

export default defineConfig({
  // Worker tests run the full exam engine on the real bundle; as the bank grows they take several seconds (Batch O).
  test: { include: ["tests/**/*.test.ts"], testTimeout: 20_000 },
});
