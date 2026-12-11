import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

/** Public Turnstile site key (not a secret). Allowed hostnames are set in the Cloudflare dashboard. */
const TURNSTILE_SITE_KEY = "0x4AAAAAAGp_ipSvpOeQnks5";

export default defineConfig(({ command }) => {
  // wrangler.jsonc's top level is production. The dev server uses env "dev" unless told otherwise.
  if (command === "serve") process.env.CLOUDFLARE_ENV ??= "dev";
  const production = (process.env.CLOUDFLARE_ENV ?? "") === "";

  return {
    plugins: [
      react(),
      tailwindcss(),
      // E2E runs point this at a fresh folder so rate limits and users never leak between runs.
      cloudflare(process.env.CF_PERSIST_PATH ? { persistState: { path: process.env.CF_PERSIST_PATH } } : {}),
    ],
    define: { __TURNSTILE_SITE_KEY__: JSON.stringify(production ? TURNSTILE_SITE_KEY : "") },
    resolve: { alias: { "@": fileURLToPath(new URL("./src/web", import.meta.url)) } },
    server: { port: 5173, strictPort: true, watch: { ignored: ["**/.local/**", "**/content/**"] } },
  };
});
