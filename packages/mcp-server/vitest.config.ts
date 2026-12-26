import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Several tests spawn a real studio server or do timed file I/O with the
    // default 5s budget; sibling workers made them blow that budget in CI.
    fileParallelism: false,
  },
});
