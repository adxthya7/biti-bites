import { defineConfig, devices } from "@playwright/test";

const B = "../backend";
export default defineConfig({
  testDir: "./e2e",
  timeout: 45000,
  workers: 1,
  retries: 0,
  use: { baseURL: "http://localhost:5199", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, grepInvert: /@mobile/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, grep: /@mobile/ },
  ],
  webServer: [
    {
      command: `.venv/bin/python tests/e2e_setup.py && .venv/bin/uvicorn app.main:app --port 8100`, cwd: B, port: 8100, reuseExistingServer: true, timeout: 120000,
      env: { DATABASE_URL: "postgresql+psycopg://biti:biti@localhost:5432/biti_e2e", CORS_ORIGINS: "http://localhost:5199", RATE_LIMIT_PER_MINUTE: "5000", AUTH_RATE_LIMIT_PER_MINUTE: "500" },
    },
    { command: "npx vite --port 5199 --strictPort", port: 5199, reuseExistingServer: true, env: { VITE_PROXY: "http://localhost:8100" } },
  ],
});
