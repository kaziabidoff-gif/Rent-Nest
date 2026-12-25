> **Note (2026-12-25):** The separate mobile app (`apps/mobile`) was removed; the website covers it on phones. Mobile app parts below are history.

# 03 — Dashboard Feature Specification

**Project:** Rent & Nest  
**Feature:** Dashboard and Discovery Experience  
**Suggested filename:** `03-dashboard.md`  
**Status:** Approved product direction; detailed implementation requirements  
**Primary platform:** Web (Next.js)  
**Secondary platform:** Mobile (Expo / React Native)  
**Target market:** Bangladesh  
**Currency:** BDT  
**Timezone:** Asia/Dhaka (UTC+6)

---

## 1. Feature Overview

The Dashboard feature provides users with a central interface for discovering properties, venues and experiences and accessing their account activities.

Rent & Nest is not limited to property rental discovery. The dashboard is intended to become a unified discovery marketplace where customers can find places to live, places to stay, venues to visit, activities to enjoy, sports facilities and games.

The dashboard will provide category-based navigation, search, featured content, listing recommendations and access to user-specific features.

The primary post-login destination will be the **Explore Dashboard**.

### Product tagline (proposed)

"Find a place. Discover an experience. Make memories."

## 2. Objectives

- Provide a unified discovery experience for all supported marketplace categories.
- Make property and venue discovery clear and trustworthy.
- Allow users to access search and category-specific discovery quickly.
- Present relevant listing information, including price, location, facilities and availability.
- Provide easy access to favourites, bookings, inquiries and account information.
- Give providers and administrators access to their respective management workspaces.
- Maintain a consistent experience across web and mobile applications.

## 3. User Roles

### 3.1 Customer / Tenant / Booker

Customers use the Explore Dashboard to:

- Discover properties, venues and experiences.
- Search and filter available listings.
- View listing and experience details.
- Save favourites.
- Access inquiries and property visits.
- View and manage bookings.
- Access payment history.
- View notifications and reviews.
- Manage their profile.

### 3.2 Property Owner / Venue Provider

Providers use a separate management dashboard to:

- Manage their listings.
- Upload and manage listing media.
- Manage pricing and availability.
- Handle customer inquiries and booking requests.
- Manage bookings.
- View provider analytics.
- Manage their provider profile.

Provider access and publishing permissions must follow backend-controlled provider verification and authorization rules.

### 3.3 Administrator

Administrators use a protected dashboard to:

- Manage users and access.
- Review and verify providers.
- Moderate listings and content.
- Manage reports.
- Oversee platform activity.

Admin permissions must be enforced by the backend.

## 4. Dashboard Types

The application will have three role-specific dashboard experiences.

| Dashboard | Primary purpose |
|---|---|
| Customer Explore Dashboard | Discover marketplace listings and manage customer activities |
| Provider Dashboard | Manage listings, availability, inquiries, bookings and analytics |
| Admin Dashboard | Manage users, providers, moderation and platform activity |

The dashboard displayed to an authenticated user must reflect their authorized application role.

The Customer Explore Dashboard is the first implementation priority.

## 5. Customer Explore Dashboard

### 5.1 Entry Point

- The Explore Dashboard is the default destination after successful customer sign-in.
- Existing authenticated sessions should be handled without unnecessary repeated login.
- Unauthenticated users must be directed through the existing Clerk authentication flow when accessing protected customer functionality.
- Public discovery access should follow the application's existing public-route policy.

### 5.2 Header and Navigation

The desktop header should contain:

- Rent & Nest logo.
- Explore.
- My Bookings.
- Saved.
- Inbox.
- User profile menu.

The profile menu should provide access to:

- My Profile.
- My Dashboard.
- My Bookings.
- My Inquiries.
- My Visits.
- Saved Items.
- Payments.
- Notifications.
- Settings.
- Sign Out.

Navigation items must reflect the user's permissions and implemented features.

### 5.3 Welcome Section

Display a welcoming heading:

**"Find your next experience."**

Supporting text:

"Discover places to stay, spaces to play and things to do."

The section should introduce the marketplace and direct users toward the main search experience.

