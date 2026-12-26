import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  // Relative base plus hash routing lets the build run from any static host or subfolder.
  base: "./",
  plugins: [react(), tailwindcss()],
  // Contract artifacts and tests must not trigger page reloads.
  server: { watch: { ignored: ["**/artifacts/**", "**/cache/**", "**/test/**"] } },
  build: { chunkSizeWarningLimit: 700 },
});
