import { defineConfig } from "vite";

// "./" so the built files work under any address, e.g. https://<user>.github.io/jo_project/
export default defineConfig({ base: "./", server: { port: 5173, strictPort: true } });
