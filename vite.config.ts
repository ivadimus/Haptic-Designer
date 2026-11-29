import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  /** Чтобы собранный dist/index.html открывался локально (file://) */
  base: "./",
});