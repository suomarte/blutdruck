import { defineConfig } from "vite";

export default defineConfig({
  root: "landing",
  base: "/blutdruck/landing/",
  build: {
    outDir: "../dist/landing",
    emptyOutDir: true,
  },
});