### 5.4 Search Section

Provide a prominent unified search interface.

Common search inputs:

- Location.
- Category.
- Date or date range, where applicable.
- Guests or group size, where applicable.

The search experience must adapt to the selected category.

Examples:

| Category | Search considerations |
|---|---|
| Homes | Location, rental price, bedrooms and property type |
| Stays | Location, check-in, check-out and guests |
| Venues | Location, event date, venue type and capacity |
| Activities | Location, activity type, date and group size |
| Sports | Location, sport, facility and time slot |
| Games | Location, game type, duration and group size |

Search inputs must be validated and submitted through the shared Express API.

The frontend must not be treated as the authoritative search or filtering layer.

### 5.5 Category Navigation

Display six main discovery categories:

1. Homes
2. Stays
3. Venues
4. Activities
5. Sports
6. Games

Each category must have:

- A recognizable icon.
- A clear label.
- An active/selected state.
- A navigation destination.
- Responsive behaviour.

Selecting a category should open the corresponding discovery results and allow category-specific filters.

**Scope note:** Homes, short-term venues and stays are supported by the existing documented project scope. Activities, Sports and Games are an approved product expansion for the dashboard direction. Their detailed listing, availability, booking and payment requirements must be defined before implementing their full transactional workflows.

### 5.6 Featured Discovery

Display selected featured listings or experiences.

Each featured item may contain:

- Main image.
- Listing or experience title.
- Category.
- Location.
- Price, where applicable.
- Relevant descriptive information.

Featured content must be sourced from the backend.

Do not use hardcoded demonstration listings as the production data source.

### 5.7 Popular Near You

Display listings and experiences relevant to the user's selected or available location.

Card information may include:

- Image.
- Title.
- Category.
- Location.
- Price and pricing unit.
- Rating and review count, when available.
- Favourite action.

Location-based results should use the existing discovery and location architecture.

Do not invent ratings, availability, distance or listing information.

### 5.8 Trending Experiences

Provide a section for popular or curated experiences.

The content may include supported marketplace categories.

If actual popularity data is not available, the section must be treated as curated content rather than presenting fabricated popularity statistics.

### 5.9 Sports and Games Discovery

Provide dedicated discovery sections for sports facilities and games.

These sections should help users find relevant facilities, activities and recreational spaces.

Category-specific booking functionality will be implemented only after the corresponding domain and booking requirements have been approved.

### 5.10 Recommended for You

Display relevant recommendations based on available user and listing information.

Recommendations must not be described as personalized unless an actual recommendation mechanism or suitable data supports that behaviour.

Until then, use curated or popular listings.

### 5.11 Recently Viewed

Allow users to revisit recently viewed listings or experiences when the required feature and persistence mechanism are available.

### 5.12 Footer

Include:

- About Rent & Nest.
- Contact and Help.
- Terms and Conditions.
- Privacy Policy.
- Become a Provider.
- Relevant social links.

---

## 6. Customer Account Dashboard

The customer account dashboard is separate from the Explore discovery page.

It provides access to the customer's marketplace activities.

### Sections

**Overview**
- Upcoming bookings.
- Pending inquiries.
- Recent activity.
- Saved item summary.

**My Bookings**
- Booking history.
- Upcoming bookings.
- Booking details.
- Booking status.
- Cancellation actions where permitted.

**My Inquiries**
- Long-term rental inquiries.
- Inquiry status.
- Provider communication where supported.

**My Visits**
- Scheduled property visits.
- Visit details and status.

**Saved Items**
- Favourite properties, venues and supported experiences.

**Payments**
- Transaction history.
- Payment status.
- Relevant payment details.

**Notifications**
- Booking updates.
- Inquiry updates.
- Payment updates.
- Other platform notifications.

**Reviews**
- Eligible reviews and ratings.

**Profile and Settings**
- Personal profile.
- Account preferences.
- Relevant account settings.

All customer-specific data must be retrieved using the authenticated user's identity established by the backend.

---

## 7. Provider Dashboard

The provider workspace should contain:

