import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  timeout: 90000,
  workers: 1,
  expect: { timeout: 10000 },
  use: {
    baseURL: process.env.CAREFLOW_TEST_URL ?? "http://localhost:3000",
    channel: "chrome",
    reducedMotion: "reduce",
    trace: "off",
  },
});
