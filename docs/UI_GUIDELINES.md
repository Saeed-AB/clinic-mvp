# UI and UX Guidelines

## Design foundation
Arabic RTL, IBM Plex Sans Arabic, Tailwind CSS 4, customized shadcn/ui. Source of semantic tokens: src/app/globals.css. Primary #0f766e, background #f6f7f9, surface #fff, base radius 10px. Use semantic financial and visit-status colors; prefer tokens over new hardcoded colors.

## Mandatory component resolution
Existing components → official shadcn/ui → custom implementation.

Search src/components/ui, src/components/shared and feature directories. Reuse or extend existing behavior, variants and styles. If unavailable, check the official shadcn/ui registry (https://ui.shadcn.com/docs/components). Add available components to src/components/ui using existing components.json configuration. Adapt semantic tokens, Arabic RTL, accessibility and responsive behavior; review generated changes and do not overwrite customized primitives. Adding missing official components is approved; unrelated dependencies or alternative UI libraries require approval. If neither source fits, compose existing primitives or justify custom code. Put reusable application components in shared and domain-specific components in feature directories.

## Page composition
Verified references: src/app/(app)/patients/page.tsx and visits/page.tsx. Reuse PageHeader, StatCard, shared filters, Table/Td/Th, Pagination, LoadingRows, ErrorState and EmptyState. Use Button, Input, Select, Card, Sheet, Dialog, Skeleton and cn(). Do not recreate equivalent primitives.

## Sheets and dialogs
Use Sheet for substantial create/edit workflows; right-side RTL and full width on mobile. Use Dialog for focused interactions and confirmations, not native browser confirm. Preserve busy behavior during asynchronous requests.

## Patient workflows (approved product requirements)
Patient creation must reuse the existing new-visit patient form design. Patient selection must reuse the existing patient selection dialog. Direct-service creation opens a sheet from its current page. Exact reusable patient component paths remain to be verified before implementation.

## Loading, errors and empty states
Use existing route-level loading.tsx skeleton and global TopProgressBar. Use LoadingRows for list loading, Button loading for submissions and SheetContent/DialogContent busy where applicable. Use ErrorState with retry for page errors; errorMessage and Sonner toast.error for mutation failures. Keep Arabic error messages and preserve entered values on failure. Distinguish empty datasets from filtered no-results.

## Lists and formatting
Reuse Pagination; preserve repository page size (15) where applicable and reset page when filters change. Use Money, Num, BalanceBadge, DateNav, existing date and digit utilities, tabular numeric alignment and RTL. Preserve responsive behavior and logical spacing.

## Evidence boundary
List patterns and primitives were inspected. Exact patient form layout and reuse paths require further verification. Reported UI inconsistencies are product requirements/audit candidates, not independently verified defects.
