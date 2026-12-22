import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function normalizeBasePath(raw?: string): string {
  if (!raw || raw.trim() === "" || raw.trim() === "/") return "/";
  let base = raw.trim();
  if (!base.startsWith("/")) base = `/${base}`;
  if (!base.endsWith("/")) base = `${base}/`;
  return base;
}

function emitSpa404Plugin() {
  return {
    name: "emit-spa-404",
    closeBundle() {
      const distDir = path.resolve(__dirname, "dist");
      const indexFile = path.join(distDir, "index.html");
      const notFoundFile = path.join(distDir, "404.html");
      if (fs.existsSync(indexFile)) {
        fs.copyFileSync(indexFile, notFoundFile);
      }
    },
  };
}

export default defineConfig({
  base: normalizeBasePath(process.env.VITE_BASE_URL || process.env.EXPO_BASE_URL),
  plugins: [react(), tailwindcss(), emitSpa404Plugin()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
    allowedHosts: true,
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
