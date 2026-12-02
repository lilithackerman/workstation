import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));

// Classic (non-module) assets referenced directly by index.html.
// They live outside the Vite graph, so copy them into dist after build.
const STATIC_DIRS = ["legacy"];

function copyStaticDirs() {
  return {
    name: "copy-classic-assets",
    apply: "build",
    closeBundle() {
      const outDir = path.resolve(ROOT_DIR, "dist");
      for (const dir of STATIC_DIRS) {
        const from = path.resolve(ROOT_DIR, dir);
        const to = path.join(outDir, dir);
        if (fs.existsSync(from)) {
          fs.cpSync(from, to, { recursive: true });
        }
      }
    },
  };
}

export default defineConfig({
  plugins: [vue(), copyStaticDirs()],
  server: {
    port: 5173,
    strictPort: false,
    proxy: {
      "/api": "http://127.0.0.1:8790",
      "/uploads": "http://127.0.0.1:8790",
    },
  },
  build: {
    outDir: "dist",
    assetsDir: "assets",
    sourcemap: false,
    emptyOutDir: true,
  },
});
