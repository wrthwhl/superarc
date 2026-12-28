// Runs while the app is built, not in the browser. See vite.config.ts.
import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { App } from "./App.tsx";

export const html = renderToString(
  <StrictMode>
    <App />
  </StrictMode>,
);
