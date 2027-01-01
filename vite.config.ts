import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    // Extension pages disallow inline scripts; modulepreload polyfill is unnecessary here
    modulePreload: false,
    target: "chrome120",
    rollupOptions: {
      input: {
        main: "index.html",
        background: "src/background/index.ts",
      },
      output: {
        entryFileNames: (chunkInfo) =>
          chunkInfo.name === "background" ? "background.js" : "assets/[name]-[hash].js",
        chunkFileNames: "assets/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]",
      },
    },
  },
});
