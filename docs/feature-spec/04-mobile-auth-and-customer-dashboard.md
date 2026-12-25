> **Note (2026-12-25):** The separate mobile app (`apps/mobile`) was removed; the website covers it on phones. Mobile app parts below are history.

# Feature Specification 04 — Mobile Authentication & Customer Dashboard

**Project:** Rent & Nest  
**Platform:** Mobile application  
**Technology:** Expo, React Native, TypeScript, Expo Router  
**Authentication:** Clerk  
**Backend:** Shared Express API  
**Database:** PostgreSQL on Neon through Prisma  
**Status:** Ready for implementation

---

## 1. Objective

Implement a properly structured Rent & Nest mobile application with:

1. Google sign-in and sign-up through the existing Clerk application.
2. Persistent authentication sessions.
3. Secure communication with the existing Express backend.
4. A logged-in customer Explore Dashboard.
5. Real listing data retrieved from the backend and Neon PostgreSQL.
6. Reusable components, hooks, services and types.
7. Appropriate loading, empty, error and unauthenticated states.

This must be a real application feature, not a static UI prototype.

## 2. Existing Project Architecture

The repository is a pnpm/Turborepo monorepo.

Expected application structure:

- `apps/web` — Next.js web application.
- `apps/api` — Express, Node.js and TypeScript backend.
- `apps/mobile` — Expo, React Native and TypeScript mobile application.

The mobile application must use the existing shared backend. Do not create another backend or database.

### Data ownership

- Clerk manages authentication and identity.
- Express verifies Clerk tokens and enforces authorization.
- PostgreSQL on Neon is the source of truth for application data.
- Prisma handles database access.
- The mobile app consumes API responses.
- The mobile app must not connect directly to Neon or Prisma.
- No secrets or privileged credentials may be included in the mobile bundle.

## 3. Authentication

### 3.1 Sign-in

Implement a native mobile authentication experience using the existing Rent & Nest Clerk application.

Required:
- Google sign-in.
- Email/password sign-in if supported by the existing Clerk configuration.
- Sign-up through Clerk.
- Sign-out.
- Authentication loading state.
- Authentication error handling.
- Session persistence across application restarts.

Google authentication must use the supported Clerk Expo/native OAuth flow and correct redirect/deep-link configuration.

Do not implement a custom Google OAuth system or use the web application's authentication components in React Native.

### 3.2 Session handling

- Use the official, currently compatible Clerk Expo SDK.
- Configure secure token caching using an Expo-supported secure storage implementation.
- Do not store session tokens in ordinary AsyncStorage.
- Protect authenticated routes.
- Redirect unauthenticated users to the sign-in screen.
- Restore the authenticated session when the application restarts.
- Handle expired sessions and sign-out correctly.

### 3.3 Application user mapping

After authentication, integrate with the existing Express authentication implementation.

- Send the Clerk session token as a Bearer token.
- Use the existing user bootstrap endpoint if implemented.
- Retrieve the authenticated application user through the existing `/api/v1/auth/me` contract if available.
- Do not create duplicate application users.
- Do not trust user IDs or roles supplied by the mobile client.
- Do not implement a second user-mapping mechanism.

Inspect the existing backend before deciding whether any endpoint changes are required.

## 4. Customer Navigation

Implement a native bottom-tab navigation structure using the existing Expo Router setup.

Required tabs:

1. Explore
2. Saved
3. Bookings
4. Inbox
5. Profile

Use consistent icons, labels and active/inactive states.

Do not break the existing Expo Router navigation structure.

The Explore screen is the default destination after successful authentication.

Other tabs must have appropriate authenticated empty states if their backend features are not yet implemented. Do not fabricate booking, saved-item or message records.

## 5. Explore Dashboard

### 5.1 Header

Display:
- Rent & Nest branding.
- Personalized greeting using authenticated user information when available.
- Profile shortcut.
- Optional location display when a reliable location is available.

Do not request device location without a clear user-facing reason and permission.

### 5.2 Search

Provide a search input for property and venue discovery.

Requirements:
- Search must call the backend.
- Support loading, empty and error states.
- Avoid sending a request for every keystroke without debouncing.
- Preserve search text during navigation where appropriate.
- Do not pretend search is functional if the API does not support it.

### 5.3 Categories

The intended product discovery categories are:

- Homes
- Stays
- Venues
- Activities
- Sports
- Games

Use a reusable category component.

Inspect the existing backend's supported listing types and categories. Do not claim unsupported categories have live listings.

If category metadata is not available through the API, a small typed configuration for navigation labels/icons is acceptable. It must not be used to fabricate listings or business records.

### 5.4 Listing discovery

Display real listing information returned by the Express API.

Where supported by the backend, listing cards should show:
- Listing image.
- Title.
- Location.
- Price and pricing period.
- Listing category/type.
- Rating when available.
- Relevant booking or availability information when available.
- Favourite state when supported.

Requirements:
- Use reusable listing cards.
- Use actual API response types.
- Use Cloudflare R2 media URLs returned by the backend.
- Handle missing images safely.
- Do not invent prices, locations, ratings, availability or provider details.
- Do not use hardcoded sample listing arrays.
- Do not substitute mock records when the database is empty.

If there are no listings, show a useful empty state.

### 5.5 Listing details

If an existing listing-details API and route are available, connect cards to them.

