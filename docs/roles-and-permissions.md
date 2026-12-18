# Rent & Nest — Roles and Permissions

**Status:** Proposed authorization policy  
**Project:** Rent & Nest  
**Last updated:** 2026-12-08

## 1. Purpose

Define application roles, permissions, resource ownership and authorization rules across the web application, mobile application and shared Express API.

The backend is the authority for all permission decisions. Hiding a button or page in the frontend does not replace backend authorization.

## 2. User Roles

Rent & Nest has three primary application roles:

| Role | Description |
|---|---|
| CUSTOMER | Discovers listings, manages favourites, sends inquiries, schedules visits and makes short-term bookings. |
| PROVIDER | Manages property/venue listings, media, availability, inquiries and bookings. |
| ADMIN | Manages platform users, provider verification, moderation and administrative operations. |

A user may have multiple role assignments, as supported by the database design.

Role names and assignments must be stored and managed as trusted application data.

## 3. Authentication and Identity

- Clerk handles authentication and identity.
- Express verifies Clerk tokens on protected API requests.
- The backend resolves the authenticated Clerk identity to the corresponding application user.
- The application user ID must come from the verified server-side identity mapping.
- Never trust a user ID, role or ownership value supplied by the client.
- A missing or invalid authentication token must not grant protected access.

## 4. Permission Matrix

| Capability | Customer | Provider | Admin |
|---|:---:|:---:|:---:|
| Browse published listings | Yes | Yes | Yes |
| Manage own profile | Yes | Yes | Yes |
| Manage favourites | Yes | No | No |
| Send rental inquiries | Yes | No | No |
| Request property visits | Yes | No | No |
| Manage own provider profile | No | Yes | No |
| Create and manage own listings | No | Yes | Yes* |
| Upload listing media | No | Yes | Yes* |
| Manage listing availability | No | Yes | Yes* |
| Respond to inquiries | No | Yes | Yes* |
| Manage provider bookings | No | Yes | Yes* |
| Create customer bookings | Yes | No | No |
| Make booking payments | Yes | No | No |
| Submit eligible reviews | Yes | No | No |
| Verify providers | No | No | Yes |
| Moderate listings and content | No | No | Yes |
| Manage platform users | No | No | Yes |
| Access administrative reports | No | No | Yes |

`*` Admin access is for authorized administrative operations, not ordinary provider activity.

This matrix defines intended capabilities. Exact restrictions and administrative workflows must be finalized in relevant feature specifications.

## 5. Resource Ownership

The backend must verify ownership before allowing resource modifications.

Examples:

- A customer can modify their own profile and favourites.
- A customer can access their own inquiries, visits, bookings and payments.
- A provider can manage only listings belonging to their provider profile.
- A provider can respond only to inquiries associated with their listings.
- A provider can manage only bookings associated with their listings.
- An admin can perform explicitly authorized moderation and administrative actions.

Knowing another resource's UUID must never grant access to it.

## 6. Provider Verification

Provider verification is separate from authentication.

- A user may authenticate without being a verified provider.
- Provider-specific actions require the appropriate provider role.
- Publishing eligibility must follow provider verification policy.
- Unverified providers must not bypass publishing restrictions through direct API requests.
- Verification decisions and administrative changes should be auditable.

### Host application flow (feature 11)
Anyone signed in may apply to host; hosting covers spaces, venues, activities, skills and experiences.
- **States** (`hostStatus` from `/auth/bootstrap`): `NONE` (never applied, including a profile auto-created by drafting a listing), `PENDING`, `REJECTED` (admin note shown, may re-apply) and `VERIFIED`.
- **Apply:** `POST /api/v1/host/application` with hosting types, bio, city, area, phone and a private ID/photo. It notifies every active admin. A second submission while `PENDING` or after approval returns 409.
- **Decide:** an admin approves, rejects (note required) or resets the application. Approval grants `PROVIDER`; the decision is notified and written to the audit log.
- **Modes:** the header's Host Mode and Admin buttons are navigation only. The web guards `/host/*` for UX; the API still requires the `PROVIDER` role and a `VERIFIED` profile for host actions, and `ADMIN` for `/api/v1/admin/*`.
- **Admin audit:** every admin write records one row in `admin_audit_logs` in the same transaction. The API offers read-only access (`GET /api/v1/admin/audit`); nothing edits or deletes rows.

**OPEN:** Define which actions pending, rejected, suspended and verified providers can perform. Creating draft listings is still allowed before approval (it auto-creates a PENDING profile); only the web guards it.

## 7. Role Assignment Rules

- Users must not grant themselves ADMIN or PROVIDER privileges through client requests.
- Role assignment must happen through trusted backend workflows.
- Provider role assignment and provider verification must follow approved onboarding rules.
- Administrative privileges must be granted through a controlled process.
- Support multiple role assignments without duplicate role records.
- Role changes must be validated and auditable.

**OPEN:** Define whether a user can register directly as a provider or must first register as a customer and request provider access.

## 8. Authorization Implementation

Use backend authorization middleware and service-level resource checks.

Recommended conceptual flow:

1. Verify the Clerk token.
2. Resolve the application user.
3. Check whether the user is active and eligible.
4. Check required role or permission.
5. Verify resource ownership.
6. Execute the operation.
7. Return an appropriate response.

Authorization must be enforced for every protected operation, not only at route level.

## 9. Security Rules

- Default to deny when permission is uncertain.
- Do not rely on frontend route guards for security.
- Prevent horizontal privilege escalation between users.
- Prevent vertical privilege escalation between roles.
- Validate ownership when reading and modifying protected resources.
- Protect payment, verification and moderation operations.
- Never expose sensitive user or provider information without authorization.
- Log important administrative and authorization-sensitive actions without recording secrets.

## 10. Acceptance Criteria

- [ ] Clerk identity is mapped to an application user on the backend.
- [ ] Unauthenticated users cannot access protected resources.
- [ ] Users cannot assign themselves privileged roles.
- [ ] Multiple role assignments work without duplicates.
- [ ] Customers cannot modify another customer's resources.
- [ ] Providers cannot manage another provider's listings.
- [ ] Unverified providers cannot bypass publishing restrictions.
- [ ] Admin-only operations reject ordinary users.
- [ ] Authorization is checked on every protected API operation.
- [ ] Important administrative actions are auditable.

## 11. Open Decisions

- Provider registration and role activation workflow.
- Provider verification states and permitted actions.
- Provider suspension and reinstatement policy.
- Whether administrators can edit provider-owned listings.
- Whether users can switch between customer and provider experiences.
- Exact admin permission levels and separation of duties.

**Rule:** This document defines the authorization baseline. Feature specifications may refine permissions but must not weaken these security principles without an explicit approved decision.