import react from "@vitejs/plugin-react";
import { createServer, defineConfig, type Plugin } from "vite";
import { catalogue } from "./vite.catalogue.ts";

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
      plugins: [catalogue, react()],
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
 * Puts the script and the styles into index.html, so that the browser need not ask for them separately. The script comes
 * after the content. Files of their own would not stay in the cache for long: GitHub Pages lets browsers keep every file
 * for ten minutes only.
 */
const inline: Plugin = {
  name: "inline",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler(page, { path, chunk, bundle }) {
      if (path !== "/index.html" || !chunk || !bundle) return;
      const script = `<script type="module" crossorigin src="./${chunk.fileName}"></script>`;
      const styles = page.match(/<link rel="stylesheet" crossorigin href="\.\/([^"]+)">/g) ?? [];
      if (chunk.imports.length > 0 || !page.includes(script) || styles.length !== 1) {
        throw new Error("The script and the styles of index.html can only be put into the page when each is a single file.");
      }
      const file = styles[0]!.match(/href="\.\/([^"]+)"/)![1]!;
      const css = bundle[file];
      if (css?.type !== "asset") throw new Error(`${file} is not a file of styles.`);
      delete bundle[chunk.fileName];
      delete bundle[file];
      // Addresses in the styles are relative to their folder. In the page they are relative to the page.
      const rules = String(css.source).trim().replace(/url\((["']?)\.\//g, "url($1./assets/");
      // Inside a page, these would end the script or confuse the browser about where it ends.
      const code = chunk.code.trim().replace(/<(?=\/?script|!--)/gi, "\\x3C");
      return page
        .replace(script, "")
        .replace(styles[0]!, () => `<style>${rules}</style>`)
        .replace("</body>", () => `<script type="module">${code}</script>\n  </body>`);
    },
  },
};

export default defineConfig({
  // Relative links, so the same build works at any address, including a folder such as /superarc/ on GitHub Pages.
  base: "./",
  plugins: [catalogue, react(), prerender, inline],
  // Describing data with Zod does nothing by itself, so a description that the app does not use can go.
  build: { rolldownOptions: { treeshake: { manualPureFunctions: ["z", "rule", "filledIn"] } } },
});
