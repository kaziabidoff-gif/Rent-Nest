# Code Standards — Rent & Nest

**Purpose:** Shared coding expectations for web, mobile and backend.
**Status:** Baseline; refine after repository configuration is established.
**Updated:** 2026-12-04

## 1. General
- Use TypeScript for application code unless an approved exception exists.
- Prefer readable, modular and explainable code over clever abstractions.
- Keep functions and components focused.
- Avoid premature abstraction, duplicated business rules and unnecessary dependencies.
- Inspect and follow existing repository conventions before changing structure.
- Do not reformat or rewrite unrelated files during a feature task.

## 2. Naming and structure
- Use `PascalCase` for React components and TypeScript types/interfaces.
- Use `camelCase` for variables, functions and object properties.
- Use `UPPER_SNAKE_CASE` only for true constants where appropriate.
- Use descriptive file/folder names and follow the package's existing convention.
- Separate route handlers, services, data access and UI by responsibility.
- Avoid giant components, giant route files and circular dependencies.

## 3. TypeScript
- Avoid `any`; prefer explicit types or `unknown` with narrowing.
- Define request, response and domain types at clear boundaries.
- Validate untrusted input at runtime; TypeScript alone does not validate HTTP input.
- Handle nullable and optional values explicitly.
- Share types only through an agreed package or clear contract.

## 4. React, Next.js and Expo
- Use functional components and hooks.
- Keep components small; extract reusable logic when justified.
- Keep server-only secrets and privileged operations out of client bundles.
- Handle loading, empty, error and success states.
- Make forms accessible and validate input.
- Ensure responsive web layouts and usable mobile layouts.
- Do not assume browser APIs exist in React Native.

## 5. Express and backend
- Keep route handlers thin; put business rules in services.
- Validate route parameters, query strings and request bodies.
- Authenticate requests and authorize every protected resource operation.
- Never trust client-supplied user IDs, roles, prices, payment states or ownership.
- Return consistent HTTP status codes and error shapes.
- Do not leak stack traces, secrets or sensitive records.
- Use transactions and database constraints for consistency-sensitive operations.

## 6. Database and Prisma
- Use migrations for schema changes; avoid manual production edits.
- Model relationships, uniqueness and indexes deliberately.
- Define timestamp and timezone behaviour explicitly.
- Prevent double booking with database-backed concurrency protection, not only frontend checks.
- Do not use hardcoded arrays as the source of truth for core CRUD.
- Review destructive migrations and backups before applying them.

## 7. Security and integrations
- Store secrets in environment variables; commit safe `.env.example` placeholders only.
- Validate file type, size and authorization for uploads.
- Verify payment webhooks and protect against duplicate events.
- Apply rate limits and safe error handling to public endpoints.
- Never log passwords, tokens, private agreements or payment credentials.
- Treat AI output and third-party API data as untrusted input.

## 8. Quality checks
- Test business rules, authorization and failure cases.
- Test important UI states and API validation.
- Run the package formatter, linter, type checker and relevant tests before reporting completion.
- Report commands and actual results; never claim an unrun test passed.
- Keep commits focused and descriptive; preserve individual contribution history.

## 9. Completion report
Every coding task ends with:
1. What changed and which files/packages changed.
2. Tests/checks run and their actual results.
3. Known limitations or open decisions.
4. Suggested next task.

**Rule:** Existing repository configuration takes precedence unless the team approves a change.
