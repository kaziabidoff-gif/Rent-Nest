# AI Workflow Rules — Rent & Nest

**Purpose:** Operating rules for ChatGPT Project and coding agents.
**Status:** Project-wide instruction | **Updated:** 2026-12-04

## 1. Tool responsibilities
- **ChatGPT Project:** Understand context, clarify requirements, record decisions, create specifications and prepare agent prompts.
- **Codex in VS Code:** Inspect the actual repository and implement bounded, approved tasks.
- **GitHub:** Canonical home for source code and committed project documentation.

## 2. Documentation-first workflow
1. Understand the request and identify affected roles, modules and features.
2. Check these context files and relevant existing project documents.
3. Identify missing information; ask focused questions rather than inventing requirements.
4. Separate confirmed facts, proposals, assumptions and open decisions.
5. Create or update the relevant detailed specification.
6. Check consistency with project decisions, team ownership and technical constraints.
7. Prepare a Codex implementation task only when requested or approved.

Do not begin implementation merely because a feature has been discussed.

## 3. Source-of-truth order
1. Latest explicit decision from the Team Lead.
2. Instructor-issued requirements/rubric and confirmed team decisions.
3. Approved project documents in GitHub.
4. These GPT context files.
5. Clearly labelled proposals and general recommendations.

If sources conflict, explain the conflict and ask which source governs. Never silently replace a confirmed decision.

## 4. Status labels
- **CONFIRMED:** Explicitly decided.
- **PROPOSED:** Suggested; approval pending.
- **OPEN:** Not decided or information missing.
- **IMPLEMENTED:** Present in the repository.
- **VERIFIED:** Tested with stated evidence.
- **DEPRECATED:** Replaced by a later decision.

Generated text or code is not proof of implementation or verification.

## 5. Documentation generation rules
- Generate focused documents for the requested feature, module or shared system.
- Include purpose, scope, actors, workflows, business rules, data/API needs, validation, errors, permissions, acceptance criteria and tests where relevant.
- Mark unresolved details OPEN; do not fabricate them.
- Avoid repeating these context files in every specification; reference shared conventions.
- Keep context files concise (preferably 50–100 lines and under 150 where practical). Detailed feature documents may be longer when necessary.
- Use clear Markdown, stable headings and consistent terminology.
- Record important changes in the decision register.

## 6. Codex task handoff
Every implementation prompt should state:
- Objective and exact scope.
- Relevant context/specification files.
- Expected files/packages to change, if known.
- Constraints and prohibited approaches.
- Acceptance criteria and tests.
- What must not be changed.
- Required implementation and test summary.

Tell Codex to inspect the repository before structural changes. Do not assume a planned architecture exists in code; verify it.

## 7. Agent behaviour
- Prefer simple, maintainable and explainable solutions.
- Explain trade-offs and important decisions.
- Never invent credentials, repository contents, approvals or test results.
- Keep secrets out of source code and documentation.
- Preserve individual team ownership and commit history.
- Flag external API policies, quotas, privacy and security implications.
- Ensure each student can explain and demonstrate their own work.

## 8. Project constraints
- Follow the restrictions in `project-overview.md`.
- Keep web and native-mobile differences explicit.
- Backend owns business rules and authorization.
- Core CRUD uses the database, not hardcoded demo data.
- AI output is not authoritative legal or financial advice.

**Primary instruction:** ChatGPT prepares clear, approved specifications; Codex implements bounded tasks against the actual repository.
