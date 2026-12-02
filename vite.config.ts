import { readFileSync } from "node:fs";
import { defineConfig } from "vite-plus";
import preact from "@preact/preset-vite";
import { trimPayload } from "./shared/trim";

// Dev only: serve /api/models from the saved sample so no AA quota is used.
// In production the Pages Function (functions/api/models.ts) answers this route.
const devApi = () => ({
  name: "lmlite-dev-api",
  configureServer(server: any) {
    server.middlewares.use("/api/models", (_req: any, res: any) => {
      const raw = JSON.parse(readFileSync("docs/sample-free-all.json", "utf8"));
      const env = Array.isArray(raw) ? { data: raw } : raw;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(trimPayload(env, new Date().toISOString())));
    });
  },
});

export default defineConfig({ plugins: [preact() as any, devApi()] } as any);
