import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // E2E runs point this at a fresh folder so rate limits and users never leak between runs.
    cloudflare(process.env.CF_PERSIST_PATH ? { persistState: { path: process.env.CF_PERSIST_PATH } } : {}),
  ],
  resolve: { alias: { "@": fileURLToPath(new URL("./src/web", import.meta.url)) } },
  server: { port: 5173, strictPort: true, watch: { ignored: ["**/.local/**", "**/content/**"] } },
});
