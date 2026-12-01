import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Performance tripwires measure this code, not CPU contention from sibling workers.
    fileParallelism: false,
  },
});
