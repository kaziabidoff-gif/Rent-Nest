# Rent & Nest — API Conventions

**Status:** Proposed API standards  
**Project:** Rent & Nest  
**Backend:** Express.js + Node.js + TypeScript  
**Database:** PostgreSQL + Prisma  
**Last updated:** 2026-12-08

## 1. Purpose

Define consistent API conventions for the Rent & Nest web application, mobile application and shared Express backend.

All clients must communicate with the shared backend using these conventions.

## 2. API Architecture

- Express is the shared API for web and mobile.
- Business logic belongs in backend services.
- Route handlers should remain thin.
- Validate all untrusted request data.
- Use Prisma for database operations.
- Enforce authentication, authorization and resource ownership on the backend.
- Keep external integrations inside dedicated services.

## 3. URL and Versioning

**Proposed API prefix:**

`/api/v1`

Use resource-oriented routes and HTTP methods.

Examples:

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/v1/listings` | List eligible public listings |
| GET | `/api/v1/listings/:id` | Get a listing |
| POST | `/api/v1/listings` | Create a listing |
| PATCH | `/api/v1/listings/:id` | Update a listing |
| DELETE | `/api/v1/listings/:id` | Delete or archive a listing, according to policy |
| GET | `/api/v1/users/me` | Get authenticated user |
| PATCH | `/api/v1/users/me` | Update own profile |

These are naming examples, not confirmation that the routes currently exist.

Keep existing health endpoints separate from versioned business routes.

## 4. HTTP Methods

| Method | Intended use |
|---|---|
| GET | Retrieve resources |
| POST | Create resources or initiate operations |
| PUT | Replace a resource when appropriate |
| PATCH | Partially update a resource |
| DELETE | Delete or deactivate a resource according to its lifecycle |

Do not use GET requests to perform state-changing operations.

## 5. Request Format

- Use JSON for standard request and response bodies.
- Use `Content-Type: application/json` for JSON requests.
- Use multipart form data for file uploads where required.
- Validate request body, route parameters and query parameters.
- Reject malformed or unsupported input.
- Never trust client-supplied prices, roles, ownership, payment status or booking status.

Example:

```json
{
  "name": "Example Listing",
  "description": "Listing description"
}
```

## 6. Response Format

**Proposed success response:**

```json
{
  "success": true,
  "data": {
    "id": "resource-uuid"
  }
}
```

**Proposed error response:**

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request contains invalid data.",
    "details": []
  }
}
```

Keep response structures consistent across endpoints.

Do not expose stack traces, database internals, secrets or sensitive information.

## 7. HTTP Status Codes

| Status | Usage |
|---|---|
| 200 | Successful request |
| 201 | Resource created |
| 204 | Successful request with no response body |
| 400 | Invalid request |
| 401 | Missing or invalid authentication |
| 403 | Authenticated but not permitted |
| 404 | Resource not found or intentionally hidden |
| 409 | Conflict, duplicate operation or unavailable resource |
| 422 | Valid request format but unacceptable business data |
| 429 | Rate limit exceeded |
| 500 | Unexpected server error |
| 502 / 503 | External dependency or service unavailable |

Use status codes consistently. Do not return 200 for failed operations.

## 8. Authentication

- Use Clerk for user authentication.
- Send the appropriate Clerk session token using the Bearer authorization header.

Example:

`Authorization: Bearer <session_token>`

- Verify tokens in Express.
- Resolve the authenticated user through the server-side Clerk-to-application-user mapping.
- Public endpoints should be explicitly identified.
- Protected endpoints must reject unauthenticated requests.
- Never accept a client-provided user ID as proof of identity.

## 9. Authorization

Follow `docs/roles-and-permissions.md`.

- Check required roles and permissions.
- Verify resource ownership.
- Enforce provider verification restrictions.
- Validate administrative privileges.
- Apply authorization in backend middleware and service logic.

