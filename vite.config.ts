import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // Relative links, so the same build works at any address, including a folder such as /superarc/ on GitHub Pages.
  base: "./",
  plugins: [react()],
  // Two pages: the app, and the design system on its own.
  build: { rolldownOptions: { input: ["index.html", "design.html"] } },
});
