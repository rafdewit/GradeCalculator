import { defineConfig } from '@playwright/test';

// Needs a running local Supabase (`npm run db:start`), .env.local and psql.
export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  use: { baseURL: 'http://localhost:5173' },
  webServer: { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: true },
});