Frontend access restrictions are not a substitute for API authorization.

## 10. Validation and Error Handling

- Use runtime validation for all untrusted input.
- Return consistent validation errors.
- Validate UUIDs and other identifiers.
- Validate dates, date ranges, amounts and enumerated states.
- Use centralized error handling.
- Log useful diagnostic information without exposing sensitive data.
- Do not return raw Prisma or third-party error messages to clients.

**OPEN:** Select and standardize the validation library after inspecting existing dependencies.

## 11. Pagination, Filtering and Sorting

**Proposed query conventions:**

- `page`: page number, starting at 1.
- `limit`: maximum results per page.
- `sortBy`: approved sortable field.
- `sortOrder`: `asc` or `desc`.
- Additional filters should use documented resource-specific query parameters.

Example:

`GET /api/v1/listings?page=1&limit=20&sortBy=createdAt&sortOrder=desc`

**Proposed paginated response:**

```json
{
  "success": true,
  "data": [],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "totalPages": 5
  }
}
```

Set sensible server-side maximum limits. Never allow arbitrary database field names in sorting or filtering.

## 12. Date, Time and Currency

Follow the database specification.

- Application timezone: `Asia/Dhaka`.
- Store event timestamps as PostgreSQL `TIMESTAMPTZ`.
- Send timestamps using ISO-8601 with an explicit timezone or UTC.
- Convert local date/time inputs to unambiguous instants at the API boundary.
- Calendar-only values should remain date-only values.
- Weekly availability uses local wall-clock time interpreted in `Asia/Dhaka`.
- Currency: `BDT`.
- Money values must use decimal-safe handling, never floating-point arithmetic for financial calculations.
- The server calculates authoritative booking prices.

**Proposed API representation:** Return monetary decimal values as strings to avoid JSON floating-point precision issues.

Example:

```json
{
  "totalPrice": "2500.00",
  "currency": "BDT"
}
```

## 13. Booking and Payment Safety

- Only short-term listings enter the initial booking/payment flow.
- Long-term rental inquiries and visits must not create payment records in this scope.
- The backend calculates booking totals.
- Use database transactions and concurrency protection for booking creation.
- Enforce the approved inventory reservation policy.
- Payment status changes only after backend gateway verification.
- Process payment callbacks idempotently.
- Use unique gateway event identifiers where available.
- Never trust browser redirects as proof of payment.
- Never accept client assertions as authoritative booking or payment states.

## 14. File Uploads

- Upload files through authorized backend workflows.
- Store binary files in Cloudflare R2.
- Store object keys and metadata in PostgreSQL.
- Validate file size, MIME type and authorization.
- Restrict access to private documents and media.
- Never expose R2 credentials to clients.
- Define upload limits and accepted formats in the relevant feature specifications.

## 15. API Security

- Apply appropriate rate limiting.
- Configure CORS for approved client origins.
- Use secure HTTP headers.
- Validate external service responses.
- Avoid exposing internal IDs or sensitive records unnecessarily.
- Protect administrative and payment endpoints.
- Use idempotency for operations where duplicate requests could cause financial or business harm.

## 16. Documentation and Testing

Every implemented endpoint should have:

- HTTP method and path.
- Authentication requirements.
- Required roles and ownership rules.
- Request parameters and body schema.
- Success response format.
- Possible error responses.
- Validation rules.
- Relevant business rules.

Test successful requests, validation failures, unauthorized access, ownership violations and external-service failures.

## 17. Open Decisions

- Final validation library.
- API documentation tool and OpenAPI strategy.
- Exact pagination strategy for large datasets.
- API rate-limit policies.
- File upload size and type restrictions.
- API versioning and deprecation policy.
- Idempotency key format and retention.
- Whether response envelopes need adjustment to existing repository conventions.

**Rule:** This document defines proposed API conventions. Inspect the existing implementation before applying changes, and do not silently break existing API contracts.