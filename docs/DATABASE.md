# Database Guidelines

## Evidence and data source
Mock and Supabase PostgreSQL are supported via DATA_SOURCE. Generated types: src/lib/data/supabase/database.types.ts. SQL migrations and verified schema definitions are authoritative for constraints, policies, functions and relationships. Generated types alone do not prove enforcement.

## Initial entity inventory
centers (center settings, currency, numbering), clinics (clinic identity; generated type is read-only), profiles (users/roles), patients, doctors, services, visits, visit_services, payments, payment_methods, opening_balances and audit_log. Generated types reference patients_overview, patient_last_activity and visit_totals. This is not exhaustive.

## Naming and ownership
Database fields use snake_case; application domain models use camelCase. Preserve mappings. Core records have center_id ownership fields. Application Clinic type contains center-like properties; terminology needs clarification, not automatic renaming. Preserve center isolation and do not treat client identifiers as authorization.

## Authentication and RLS
Use existing request-scoped authenticated Supabase client for repository-backed operations. Do not bypass RLS with privileged credentials for ordinary operations. Preserve server authorization. Actual RLS policies remain unverified.

## Safe updates
Use explicit row restrictions on updates. Existing supabase-repository.guard.test.ts checks .eq(), .in() or .match() on repository updates. Never perform unrestricted updates.

## Financial integrity
Preserve integer amounts, historical service snapshots, cancellation metadata and patient associations. Do not replace cancellation with physical deletion without approved rules. Do not independently recalculate authoritative financial values in UI.

## Schema changes
Require explicit approval. Verify constraints, relationships, authorization and tenant isolation; regenerate database types; update mappings and application types; add regression tests and update documentation. Do not manually edit generated types.

## Outstanding verification
Migration inventory, foreign keys and unique constraints, indexes, RLS, functions/triggers, direct-service persistence, financial views, number allocation/concurrency and storage policies. No live database verification was performed in the preliminary audit.
