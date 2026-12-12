# Business Rules

## Evidence
Confirmed rules derive from src/lib/types.ts, domain/balance.ts, domain/permissions.ts, direct.ts and inspected tests. Approved product requirements are labeled separately. Do not infer unresolved rules.

## Patients
Patient files contain file number, name, gender, optional birth year, phone, area and notes. Age is entered and represented as calculated birth year. Changing existing file numbers is admin-only according to can().

## Visits and services
Statuses: scheduled, open, completed, cancelled. Open and completed visits count in the core balance; scheduled and cancelled do not. Exact transitions require repository verification. Service catalog has default prices; visit service names and prices are historical snapshots. Cancelled services are excluded. Discounts may be entered as amount or percentage, stored as monetary amounts and capped at active service total.

## Payments and balances
Visit payments and general settlements are distinct; settlements have no visit association. Cancelled payments are excluded. Core balance = eligible visit totals after discounts + active opening balances − active payments. Positive means debt, zero settled, negative credit. Monetary amounts are integers. Core balance.ts does not include direct receipts; authoritative combined calculation requires verification.

## Direct services
directSchema requires patient UUID, non-empty name, 1–50 service lines and nonnegative integer amounts. Clinic and doctor may be null. Partial and zero payment are supported; positive payment requires a method. Paid cannot exceed net receipt total. Cancelled receipts are excluded from summary totals. Editing and cancellation require revisions; cancellation schema requires a reason. Receipt.patient_id remains nullable; legacy compatibility is a possible explanation, not confirmed.

Approved product requirement: direct services must appear in associated patient financial history.

## Permissions
Roles: admin and receptionist. can() reserves file-number changes, visit cancellation, opening balances, debt exports, historical closing, settings and imports for admin. Receptionists cannot modify completed visit services, discounts or visit payments, or cancel completed visit payments. General settlement cancellation has separate context. Preserve server-side enforcement; this is not a complete audit of database policies.

## Scheduling and closing
Tests cover overnight schedules, week boundaries, center closure exceptions and clinic-specific service availability. DailyClosing includes visits, discounts, collections, debts, methods, doctors and transactions, with direct services and settlements represented. Exact aggregation and date boundaries need verification; visit dates are documented as Aden dates.

## Unresolved rules
Authoritative combined balance, center/clinic/department terminology, queue scope (Visits page comment differs from center-mode condition), direct-service edit/cancel permissions, historical currency handling and exact visit transitions. Do not implement assumptions without approval.
