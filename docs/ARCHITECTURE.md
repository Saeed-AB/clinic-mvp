# Application Architecture

## Evidence and status
Confirmed patterns below come from inspected source files on main. Recommendations are approved development guidelines, not claims that every screen already conforms. Open questions require source verification.

## Stack
Next.js 15, React 19, strict TypeScript, Tailwind CSS 4, customized shadcn/ui (New York), Radix, Zustand, Axios, React Hook Form, Zod, Supabase, Sonner, Sentry and ExcelJS.

## Layers
Primary documented flow: page/component → service → API route handler → repository → data source. Preserve this for existing repository-backed features.

## Folder responsibilities
- src/app/(auth): authentication routes
- src/app/(app): application pages
- src/app/api: API handlers
- src/components/ui: primitives
- src/components/shared: shared application components
- src/components/drawers: drawer workflows
- src/components/visits: visit-specific components
- src/stores: Zustand stores
- src/lib/services: API services
- src/lib/domain: domain logic
- src/lib/data: repository contract and implementations
- src/lib/server: server utilities
- src/lib/types.ts: domain models
- src/lib/format: formatting utilities

This is not an exhaustive directory inventory.

## Conventions
Use strict TypeScript, @/ imports, shared domain types, explicit type imports where appropriate, named domain exports and pure domain functions. Use cn() for class composition.

## Fetching and state
Patients and Visits pages use useApi with service functions and dependency arrays; reload() refreshes data after mutations where established. Reuse this pattern. useDrawers manages drawer actions; useLookups provides shared lookups. Use local React state for temporary state. List filters and pagination live in URL search parameters. Search uses 800ms debounce, toLatinDigits normalization and page reset when filters change. Both pages duplicate URL filter/search logic; a shared hook is a future improvement, not an existing abstraction.

## Forms
React Hook Form and Zod are installed. Use parseBody() for server validation in compatible handlers. Canonical client-side form composition remains unverified.

## API
Reuse src/lib/server/http.ts: handler, parseBody, currentActor, ok, fail. Success: { data }. Failure: { error: { code, message } }; Zod failures may include issues. AppError codes map VALIDATION to 400, UNAUTHORIZED to 401, FORBIDDEN to 403, NOT_FOUND to 404 and CONFLICT to 409; unexpected failures return SERVER/500. General permissions are checked in handlers; state-dependent permissions belong in repositories.

## Repository
src/lib/data/repository.ts defines core operations and PAGE_SIZE=15. getRepository() selects MockRepository or SupabaseRepository via DATA_SOURCE (default mock). Mock uses a shared instance; Supabase uses a request-scoped authenticated client. Preserve this boundary. README and repository comments describing Supabase as future work are outdated.

## Testing
Node test runner with tsx; colocated tests. At audit time npm test explicitly registered four files (16 test cases): balance/permissions, center/scheduling, direct services and scoped update guard. Register new tests until discovery is changed by approval. Tests were inspected, not executed. No dedicated frontend/E2E framework was declared in package.json.

## Open questions
Complete hook/store inventory, client form composition, direct-service persistence, mock/Supabase parity, CI and deployment. Verify before establishing further conventions.
