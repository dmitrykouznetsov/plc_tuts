import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { lessonApi } from "./server/lesson.ts";

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "PLC_AI_");
  const api = lessonApi(env);
  return {
    define: {
      "import.meta.env.VITE_LESSON_AI": Boolean(
        env.PLC_AI_URL && env.PLC_AI_MODEL,
      ),
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: "lesson-api",
        configureServer(server) {
          server.middlewares.use("/api/lesson", api);
        },
        configurePreviewServer(server) {
          server.middlewares.use("/api/lesson", api);
        },
      },
    ],
    resolve: {
      alias: {
        "@": resolve(import.meta.dirname, "./src"),
      },
    },
  };
});
