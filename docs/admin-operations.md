# Admin operations

Integrated into the existing admin dashboard (spec 09): API in `apps/api/src/modules/admin-operations`, UI in `apps/web/features/admin-operations`, pages under `/admin/*` inside the shared admin shell. `/admin/reports` is the provider analytics report (Feature 15); review reports and cancellations are at `/admin/disputes`. Grant the first admin with `pnpm --filter @rent-nest/api admin:grant <email>` instead of the SQL below.

## Access

Every `/api/v1/admin/*` endpoint verifies the Clerk session, resolves the active application user, and checks the database-backed `ADMIN` role. The browser only displays the Admin link when the backend account bootstrap response includes that role. A user cannot grant themselves administrator access through an API request.

To grant the first administrator, first create/sign in to the intended Clerk account so it is bootstrapped as an application user. Then run this SQL against the intended non-production database (replace the email with that account's verified application email):

```sql
INSERT INTO user_roles (id, user_id, role, created_at)
SELECT gen_random_uuid(), id, 'ADMIN', NOW()
FROM users
WHERE email = 'admin@example.com'
ON CONFLICT (user_id, role) DO NOTHING;
```

Use a restricted database connection and grant access only to designated administrators. The initial role grant and role management remain an operator/team-coordination responsibility; there is deliberately no public role-assignment endpoint.

## Admin pages

- `/admin`: overview (existing admin dashboard).
- `/admin/bookings`: booking and payment oversight. State changes remain controlled by booking and payment workflows.
- `/admin/disputes`: resolve or dismiss review reports; inspect requested booking cancellations. A separate dispute case model does not exist yet.
- `/admin/categories`: create/delete unused amenities, and inspect fixed property types and cities derived from current listings.
- `/admin/content`: approve/reject pending listings with an audit record; inspect AI content audit history.
- `/admin/reviews`: review AI flags, reports, and failed/missing AI moderation audits.
- `/admin/settings`: inspect service configuration presence and current moderation policies. Secret values are never returned. Editable global settings are not stored by this project yet.

All records are read from the existing PostgreSQL/Prisma models. Database-backed actions require the current migrations to be applied.
