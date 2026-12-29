import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // Relative links, so the same build works at any address, including a folder such as /superarc/ on GitHub Pages.
  base: "./",
  plugins: [react()],
});
