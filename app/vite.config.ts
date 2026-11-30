import { defineConfig } from "vite";

export default defineConfig({
  root: "app",
  base: "/blutdruck/app/",
  build: {
    outDir: "../dist/app",
    emptyOutDir: true,
  },
});
