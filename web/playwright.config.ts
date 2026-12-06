import { defineConfig } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3217);
export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  outputDir: "../.kit/e2e-results",
  use: { baseURL: `http://localhost:${PORT}`, video: "on", viewport: { width: 1280, height: 800 } },
  webServer: { command: `npx next dev -p ${PORT}`, url: `http://localhost:${PORT}`, reuseExistingServer: false, timeout: 120_000 },
});
