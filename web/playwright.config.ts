import { defineConfig } from "@playwright/test";

// These tests drive the built app against live Testnet: each step is a real transaction.
export default defineConfig({
  testDir: "e2e",
  timeout: 300_000,
  expect: { timeout: 60_000 },
  workers: 1,
  retries: process.env["CI"] ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:4173",
    // set PW_CHANNEL=chrome or msedge to use an installed browser
    channel: process.env["PW_CHANNEL"],
    viewport: { width: 1280, height: 900 },
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run build && npx vite preview --host 127.0.0.1 --port 4173 --strictPort",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
