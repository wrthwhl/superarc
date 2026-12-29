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

/**
 * Puts the script into index.html, after the content, so that the browser need not ask for it separately.
 * A separate file would be cached no longer: GitHub Pages lets browsers keep every file for ten minutes only.
 */
const inlineScript: Plugin = {
  name: "inline-script",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler(page, { path, chunk, bundle }) {
      if (path !== "/index.html" || !chunk || !bundle) return;
      const tag = `<script type="module" crossorigin src="./${chunk.fileName}"></script>`;
      if (chunk.imports.length > 0 || !page.includes(tag)) {
        throw new Error("The script of index.html can only be put into the page when it is a single file.");
      }
      delete bundle[chunk.fileName];
      // Inside a page, these would end the script or confuse the browser about where it ends.
      const code = chunk.code.trim().replace(/<(?=\/?script|!--)/gi, "\\x3C");
      return page.replace(tag, "").replace("</body>", () => `<script type="module">${code}</script>\n  </body>`);
    },
  },
};

export default defineConfig({
  // Relative links, so the same build works at any address, including a folder such as /superarc/ on GitHub Pages.
  base: "./",
  plugins: [react(), prerender, inlineScript],
});
