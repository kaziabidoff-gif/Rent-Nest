# AI Workflow Rules — Rent & Nest

## Core Rule

Work on one assigned feature or subfeature at a time. Understand the existing project before changing it.

Each feature or independently developed subfeature has its own specification, progress tracker entry, and Git branch.

## Before Implementation

1. Read the project-wide instructions and relevant context files.
2. Read the assigned feature specification.
3. Read the assigned member's progress tracker.
4. Inspect the repository, current branch, and related implementation.
5. Understand existing patterns, dependencies, and feature scope.
6. Identify missing requirements, risks, and unresolved decisions.
7. Present a short implementation plan for non-trivial changes.

Do not assume a feature exists just because it is documented.

## During Implementation

- Implement only the assigned feature or subfeature.
- Follow its approved specification and shared project context.
- Reuse existing components, utilities, and patterns.
- Follow architecture and code standards.
- Avoid unrelated refactoring and unnecessary dependencies.
- Do not silently change established decisions.
- Ask before making significant architectural or shared-system changes.
- Keep implementation understandable so the assigned member can explain it.

## Session and Handover Rules

- A feature may require multiple AI sessions.
- Continue the same feature until the assigned member confirms it is finalized.
- Do not switch to another feature within the same feature workflow.
- At the end of every session, update the assigned member's progress tracker.
- Record completed work, current status, remaining tasks, next steps, blockers, important decisions, changed files, and actual test results.
- Preserve useful notes from previous sessions.
- Load only the context relevant to the assigned task.

## Progress Tracker Rules

Maintain a separate progress tracker for each team member.

Keep it updated after every development session.

Record only actual progress and verified decisions. Distinguish implemented work from tested and verified work.

## Issue/Fix Record Rules

- Maintain a shared issue/fix record for meaningful development problems.
- Record the issue, relevant context, cause when established, attempted fixes, and verified resolution.
- Update it when a meaningful issue or fix occurs.
- Do not record assumptions as confirmed causes or unverified fixes as resolved.
- Avoid unnecessary duplication.

## Feature Finalization and Git Rules

1. The assigned member reviews the implementation and requests changes when needed.
2. Only the assigned member can confirm that their feature is finalized.
3. After explicit confirmation, the AI agent reviews the final changes and relevant checks.
4. The AI agent creates a descriptive commit on the feature's dedicated branch.
5. Update the progress tracker with the commit hash and final status.
6. Do not push or merge without explicit authorization.

### Branch Convention

Use one branch per feature or independently developed subfeature.

Examples:
- `feature/01-design-system`
- `feature/02-login-page`
- `feature/03-authentication`

### Integration Rules

- The assigned member submits the finalized feature for Team Lead review.
- The Team Lead personally reviews and approves every feature.
- The Team Lead coordinates integration and merging into the shared branch.
- Members and AI agents must not independently merge feature branches.

## Decision Rules

- Do not overengineer.
- Prefer the existing stack and project conventions.
- Do not introduce infrastructure without justification and approval.
- Never invent requirements, approvals, implementation status, or test results.
- Keep documentation aligned with the actual repository.
- Preserve individual contribution history.
- Ensure each student understands and can demonstrate their own work.

**Understand → Inspect → Plan → Implement → Review → Verify → Document → Update Tracker → Finalize → Commit → Team Lead Review → Merge.**