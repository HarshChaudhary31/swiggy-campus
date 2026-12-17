import { randomBytes } from "node:crypto";
process.env.QA_PASSWORD ??= randomBytes(24).toString("hex");
import { defineConfig } from "@playwright/test";
export default defineConfig({
  webServer: {
    command: ".venv/bin/python browser_api.py",
    url: "http://127.0.0.1:8012/docs",
  },
  testDir: "./tests",
  workers: 1,
  timeout: 80000,
  use: { baseURL: process.env.BASE_URL || "http://127.0.0.1:3000" },
});
