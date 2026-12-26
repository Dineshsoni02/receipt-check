import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  // Every test starts the app on the same port.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: "http://127.0.0.1:3700",
    channel: process.env.CI ? undefined : "chrome",
    trace: "retain-on-failure",
  },
});
