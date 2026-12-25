> **Note (2026-12-25):** The separate mobile app (`apps/mobile`) was removed; the website covers it on phones. Mobile app parts below are history.

# Feature Spec 07: Property Photo & Video Upload System (Cloudflare R2 + Listing Integration)

- **Status:** Ready for Implementation
- **Target Apps:** `apps/api` (`@rent-nest/api`), `apps/web` (`@rent-nest/web`)
- **Depends On:** Feature Spec 06 (`Long-Term Rental Listings`)

---

## 1. Objective & Scope
Enable verified property providers (`UserRole.PROVIDER` with an active `ProviderProfile`) to upload, reorder, set a primary cover photo, and delete **Photos and Videos** (`ListingMedia`) for their listings using **Cloudflare R2** presigned direct uploads, and connect this media workflow seamlessly to the existing Provider Dashboard (`/dashboard/listings/page.tsx`) as well as public discovery cards, listing detail pages, and the interactive map (`/map`).

### In Scope
1. **Exact Database Schema Alignment (`apps/api/prisma/schema.prisma`):**
   - Use the existing `ListingMedia` model and `MediaType` enum (`IMAGE`, `VIDEO`) without altering `schema.prisma` or creating migrations:
     - `id` (`String @id @default(uuid())`)
     - `listingId` (`String @map("listing_id")`)
     - `storageKey` (`String @unique @map("storage_key")`)
     - `fileUrl` (`String? @map("file_url")`)
     - `mediaType` (`MediaType @map("media_type")`)
     - `isPrimary` (`Boolean @default(false) @map("is_primary")`)
     - `displayOrder` (`Int @default(0) @map("display_order")`)
     - `createdAt` (`DateTime`)
