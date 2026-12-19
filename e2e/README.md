# Payment regressions

Use Node 24. From the repository root run `npm install`, `npx playwright install chromium`, then `npm run test:e2e`. On Linux CI use `npx playwright install --with-deps chromium`.

Playwright starts a fresh Next.js build at 127.0.0.1:3011. Keep this port free. The runner copies source into a temporary directory, omits environment files and monitoring instrumentation, substitutes a system font, and selects the in-memory mock repository. It never uses the deployed site or provisions accounts. Tests sign in with the existing mock seed for each role. No database or deployment secrets are required.

## Coverage and boundaries

- Registration and closing use the real local UI, including full payment, read-only state after reload, and a rejected payment on a closed visit.
- The patient-switch test simulates a duplicate response. A separate pair of concurrent HTTP submissions exercises the local duplicate rule and verifies one payment. The double-click test holds the request open to verify the save button is disabled.
- A delayed patient request exercises the settlement loading guard. The closing dialog must show a 2,000 visit remainder separately from a 500 account credit.
- The accounting test compares changes to daily totals, so seeded transactions do not affect expectations. A 500 prepayment, 3,000 charge, 1,000 payment, 10% discount and 1,200 settlement must leave zero balance. Other cases cover historical permissions, tomorrow’s appointment, rejected past registration and logout.
- Direct service tests check required patient, overpayment, discount, remaining amount, resets and the submitted JSON. Only the receipt response is stubbed for this flow because direct receipt storage requires Supabase.

These checks include UI and API scenarios. In-memory concurrency cannot establish PostgreSQL transaction isolation. Verify database races, tenant isolation and direct receipt persistence in a dedicated staging project.
