import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
    },
  },
  // Lets `import "server-only"` resolve to its no-op build in tests.
  ssr: {
    resolve: {
      conditions: ["react-server", "module", "node", "development|production"],
      externalConditions: ["react-server", "node"],
    },
  },
  test: {
    environment: "node",
    setupFiles: ["./vitest.setup.ts"],
    include: ["**/*.test.ts"],
    exclude: ["node_modules", ".next"],
  },
});