Do not invent a complete booking workflow in this feature. Booking creation, payment and availability rules must follow their own feature specifications.

## 6. API Integration

Inspect the existing API before implementation.

Use existing endpoints and response conventions wherever possible.

Required integration areas:

- Authenticated application-user retrieval.
- Listing discovery.
- Category/type filtering where supported.
- Search where supported.
- Favourites only if the backend supports the operation.

If a required read endpoint is missing:
1. Inspect the existing Prisma schema and migrations.
2. Determine whether the existing data model supports the endpoint.
3. Implement the smallest compatible backend addition if justified.
4. Follow existing route, service, validation and error-handling conventions.
5. Do not introduce duplicate models or unnecessary schema changes.
6. Do not apply destructive migrations or reset the Neon database.

All API requests requiring authentication must include a valid Clerk Bearer token.

## 7. Mobile Project Structure

Use a clear, maintainable structure. Adapt names to existing repository conventions rather than creating duplicate structures.

Suggested structure:

```text
apps/mobile/
├── app/
│   ├── _layout.tsx
│   ├── (auth)/
│   │   ├── _layout.tsx
│   │   ├── sign-in.tsx
│   │   └── sign-up.tsx
│   └── (app)/
│       ├── _layout.tsx
│       └── (tabs)/
│           ├── _layout.tsx
│           ├── explore.tsx
│           ├── saved.tsx
│           ├── bookings.tsx
│           ├── inbox.tsx
│           └── profile.tsx
├── src/
│   ├── components/
│   │   ├── common/
│   │   ├── navigation/
│   │   ├── categories/
│   │   └── listings/
│   ├── features/
│   │   ├── auth/
│   │   ├── discovery/
│   │   └── profile/
│   ├── hooks/
│   ├── services/
│   │   ├── api/
│   │   └── auth/
│   ├── types/
│   ├── constants/
│   └── utils/
├── assets/
├── app.json
├── package.json
└── tsconfig.json
```

This is a proposed structure. Follow existing Expo Router conventions and avoid unnecessary abstraction.

## 8. Design Requirements

Follow `docs/ui-context.md`.

- Use the Rent & Nest Figma design as the source of truth.
- Do not invent approved brand tokens.
- Label any temporary design choices as proposed.
- Use native mobile layouts and interactions.
- Ensure accessible contrast, readable text and appropriate touch targets.
- Use reusable buttons, inputs, cards, loading indicators and empty states.
- Support small mobile screens.
- Avoid copying web-only UI patterns into React Native.

## 9. Configuration and Environment

Provide a safe `.env.example` for mobile configuration.

At minimum, document the API base URL configuration.

Requirements:
- Never commit secrets.
- Never put Clerk secret keys in mobile environment variables.
- Only expose values that are safe for a mobile client.
- Do not hardcode localhost as the physical-device API address.
- Support local development and production API configuration.
- Configure the Expo application scheme and redirect URLs correctly.

## 10. Error and State Handling

Every data-driven screen must support:

- Initial loading.
- Refreshing where appropriate.
- Successful content.
- Empty data.
- API/network errors.
- Authentication expiration.
- Retry actions where useful.

Avoid blank screens and unhandled promise rejections.

## 11. Security

- Verify Clerk tokens through the existing Express authentication middleware.
- Keep authorization decisions on the backend.
- Never trust client-supplied roles, ownership or user IDs.
- Never expose secret keys or database credentials.
- Do not log access tokens or sensitive user data.
- Do not bypass authentication for protected endpoints.
- Validate API data at appropriate boundaries.

## 12. Testing and Verification

Run the relevant checks supported by the repository:

- Mobile TypeScript typecheck.
- Lint and formatting checks.
- Existing mobile tests.
- API tests for any changed backend functionality.
- Expo application startup.
- Authentication route protection.
- Google sign-in flow.
- Session persistence.
- Authenticated API requests.
- Empty listing state.
- Listing display with actual database records.
- API/network failure handling.

Clearly distinguish automated checks from manual tests that require a real device, Clerk credentials or external services.

## 13. Out of Scope

Do not implement:
- Full booking/payment lifecycle.
- Provider dashboard.
- Admin dashboard.
- Listing creation and editing.
- New AI features.
- A separate mobile backend.
- A new database.
- Fake listing data to make the screen look populated.

## 14. Acceptance Criteria

The feature is complete when:

1. The Expo mobile application has a maintainable file/component structure.
2. Users can sign in with Google through the existing Clerk application.
3. Authentication sessions persist securely.
4. Unauthenticated users cannot access protected screens.
5. Authenticated users reach the Explore Dashboard.
6. The mobile app retrieves the authenticated user through the existing backend.
7. Listing information comes from the shared Express API and Neon-backed database.
8. The Explore screen handles loading, empty, error and success states.
9. The bottom navigation works.
10. No hardcoded sample listings or fake business records remain.
11. Existing web, API, database and authentication functionality is preserved.
12. Tests and verification results are reported honestly.

## 15. Implementation Report

At completion, report:

- Files and packages changed.
- Mobile folder structure.
- Clerk integration details.
- Google sign-in configuration and manual verification status.
- API endpoints consumed or added.
- Database changes, if any.
- Commands and tests run with actual results.
- Remaining configuration steps and limitations.
- Git commit status.

Update `docs/progress-tracker.md` with verified progress only.