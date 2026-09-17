import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      // The Vite dev server proxies API calls to the local HTTP bridge
      // (server/src/http-server.ts) so the browser never needs CORS
      // config or a hardcoded backend URL during development.
      "/api": {
        target: "http://localhost:4300",
        changeOrigin: true,
      },
    },
  },
});