- Overview.
- My Listings.
- Add Listing.
- Listing Media.
- Pricing.
- Availability.
- Booking Requests.
- Inquiries.
- Messages, when supported.
- Analytics.
- Provider Profile.
- Settings.

Providers should only access and manage resources they own or are authorized to manage.

Publishing permissions must follow the provider verification policy.

---

## 8. Admin Dashboard

The admin workspace should contain:

- Overview.
- User Management.
- Provider Management.
- Provider Verification.
- Listing Management.
- Content Moderation.
- Reports.
- Booking Oversight.
- Payment Oversight.
- Platform Activity.

Administrative actions must be protected by backend authorization and must not rely on frontend visibility alone.

---

## 9. Listing and Experience Cards

Create reusable discovery cards for marketplace listings.

### Common information

- Image or media preview.
- Title.
- Category.
- Location.
- Price and pricing unit, where applicable.
- Rating and review count, when available.
- Favourite action.

### Category-specific information

| Category | Possible card details |
|---|---|
| Homes | Monthly rent, bedrooms, bathrooms and property type |
| Stays | Nightly price and guest capacity |
| Venues | Venue type, capacity and pricing |
| Activities | Activity type, duration and group size |
| Sports | Sport type, facility and session pricing |
| Games | Game type, duration and group capacity |

Not every field is mandatory for every category.

The card should display only information relevant to its listing type and available API data.

---

## 10. Visual Design Requirements

### 10.1 Design Direction

The approved direction is:

**Warm, premium, welcoming and image-led marketplace design.**

Airbnb and similar applications may be used as inspiration for general usability and discovery patterns.

Do not copy their logos, branding, proprietary assets or exact interface layouts.

### 10.2 Design Source of Truth

The Rent & Nest Figma file is the canonical visual source.

The following remain open until approved Figma details are available:

- Exact brand colours.
- Typography.
- Spacing scale.
- Border radii.
- Shadows and elevation.
- Logo and assets.
- Icon conventions.
- Component library.
- Motion rules.

Do not invent permanent brand tokens.

Any implementation suggestion not defined in Figma must be marked PROPOSED and centralized so it can be updated later.

### 10.3 Design Principles

- Clear visual hierarchy.
- Readable typography.
- Consistent spacing.
- Accessible colour contrast.
- Responsive layouts.
- Reusable components.
- Predictable navigation.
- Image-led discovery.
- Subtle and purposeful interactions.
- Clear booking and payment status indicators.

---

## 11. Responsive Behaviour

### Desktop

- Full navigation header.
- Prominent search interface.
- Category navigation.
- Multi-column discovery grid.
- Spacious content sections.

### Tablet

- Compact navigation.
- Responsive search.
- Reduced grid columns.
- Scrollable category navigation when required.

### Mobile Web

- Compact header.
- Touch-friendly search and filters.
- Horizontally scrollable category navigation.
- Responsive listing cards.
- Bottom navigation where appropriate.

### Native Mobile

The Expo application must follow native interaction and navigation conventions.

Do not assume web-only hover behaviour or browser APIs are available in React Native.

Essential information and actions must remain accessible on smaller screens.

---

## 12. UI States and Accessibility

All applicable dashboard components must handle:

- Loading.
- Skeleton loading.
- Empty results.
- API errors.
- Network failures.
- Successful actions.
- Disabled actions.
- Authentication loading.
- Unauthorized access.
- Form validation errors.

Accessibility requirements:

- Semantic elements.
- Keyboard navigation on web.
- Visible focus states.
- Accessible labels.
- Appropriate colour contrast.
- Usable touch targets.
- Screen-reader-friendly controls.

Consequential actions such as booking cancellation, payment and listing deletion must require appropriate confirmation.

---

## 13. Technical Architecture and Integration

The dashboard must follow the existing Rent & Nest architecture.

### Frontend

- Next.js.
- React.
- TypeScript.

### Backend

- Node.js.
- Express.js.
- TypeScript.

### Database

- PostgreSQL on Neon.
- Prisma ORM.

### Authentication

- Clerk.

### Other integrations

- Cloudflare R2 for media.
- Leaflet and OpenStreetMap for web maps.
- Nominatim for geocoding.
- Overpass for nearby facilities.
- Google Gemini for approved AI features.
- Resend for transactional emails.
- SSLCommerz as the initial payment gateway candidate.

