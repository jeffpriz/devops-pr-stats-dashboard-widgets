import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  base: "./",
  build: {
    rollupOptions: {
      input: {
        widget: resolve("widget.html"),
        countWidget: resolve("count-widget.html"),
        allCountWidget: resolve("all-count-widget.html"),
        trendWidget: resolve("trend-widget.html"),
        configuration: resolve("configuration.html"),
        allCountConfiguration: resolve("all-count-configuration.html")
      }
    }
  }
});
