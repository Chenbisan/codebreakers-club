import { defineConfig } from "vite";

export default defineConfig({
  root: "src/client",
  // Relative asset paths so the build works under any GitHub Pages path.
  base: "./",
  build: { outDir: "../../dist", emptyOutDir: true },
  server: { port: 5173 },
});