### Architecture rules

1. Web and mobile clients use the shared Express API for application data and business operations.
2. PostgreSQL remains the source of truth for application data.
3. Express owns business logic, validation and authorization.
4. Clerk manages authentication; application roles are controlled by the backend.
5. Never trust client-supplied roles, ownership, prices or payment states.
6. Keep privileged credentials and server-only operations out of client bundles.
7. Use database-backed data for core CRUD.
8. Do not introduce another database or unnecessary microservices.
9. Preserve the existing monorepo and repository conventions.
10. Use Prisma migrations for approved database changes.

---

## 14. Security and Authorization

- Verify Clerk authentication tokens through the backend.
- Enforce role-based authorization in Express.
- Verify resource ownership before returning or modifying customer and provider resources.
- Protect admin routes and operations.
- Do not expose private user information to other customers.
- Validate search parameters and request payloads.
- Avoid exposing internal errors and secrets.
- Do not rely on hidden UI elements for access control.

The frontend may hide unauthorized navigation options for usability, but the backend must enforce all permissions.

---

## 15. Implementation Scope

### Initial Dashboard Release

The first implementation should include:

1. Responsive dashboard layout.
2. Authenticated header and navigation.
3. Welcome section.
4. Unified search interface.
5. Six category navigation items.
6. Featured discovery section.
7. Popular listings section.
8. Reusable discovery cards.
9. Customer account navigation.
10. Loading, empty and error states.
11. Responsive desktop, tablet and mobile web layouts.

### Subsequent Implementation

- Backend-connected category discovery.
- Search and category-specific filters.
- Listing and experience details.
- Saved items.
- Customer booking and inquiry pages.
- Location-based discovery.
- Provider dashboard.
- Admin dashboard.
- Expanded Activities, Sports and Games listing and booking workflows.

Do not implement unapproved database or booking changes as part of the initial dashboard UI work.

---

## 16. Acceptance Criteria

The initial dashboard feature is considered complete when:

1. An authenticated customer is directed to Explore after sign-in.
2. The existing Clerk session works after refresh.
3. The navigation reflects the authenticated account state.
4. All six categories are visible and accessible.
5. Category navigation opens the appropriate discovery route.
6. Search controls are responsive and usable.
7. Reusable discovery cards display API-backed data.
8. Listing information is not fabricated.
9. Loading, empty and error states are implemented.
10. Customer account navigation is available.
11. Desktop, tablet and mobile web layouts work.
12. Backend authorization remains authoritative.
13. Existing API and Neon integration continue to work.
14. No secrets are committed or exposed.
15. Type checking, linting and relevant tests pass.

---

## 17. Dependencies and Open Decisions

### Design dependencies

- Approved Figma URL.
- Approved dashboard frame.
- Brand assets.
- Final design tokens.
- Icon and component conventions.

### Product and technical dependencies

- Existing discovery API contracts.
- Category and listing data model.
- Search and filtering API behaviour.
- Featured and trending content selection.
- Location preference and location permission behaviour.
- Recently viewed persistence.
- Recommendation strategy.
- Provider verification policy.
- Role-based dashboard routing.

### Expanded category requirements

Activities, Sports and Games require separate decisions for:

- Listing attributes.
- Provider requirements.
- Availability.
- Time slots and duration.
- Capacity and participant limits.
- Booking lifecycle.
- Pricing.
- Payment timing.
- Cancellation and refund rules.

These decisions must be documented before implementing their complete booking workflows.

---

## 18. Implementation Completion Report

When implementation is complete, report:

1. Files and packages changed.
2. Dashboard components and routes created.
3. API endpoints integrated.
4. Database changes, if any.
5. Authentication and authorization behaviour.
6. Responsive behaviour verified.
7. Tests and checks actually executed.
8. Known limitations and unresolved decisions.
9. Suggested next feature.

Update `docs/progress-tracker.md` with verified progress before completing the development session.

**Final product direction:** A warm, premium, unified discovery marketplace with six categories and Explore as the default post-login experience.