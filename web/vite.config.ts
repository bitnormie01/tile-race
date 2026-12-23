import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Relative paths, so the build also works under a GitHub Pages project path.
export default defineConfig({
  base: "./",
  plugins: [react()],
  server: { fs: { allow: [".."] } },
  build: { chunkSizeWarningLimit: 1500 },
  test: { include: ["test/**/*.test.ts"] },
});
