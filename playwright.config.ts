import { defineConfig } from "@playwright/test";

/** Run with `pnpm smoke`, which builds and serves the site first. */
export default defineConfig({
  testDir: "tests/smoke",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: {
    baseURL: "http://localhost:3100",
    // Installed on GitHub's machines and on ours, so nothing is downloaded.
    channel: "chrome",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "390px", use: { viewport: { width: 390, height: 844 } } },
    { name: "1440px", use: { viewport: { width: 1440, height: 900 } } },
  ],
});