2. **Cloudflare R2 Storage & Presigned Upload Flow (`apps/api`):**
   - Use `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner` configured for Cloudflare R2 (`https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, region `"auto"`).
   - Required R2 environment variables (read gracefully so API startup and unit tests work with an injectable/mockable storage client when R2 env vars are absent):
     - `R2_ACCOUNT_ID`
     - `R2_ACCESS_KEY_ID`
     - `R2_SECRET_ACCESS_KEY`
     - `R2_BUCKET_NAME`
     - `R2_PUBLIC_BASE_URL` (e.g., `https://pub-xxxx.r2.dev`)
   - **Validation & Limits:**
     - Allowed Image MIME types: `image/jpeg`, `image/png`, `image/webp` — max **10 MB** (`10 * 1024 * 1024` bytes).
     - Allowed Video MIME types: `video/mp4`, `video/webm` — max **50 MB** (`50 * 1024 * 1024` bytes).
     - Per-listing limits: max **15 total media items** per listing, and max **2 videos** (`MediaType.VIDEO`) per listing.
   - **Authorization & Editability Rules:**
     - Only the owning `PROVIDER` (verified via `requireClerkSession` + `UserRoleAssignment` `PROVIDER` + `ProviderProfile`) can manage media on their listing (`403 FORBIDDEN` otherwise, `404 LISTING_NOT_FOUND` if missing).
     - Media modifications are permitted only when listing status is `DRAFT` or `REJECTED` (return `409 LISTING_NOT_EDITABLE` for `PUBLISHED`, `PENDING_REVIEW`, or `ARCHIVED`).
   - **Backend Endpoints (`apps/api/src/listings/routes.ts` & `service.ts`):**
     1. **`POST /api/v1/listings/:id/media/presign`** (Protected — `requireClerkSession`)
        - Request body: `{ fileName: string, contentType: string, sizeBytes: number }`.
        - Validates provider ownership, editable listing status (`DRAFT`/`REJECTED`), MIME type, byte size limit, and existing media count (`< 15` total, `< 2` videos).
        - Generates a safe unique `storageKey` (`listings/${listingId}/${randomUUID()}-${sanitizedFileName}`), a short-lived presigned `PUT` URL (e.g., 15 minutes), and the final `fileUrl` (`${R2_PUBLIC_BASE_URL}/${storageKey}`).
        - Returns `200 OK` with `{ uploadUrl, storageKey, fileUrl, mediaType, expiresInSeconds }`.
     2. **`POST /api/v1/listings/:id/media`** (Protected — `requireClerkSession`)
        - Request body: `{ storageKey: string, fileUrl: string, mediaType: "IMAGE" | "VIDEO", isPrimary?: boolean }`.
        - Validates that `storageKey` starts with `listings/${listingId}/` (prevents cross-listing key injection), re-checks total/video limits, and persists the `ListingMedia` row inside `prisma.$transaction`:
          - Assigns `displayOrder` = next sequential index (`max(displayOrder) + 1`, or `0` if first).
          - If `mediaType === "IMAGE"` and the listing currently has no `isPrimary: true` image (or `isPrimary: true` was requested), ensures that image is set to `isPrimary: true` and any other items on that listing have `isPrimary: false`. (Videos cannot be primary cover images).
        - Returns `201 Created` with the created `ListingMedia` item.
     3. **`PATCH /api/v1/listings/:id/media/reorder`** (Protected — `requireClerkSession`)
        - Request body: `{ items: Array<{ id: string, displayOrder: number, isPrimary?: boolean }> }`.
        - Validates all `id`s belong to `listingId`, enforces at most one `IMAGE` with `isPrimary: true` (never a `VIDEO`), and updates `displayOrder` and `isPrimary` atomically in `prisma.$transaction`.
        - Returns `200 OK` with updated `media` array ordered by `displayOrder` ascending.
     4. **`DELETE /api/v1/listings/:id/media/:mediaId`** (Protected — `requireClerkSession`)
        - Verifies ownership and editable status (`DRAFT`/`REJECTED`), deletes the `ListingMedia` record from PostgreSQL, deletes the object from Cloudflare R2 (`DeleteObjectCommand` via storage service), re-normalizes `displayOrder` (`0, 1, 2...`), and if the deleted item had `isPrimary: true`, promotes the lowest-`displayOrder` remaining `IMAGE` to `isPrimary: true`.
        - Returns `200 OK` with remaining ordered `media`.
   - **Listing Read Endpoints Integration:**
     - Ensure `GET /api/v1/listings`, `GET /api/v1/listings/:id`, and `GET /api/v1/listings/me` return `media` ordered by `displayOrder` ascending (with primary image first or clearly flagged via `isPrimary: true`).
3. **Web Frontend Connection (`apps/web`):**
   - **Provider Dashboard Connection (`apps/web/app/dashboard/listings/page.tsx`):**
     - Connect a dedicated `MediaManager` component (`apps/web/components/listings/media-manager.tsx`) directly into `/dashboard/listings/page.tsx`:
       - **Create Draft Flow:** When a provider submits the "Create Draft" form, automatically transition the newly created listing into active edit/selected mode on the page and scroll/focus into the **Photos & Videos** upload section so they can immediately upload media to that draft.
       - **Edit Draft/Rejected Flow:** When editing any existing `DRAFT` or `REJECTED` listing, display its current `media` grid alongside/below the listing details form.
       - **Uploader & Controls:** Support drag-and-drop and multi-file selection (`image/jpeg,image/png,image/webp,video/mp4,video/webm`), client-side file type/size validation before presigning, per-file upload progress indicator (presign -> `PUT` to R2 -> confirm `POST /media`), "Set as Cover" button (`isPrimary`), move left/right or up/down reordering (`PATCH /media/reorder`), and delete button (`DELETE /media/:mediaId`).
       - Note clearly in the UI if R2 upload fails due to missing R2 credentials in local dev, surfacing clean API error messages without crashing the page.
   - **Public Discovery, Detail & Map Connection (`apps/web`):**
     - Inspect existing public listing browse/card components, `/listings/[id]` detail page, and `/map` components:
       - Show the primary cover image (`media.find(m => m.isPrimary && m.mediaType === "IMAGE")?.fileUrl ?? media.find(m => m.mediaType === "IMAGE")?.fileUrl`) on listing cards and interactive map popups, falling back cleanly when a listing has no photos.
       - Render a full photo & video gallery on the public listing detail page (`/listings/[id]`) supporting image switching and HTML5 `<video controls playsInline>` playback for `VIDEO` items.
4. **Automated Tests (`apps/api`):**
   - Add unit and mocked route tests (`apps/api/src/listings/media.test.ts`) using `node:test` covering:
     - MIME type & file size validation (reject >10MB image, >50MB video, invalid MIME types).
     - Per-listing quota limits (reject 16th item, reject 3rd video).
     - Provider authorization (`403` for non-owners/customers) and status guard (`409 LISTING_NOT_EDITABLE` on `PUBLISHED` listings).
     - Automatic first-image `isPrimary: true` assignment, reordering/cover switching, and primary promotion on delete.

### Out of Scope (Do Not Touch)
- Do **not** modify `apps/api/prisma/schema.prisma` or generate Prisma migrations.
- Do **not** modify `apps/mobile` in this spec.
- Do **not** route binary file uploads through Express multipart memory/disk buffers; use the Cloudflare R2 presigned URL flow specified above.

---

## 2. Files to Create / Modify
- **Backend (`apps/api`):**
  - `apps/api/package.json` (Add `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner`)
  - `apps/api/.env.example` (Document `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_BASE_URL`)
  - `apps/api/src/listings/r2-storage.ts` (New — Cloudflare R2 S3-compatible client, presigned `PUT` generator, object deletion helper, and MIME/size validator)
  - `apps/api/src/listings/service.ts` (Add `createMediaPresignedUpload`, `confirmListingMediaUpload`, `reorderListingMedia`, `deleteListingMedia`; ensure `media` ordered by `displayOrder` asc is included in listing responses)
  - `apps/api/src/listings/routes.ts` (Register `POST /:id/media/presign`, `POST /:id/media`, `PATCH /:id/media/reorder`, `DELETE /:id/media/:mediaId`)
  - `apps/api/src/listings/media.test.ts` (New — unit and route tests for R2 media workflows)
- **Frontend (`apps/web`):**
  - `apps/web/lib/api.ts` (Add `ListingMediaItem` type and `presignListingMedia`, `confirmListingMedia`, `reorderListingMedia`, `deleteListingMedia` API helpers)
  - `apps/web/components/listings/media-manager.tsx` (New — Cloudflare R2 direct upload dropzone, progress state, cover badge/selector, reorder controls, and delete UI)
  - `apps/web/app/dashboard/listings/page.tsx` (Connect `MediaManager` into both post-create draft flow and draft/rejected edit flow)
  - Existing public listing cards, `/listings/[id]` detail page, and `/map` popup components (Display primary cover photo and detail photo/video gallery)
- **Docs:**
  - `docs/progress-tracker.md` (Update Photo & Video Upload System status upon completion)

---

## 3. Definition of Done (Verification Checklist)
1. `pnpm --filter @rent-nest/api test` passes with **0 failures** (including all new R2 media tests).
2. `pnpm --filter @rent-nest/api build` compiles cleanly with **0 TypeScript errors**.
3. `pnpm typecheck` and `pnpm --filter @rent-nest/web build` pass with **0 errors**.
4. `/dashboard/listings` seamlessly connects listing creation/editing with `MediaManager` (presign -> direct upload -> confirm -> reorder/cover -> delete), and public listing cards, detail view, and `/map` render uploaded cover images and videos.
5. `docs/progress-tracker.md` is updated accurately.