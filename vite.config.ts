import react from "@vitejs/plugin-react";
import { createServer, defineConfig, type Plugin } from "vite";

/** Writes the app into index.html, and into no other page, so that it is visible before the script has loaded. */
const prerender: Plugin = {
  name: "prerender",
  apply: "build",
  async transformIndexHtml(page, { path }) {
    if (path !== "/index.html") return;
    const server = await createServer({
      configFile: false,
      appType: "custom",
      server: { middlewareMode: true, ws: false },
      plugins: [react()],
    });
    try {
      const { html } = await server.ssrLoadModule("/src/app/prerender.tsx");
      return page.replace('<div id="root"></div>', () => `<div id="root">${html}</div>`);
    } finally {
      await server.close();
    }
  },
};

export default defineConfig({
  // Relative links, so the same build works at any address, including a folder such as /superarc/ on GitHub Pages.
  base: "./",
  plugins: [react(), prerender],
});
