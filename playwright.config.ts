import { defineConfig, devices } from "@playwright/test";

// Tests the real build, in the folder it has on GitHub Pages.
const url = "http://localhost:4173/superarc/";

export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  use: { baseURL: url },
  projects: [{ name: "chromium", use: devices["Desktop Chrome"] }],
  webServer: {
    command: "npm run build && npx vite preview --base /superarc/ --port 4173 --strictPort",
    url,
  },
});
