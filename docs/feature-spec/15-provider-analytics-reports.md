# 15. Provider Analytics Reports

## 1. Overview
**Feature:** Provider Analytics Reports (Module 3 — Feature 3)  
**Owner:** Labiba Rahman Oroni (`feature/labiba-provider-analytics`)  
**Current State:** Placeholder (`"Coming soon"`) at `apps/web/app/admin/reports/page.tsx`  
**Goal:** Replace the placeholder with a full Admin-facing analytics dashboard and backend API that tracks provider performance, listing status breakdowns, booking/inquiry/visit engagement, average ratings, gross booking value, time-series trends, and downloadable CSV reports.

---

## 2. Repo Conventions & Architecture
Follow the existing modular monorepo structure strictly:

- **Backend:** `apps/api/src/modules/analytics/`
  - Register routes in `apps/api/src/modules/index.ts`.
  - Protect all endpoints with the existing admin middleware (`apps/api/src/modules/admin/middleware.ts`).
  - Use existing core utilities in `apps/api/src/core/` (e.g., `db.ts`).
- **Frontend:** `apps/web/features/analytics/` + `apps/web/app/admin/reports/page.tsx`
  - Reuse existing admin shell and UI helpers:
    - `apps/web/features/admin/components/admin-shell.tsx`
    - `apps/web/features/admin/components/admin-ui.tsx`
    - `apps/web/features/admin/components/use-admin-data.ts`
  - Match styling tokens from `apps/web/features/admin/admin.css`.
- **Optional Host View:** Keep `apps/web/app/host/earnings/page.tsx` minimal or reuse summary helpers only if already scoped for host-level access.

---

## 3. Step 1: Inspect Existing Prisma Schema
Before writing queries, inspect `apps/api/prisma/schema` (or `schema.prisma`) and existing modules (`admin`, `listings`, `bookings`, `inquiries`, `visits`, `reviews`, `host`).

**Rules:**
- Do **not** invent fields, tables, or status enums that do not exist in the Prisma schema.
- Verify exact field names for:
  - Provider / Host relation on listings
  - Listing status enum values (`DRAFT`, `PENDING`, `PUBLISHED`, `REJECTED`, `ARCHIVED`, etc.)
  - Booking status enum values and price/amount fields (BDT)
  - Inquiry, Visit, Review (`rating`), and Favourite relations
  - Timestamp fields (`createdAt`) for date-range filtering and trend buckets

---

## 4. Step 2: Backend Module (`apps/api/src/modules/analytics/`)

### 4.1 File Structure
```text
apps/api/src/modules/analytics/
├── validation.ts      # Zod query schemas (period, from, to, providerId, listingType)
├── service.ts         # Prisma aggregation logic & CSV formatter
├── routes.ts          # Express routes protected by admin middleware
└── analytics.test.ts  # Unit tests for filtering, zero-states, math, CSV escaping