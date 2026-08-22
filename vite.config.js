import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Mock mode is opt-in only — set MOCK=1 to enable. This way `npm run tauri dev`
// and `npm run tauri build` always use the real Tauri API + Rust backend,
// while `npm run preview` (which sets MOCK=1) loads the browser mock for
// quick UI preview without Rust.
const useMock = process.env.MOCK === "1";

const alias = {};
if (useMock) {
  alias["@tauri-apps/api/tauri"] = path.resolve(__dirname, "src/mocks/tauri.js");
  alias["@tauri-apps/api/dialog"] = path.resolve(__dirname, "src/mocks/tauri.js");
}

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: "127.0.0.1",
  },
  envPrefix: ["VITE_", "TAURI_"],
  resolve: { alias },
  define: {
    "process.env.NODE_ENV": JSON.stringify(
      process.env.TAURI_DEBUG ? "development" : "production"
    ),
  },
  build: {
    target: process.env.TAURI_PLATFORM === "windows" ? "chrome105" : "safari13",
    minify: !process.env.TAURI_DEBUG ? "esbuild" : false,
    sourcemap: !!process.env.TAURI_DEBUG,
  },
});
