import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
  },
  resolve: {
    alias: {
      "@": import.meta.dirname,
      "server-only": import.meta.dirname + "/tests/mocks/server-only.ts",
    },
  },
});
