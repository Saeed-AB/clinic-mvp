# Payment regressions

Use Node 24. From the repository root run `npm install`, `npx playwright install chromium`, then `npm run test:e2e`. On Linux CI use `npx playwright install --with-deps chromium`.

Playwright starts a fresh Next.js build at 127.0.0.1:3011. Keep this port free. The runner copies source into a temporary directory, omits environment files and monitoring instrumentation, substitutes a system font, and selects the in-memory mock repository. It never uses the deployed site or provisions accounts. Tests sign in with the existing mock seed for each role. No database or deployment secrets are required.

The duplicate error is simulated to isolate the form reset. The delayed settlement test holds the actual local patient request until the disabled state is verified. Direct service coverage stops before persistence because direct receipts require Supabase. Daily closing coverage checks the label only. These tests do not replace a staging reconciliation.
