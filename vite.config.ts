import react from "@vitejs/plugin-react";
import { createServer, defineConfig, type Plugin } from "vite";

/** Writes the page into the HTML file, so that it is visible before the script has loaded. */
const prerender: Plugin = {
  name: "prerender",
  apply: "build",
  async transformIndexHtml(page) {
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
