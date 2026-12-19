# Progress — Maisha

**Assigned features:** AI Chatbot Assistant; Feature 4: Notifications, Calendar & Reminders
**Current branch:** `maisha/notifications-calendar-reminders` (Feature 4 not committed)

## Completed
- 2026-12-19 — Feature 4 code: reminders API and Resend emails, header bell, `/dashboard/reminders`. Files, endpoints and test steps: `docs/progress/feature4-notifications-reminders-maisha.md`. Checks: API `tsc`, build and tests 240/240 (18 new); web `tsc`, `eslint` 0 errors, tests 26/26 plus 3 new, `next build`; browser run on a throwaway Postgres with Clerk and Resend stubbed.
- 2026-12-19 — AI Chatbot Assistant. API `POST /api/chat` (`apps/api/src/ai-chatbot/`): validation, per-IP limits (10/minute, 100/hour), plain-language search (English/Bangla) over published listings, Gemini reply, and removal of any listing link that is not a real published listing. Web: floating widget on every page (`apps/web/app/components/ai-chatbot/`), EN/BN, light/dark. Shared files touched: `apps/api/src/app.ts` (mount), `apps/web/app/layout.tsx` (render). No migration or new dependency. Checks: API `tsc` clean and tests 222/222 (19 new); web `tsc` clean, `eslint` 0 errors, web tests 26/26, parser tests 3/3, `next build` passed; browser run in headless Edge with the real database and a stubbed Gemini.

## In progress
- Feature 4: migration `20261219000000_feature4_reminders` applied to Neon on 2026-12-19; status up to date, no drift, `reminders` table verified (empty).
- Feature 4: not verified with a real Resend key or a real Clerk session.
- Not verified: real Gemini answers (no `GEMINI_API_KEY` in the local `.env`), including Bangla reply quality.

## Next steps
- Feature 4: tell the team about the new table, add `RESEND_API_KEY` to `apps/api/.env`, then follow the test steps in the guide.
- Add `GEMINI_API_KEY` to `apps/api/.env` and test real answers.

## Decisions
- Feature 4: reminders needed one new table. It has no foreign key to `users`, so the shared `User` model stays untouched.
- Feature 4: emails only go to the signed-in user's own address, so the API cannot be used to send spam.
- Code lives in `src/ai-chatbot/` and `app/components/ai-chatbot/`, mounted from `app.ts` at `/api/chat`, as requested for easy ownership. This differs from `docs/project-structure.md` (`modules/<feature>/`, `features/<feature>/`, `/api/v1`).
- "Active" listings means `status: PUBLISHED`; the schema has no `ACTIVE` status.
- The endpoint is public so visitors can use it before signing up. Conversations are not stored or logged.

## Important notes / blockers
- The web `test` script does not cover `app/`, so run the parser test directly, from `apps/web`: `node --import ../api/node_modules/tsx/dist/loader.mjs --test app/components/ai-chatbot/ai-chatbot-parse.test.ts`.
- Listings do not record whether bachelors or families are accepted; the assistant tells users to confirm with the host.
