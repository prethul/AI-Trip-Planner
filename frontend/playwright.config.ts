import { defineConfig } from "@playwright/test";
export default defineConfig({
  timeout: 90000,
  workers: 1,
  use: {
    baseURL: "http://localhost:3000",
    launchOptions: { executablePath: process.env.CHROME_PATH },
    reducedMotion: "reduce",
  },
  testDir: "tests",
});
