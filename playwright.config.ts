import { defineConfig, devices } from "@playwright/test";

// Tests the real build, in the folder it has on GitHub Pages.
const url = "http://localhost:4173/superarc/";
const speed = "speed.spec.ts";

export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  use: { baseURL: url },
  projects: [
    { name: "chromium", use: devices["Desktop Chrome"], testIgnore: speed },
    { name: "firefox", use: devices["Desktop Firefox"], testIgnore: speed },
    // The engine behind Safari, but not Safari itself.
    { name: "webkit", use: devices["Desktop Safari"], testIgnore: speed },
    // Run on its own with `npm run test:speed`, because other tests at the same time would slow it down.
    { name: "speed", use: devices["Pixel 7"], testMatch: speed },
  ],
  webServer: {
    command: "npm run build && npx vite preview --base /superarc/ --port 4173 --strictPort",
    url,
  },
});
