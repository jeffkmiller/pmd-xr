import basicSsl from "@vitejs/plugin-basic-ssl";
import { defineConfig } from "vite";

// WebXR needs a secure context, so the dev server always uses HTTPS (self-signed;
// accept the browser warning once per device). API calls are proxied to the Python
// server on port 8000. PMD_XR_BASE is set by the GitHub Pages build ("/pmd-xr/").
export default defineConfig({
  base: process.env.PMD_XR_BASE ?? "/",
  plugins: [basicSsl()],
  server: {
    host: true,
    port: 5173,
    proxy: { "/api": "http://127.0.0.1:8000" },
  },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 1500,
  },
});
