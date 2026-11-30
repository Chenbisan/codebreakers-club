import { defineConfig } from "vite";

const SERVER_PORT = Number(process.env.PORT ?? 8787);

export default defineConfig({
  root: "src/client",
  build: { outDir: "../../dist", emptyOutDir: true },
  server: {
    port: 5173,
    proxy: { "/ws": { target: `ws://localhost:${SERVER_PORT}`, ws: true } },
  },
});
