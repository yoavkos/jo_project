import preact from "@preact/preset-vite";
import { defineConfig } from "vite";

// base "./" so the built files work under any address, e.g. https://<user>.github.io/jo_project/.
// fs.allow "..": the web app shares translations/ and static/style.css with the Python app one folder up.
export default defineConfig({
  base: "./",
  plugins: [preact()],
  server: { port: 5173, strictPort: true, fs: { allow: [".."] } },
  // exceljs (~1 MB) is its own file, loaded only when a report is exported
  build: { chunkSizeWarningLimit: 1000 },
  test: { environment: "node" },
});
