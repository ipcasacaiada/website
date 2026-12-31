import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [cloudflare({ types: { generate: false } }), tailwindcss(), vue()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
    allowedHosts: true,
    watch: {
      // Evita esgotar os watches de inotify em sandboxes/containers.
      usePolling: true,
      interval: 300,
      ignored: [
        "**/node_modules/**",
        "**/.git/**",
        "**/.cloudflare/**",
        "**/dist/**",
        "**/.direnv/**",
        "**/.opencode-sandbox/**",
      ],
    },
  },
  preview: {
    host: "0.0.0.0",
    port: 3000,
  },
});
