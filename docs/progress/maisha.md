# Progress — Maisha

**Assigned features:** AI Chatbot Assistant
**Current branch:** `maisha/ai-chatbot-assistant` (not committed)

## Completed
- 2026-12-19 — AI Chatbot Assistant. API `POST /api/chat` (`apps/api/src/ai-chatbot/`): validation, per-IP limits (10/minute, 100/hour), plain-language search (English/Bangla) over published listings, Gemini reply, and removal of any listing link that is not a real published listing. Web: floating widget on every page (`apps/web/app/components/ai-chatbot/`), EN/BN, light/dark. Shared files touched: `apps/api/src/app.ts` (mount), `apps/web/app/layout.tsx` (render). No migration or new dependency. Checks: API `tsc` clean and tests 222/222 (19 new); web `tsc` clean, `eslint` 0 errors, web tests 26/26, parser tests 3/3, `next build` passed; browser run in headless Edge with the real database and a stubbed Gemini.

## In progress
- Not verified: real Gemini answers (no `GEMINI_API_KEY` in the local `.env`), including Bangla reply quality.

## Next steps
- Add `GEMINI_API_KEY` to `apps/api/.env` and test real answers.

## Decisions
- Code lives in `src/ai-chatbot/` and `app/components/ai-chatbot/`, mounted from `app.ts` at `/api/chat`, as requested for easy ownership. This differs from `docs/project-structure.md` (`modules/<feature>/`, `features/<feature>/`, `/api/v1`).
- "Active" listings means `status: PUBLISHED`; the schema has no `ACTIVE` status.
- The endpoint is public so visitors can use it before signing up. Conversations are not stored or logged.

## Important notes / blockers
- The web `test` script does not cover `app/`, so run the parser test directly, from `apps/web`: `node --import ../api/node_modules/tsx/dist/loader.mjs --test app/components/ai-chatbot/ai-chatbot-parse.test.ts`.
- Listings do not record whether bachelors or families are accepted; the assistant tells users to confirm with the host.
