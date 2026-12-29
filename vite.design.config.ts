import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The page of the design system, as a build of its own that runs after the app's. Built together, the two pages would
// share files, and the app would have to load more than one. This way the design page never affects the app.
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: { rolldownOptions: { input: "design.html" }, emptyOutDir: false },
});
