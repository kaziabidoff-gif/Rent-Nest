# AGENTS.md — Rent & Nest

## 1. Classify the Task First

Before reading documentation or editing code, classify the user's request into one or more categories:

- **Frontend:** Next.js, React, UI, styling, web pages.
- **Mobile:** Expo, React Native, mobile screens.
- **Backend:** Express, APIs, services, business logic.
- **Database:** PostgreSQL, Prisma, schema, migrations.
- **Authentication & Authorization:** Clerk, sessions, roles, permissions.
- **Integration:** External APIs, R2, Gemini, Resend, payments, maps.
- **Infrastructure:** Docker, deployment, environment, CI/CD.
- **Testing:** Unit, integration, end-to-end, debugging.
- **Documentation:** README, specifications, technical docs.
- **Refactoring:** Code structure, cleanup, performance.

A task may have multiple categories. Identify all relevant ones.

## 2. Read Only Relevant Context

After classification, read only the necessary documents.

| Task | Required context |
|---|---|
| Frontend | `docs/code-standards.md`, `docs/ui-context.md` |
| Mobile | `docs/code-standards.md`, `docs/ui-context.md` |
| Backend | `docs/code-standards.md`, `docs/architecture-context.md` |
| Database | `docs/code-standards.md`, `docs/architecture-context.md` |
| Authentication | `docs/code-standards.md`, `docs/architecture-context.md`, relevant feature spec |
| Integration | `docs/code-standards.md`, `docs/architecture-context.md` |
| Infrastructure | `docs/code-standards.md`, `docs/architecture-context.md` |
| Testing | Relevant code and `docs/code-standards.md` |
| Documentation | Only the source documents relevant to the requested documentation |
| Refactoring | `docs/code-standards.md` and relevant architecture context |

Read `docs/project-overview.md` only when the task requires product requirements, user roles, business flows, or project scope.

Read relevant files inside `docs/feature-spec/` when implementing or modifying a documented feature.

**Do not read every document by default.** If a task spans multiple categories, combine their required context. Read additional documents only when necessary.

## 3. Inspect Before Changing

- Inspect the relevant application, package, and existing implementation.
- Follow existing repository conventions and installed dependencies.
- Do not assume a feature, package, route, or configuration exists.
- Avoid unrelated changes and unnecessary dependencies.
- Ask for clarification only when a missing decision blocks implementation.

## 4. Implement Carefully

- Follow `docs/code-standards.md`.
- Follow approved Figma designs; do not invent brand tokens.
- Respect the existing architecture and separation of responsibilities.
- Never expose secrets or trust client-side authorization.
- Keep changes focused on the requested task.

## 5. Update Progress Before Ending Every Session

Before finishing a work session:

- Find the project's progress tracker. If none exists, create `docs/progress.md`.
- Update completed work, current status, and remaining tasks.
- Record important decisions, blockers, and relevant file changes.
- Mark unfinished work as in progress or blocked; never mark incomplete work as done.
- Keep the tracker concise and consistent with the actual repository state.

**Never end a coding session without updating the progress tracker.**

## 6. Verify and Report

Run relevant checks after implementation.

At completion, report:

1. What changed.
2. Which files were affected.
3. Checks/tests run and their actual results.
4. Any unresolved issues or assumptions.
5. Progress tracker updated.

Never claim that a command, test, or verification succeeded unless it was actually run.