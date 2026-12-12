# AI Development Guidelines

Maintain existing architecture, business rules, UI consistency and reusable patterns. Do not introduce a pattern merely because it is familiar to the agent.

## Required reading
Read the relevant documents before implementation:
- [Architecture](docs/ARCHITECTURE.md)
- [UI guidelines](docs/UI_GUIDELINES.md)
- [Business rules](docs/BUSINESS_RULES.md)
- [Database](docs/DATABASE.md)

Inspect relevant source files and identify acceptance criteria, comparable features, reusable components, hooks, services, schemas and affected business rules. Resolve material ambiguities. Present a plan and obtain approval for cross-module, financial, permission or database changes.

## Reuse first
Reuse existing forms, components, hooks, services and domain functions. Extend existing abstractions rather than creating parallel ones.

### Mandatory UI component resolution
1. Search existing UI, shared and feature components.
2. Reuse or extend a suitable existing component.
3. Otherwise check the official shadcn/ui registry.
4. If available, add the component to the design system using existing components.json configuration; adapt tokens, RTL and responsive behavior.
5. Otherwise compose existing primitives or justify a custom implementation.

Never skip lookup or overwrite customized components. Adding missing official shadcn/ui components is an approved design-system extension; unrelated dependencies and alternative UI libraries require approval.

## Architecture and UI
Preserve existing service and repository layers. Use useApi for comparable API-backed pages, existing Zustand stores for shared state and existing server authentication, authorization, validation and response helpers. Preserve Arabic RTL, shared patient workflows, loading, error, empty and pagination patterns.

## Business and scope
Never invent business rules or silently change financial calculations or permissions. Preserve patient associations, historical prices, cancellation metadata and tenant boundaries. Never bypass RLS or server authorization. Resolve conflicting implementations before changing behavior. Implement only requested changes; avoid unrelated refactoring, renaming or public contract changes. Database migrations require explicit approval. Do not change documentation to justify unapproved behavior.

## Verification
Run applicable existing checks: npm run typecheck, npm test, npm run build, and lint when configured. Add regression tests for changed business logic and register new test files in the test command. Never claim checks passed unless executed successfully.

## Completion report
Report implemented requirements, reused patterns, changed files, actual verification results, assumptions, blockers and deviations. Explain blockers rather than silently substituting behavior.
