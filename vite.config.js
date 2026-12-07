import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  base: "./",
  build: {
    rollupOptions: {
      input: {
        widget: resolve("widget.html"),
        configuration: resolve("configuration.html")
      }
    }
  }
});
