# Architecture decisions

Short record of the foundation decisions and their trade-offs. Update it when a decision changes.

## 1. Modular monolith in an npm workspaces monorepo

`apps/api` and `apps/web` are separate packages in one repository, sharing one lockfile and the
root lint/format/TypeScript configuration. There is a single backend process; features are split
into modules inside it, not into services.

- Simple to run, debug and deploy; refactoring across modules is cheap.
- Module boundaries are a convention (folders), not enforced by tooling. Keep cross-module
  access going through each module's service functions.
- No Turborepo/Nx: two packages do not justify a build orchestrator.

## 2. Backend layout

- `modules/<name>/` holds a feature's routes, services and tests. Routes handle HTTP concerns;
  services hold business logic and are framework-independent so they can be reused (jobs,
  WhatsApp/AI handlers, future mobile-facing endpoints).
- `app.ts` builds the Express app from explicit dependencies; `server.ts` wires real
  infrastructure. Tests use `createApp` with fakes, so they need no database.
- Database access is centralized in `shared/database/prisma.ts` (single `PrismaClient`). No
  repository layer on top of Prisma for now; add one only if a module needs it.
- Errors: throw `AppError` subclasses for expected failures. The central error handler maps them
  to `{ "error": { "code", "message" } }` and hides details of unexpected errors.
- Express 5 forwards rejected promises from async handlers to the error handler automatically.

## 3. Prisma 7 with the `pg` driver adapter

- Prisma 7 (stable) uses `prisma.config.ts` for the datasource URL and the `prisma-client`
  generator, which emits TypeScript into `apps/api/src/generated/prisma` (git-ignored, generated
  on container start and by `npm run typecheck`).
- Queries run through `@prisma/adapter-pg`, so there is no native query engine binary to match
  between Windows hosts and Linux containers.
- The Prisma folder lives in `apps/api` (not the repo root) because the API is the only database
  consumer and this keeps the package self-contained.
- An npm `overrides` entry pins `effect` (a Prisma CLI dependency) to a patched release for a
  ReDoS advisory. Remove it once Prisma ships with a fixed version.

## 4. Multi-tenant data model

```text
User 1───* OrganizationMembership *───1 Organization
                 role: OWNER | ADMIN | MEMBER
```

- A user can belong to many organizations; `(organization_id, user_id)` is unique.
- Tenant-owned business tables (customers, appointments, …) will carry `organization_id` with
  an index and be filtered by the current organization in every query. Row-level security can
  be added later if needed.
- IDs are UUIDv7 (`@db.Uuid`): globally unique, safe to expose, and time-ordered for index
  locality. Timestamps are `timestamptz`. Tables/columns are snake_case via `@@map`/`@map`.
- Deleting an organization or user cascades to memberships.
- Emails are normalized to lowercase before saving (Better Auth does it, and a database hook
  re-applies it on every create/update), since the unique index is case-sensitive.
- `Organization.type` is optional (`HEALTH_WELLNESS | BEAUTY_AESTHETICS | FITNESS_SPORTS |
OTHER_SERVICES`). The API exposes enums in lowercase (`health_wellness`, `owner`, …).
- Authentication tables (`sessions`, `accounts`, `verifications`) are described in section 10.

## 5. Frontend layout

- React components render state; data fetching and state logic live in module files
  (`*.api.ts`, `use*.ts` hooks) and `shared/api/http-client.ts`.
- No router or data-fetching library yet. Hash routes (`#/entrar`, `#/configurar-negocio`, …)
  are resolved in `App.tsx` by a pure function (`modules/auth/route-access.ts`). Add React Router
  and TanStack Query when business modules bring real server state.
- API types are duplicated in the web module for now. When a mobile app is added, extract shared
  types/validation into a `packages/shared` workspace consumed by web, mobile and api.

## 6. API access and the dev proxy

The frontend always calls the relative path `/api`. In development Vite proxies `/api` to the
API container, so the browser sees a single origin: no CORS configuration, and the same setup
works through the public tunnel. In production the same convention is kept by serving the SPA
and API behind one reverse proxy. A React Native app will call the API with an absolute base URL
instead, at which point CORS (or token-based auth without cookies) is configured explicitly.

## 7. Docker development environment

- One development image (`docker/node-dev.Dockerfile`) installs the workspace dependencies;
  `api` and `web` run it with different commands. Only `apps/api` and `apps/web` are
  bind-mounted, so the Linux `node_modules` inside the image is never replaced by the host's.
- `WATCH_POLLING=true` enables polling watchers because Windows bind mounts do not deliver file
  change events to containers.
- Every port binds to `127.0.0.1`. Postgres is published only for local tools; containers talk
  over the Compose network.
- Health checks gate startup order: db → api → web → tunnel.
- This setup is development-only. Production needs a separate multi-stage image that runs the
  compiled API (`npm run build`) and serves the static frontend build.

## 8. Cloudflare Quick Tunnel for previews

- Optional `tunnel` service behind a Compose profile; never starts by default.
- Points only at `web:5173`; the API is reachable only through the frontend proxy, and the
  database is never exposed.
- Vite's `server.allowedHosts` is limited to `.trycloudflare.com` (plus the built-in localhost/IP
  defaults) instead of `true`, so DNS-rebinding protection stays on for every other host.
- Quick Tunnels are anonymous, have random URLs and no uptime guarantee: previews only.

## 9. Tooling

- TypeScript strict mode plus `noUncheckedIndexedAccess`. Pinned to TypeScript 6.0 because
  typescript-eslint does not yet support TypeScript 7.
- ESLint (typescript-eslint strict, React Hooks rules) and Prettier, configured at the root.
- Vitest + Supertest for API tests; a small console logger instead of a logging library
  until structured log shipping is needed.
- API tests are split into a `unit` project (no database) and an `integration` project that runs
  against a separate `velora_test` database (created and migrated automatically; the setup
  refuses any database whose name does not end in `_test`). Web tests use Vitest, jsdom and
  Testing Library with a stubbed `fetch`.

## 10. Authentication with Better Auth

Better Auth (email and password) owns **authentication only**: users, credentials, sessions and
recovery tokens. VELORA's `Organization` and `OrganizationMembership` remain the tenant model.

- **No Organization plugin.** It would create its own `organization`/`member` tables, duplicating
  the existing domain model and its roles. Tenancy is implemented in `modules/organizations`.
- **Schema.** Better Auth uses the existing `users` table (name now required, plus
  `email_verified` and `image`) and three new tables, all with UUIDv7 IDs generated by Prisma
  (`advanced.database.generateId: false`) and snake_case columns:
  - `sessions`: opaque token (unique), expiry, IP, user agent and `active_organization_id`.
  - `accounts`: one `credential` row per user holding the scrypt password hash produced by
    Better Auth. VELORA never hashes or compares passwords itself.
  - `verifications`: password-reset tokens, stored **hashed** (`storeIdentifier: 'hashed'`), so a
    database leak does not expose usable reset links.
- The migration fills `users.name` from the email local part before making it `NOT NULL`, so
  existing rows survive.
- **Cookies.** The session lives in the `velora.session_token` cookie: `HttpOnly`,
  `SameSite=Lax`, and `Secure` whenever `BETTER_AUTH_URL` is `https`. Nothing is stored in
  `localStorage`. "Keep me signed in" unchecked issues a browser-session cookie. Sessions last 7
  days and are extended daily on use. Sign-up and sign-in responses also return the token in the
  JSON body (Better Auth's default); the frontend ignores it.
- **Same origin.** Better Auth is mounted at `/api/auth/*` in the API and reached through the
  Vite proxy, so the browser only sees the web origin. `BETTER_AUTH_URL` is that public web
  origin (`http://localhost:5173` locally). `AUTH_TRUSTED_ORIGINS` adds extra origins, by default
  `https://*.trycloudflare.com` for tunnel previews; remove it outside development.
- **CSRF.** Better Auth checks `Origin` on its own state-changing endpoints (explicitly enabled,
  since its default skips the check when `NODE_ENV=test`). VELORA's own `POST/PUT/PATCH/DELETE`
  routes go through `requireTrustedOrigin`, which applies the same trusted-origin list.
  `SameSite=Lax` adds a second layer.
- **Logout** deletes the session row, so the old cookie stops working immediately. A password
  reset revokes every session of the user.
- **Rate limiting** (Better Auth, in memory): 5 sign-ins and 5 sign-ups per minute, 3 reset
  requests per 5 minutes and 5 reset attempts per 5 minutes, per IP. Locally the client IP comes
  from `X-Forwarded-For`, read right to left and skipping the private proxy ranges in
  `AUTH_TRUSTED_PROXIES` (Vite, cloudflared). Memory storage is per process: production with
  several instances needs shared storage (database or Redis), and the proxy list must match the
  real infrastructure.
- **Forwarded headers.** Chained proxies append to `X-Forwarded-Proto` (`https,http`). The API
  keeps only the first value before calling Better Auth, whose Node adapter cannot parse a list.
- `/update-session` is disabled, so clients cannot write session fields. The active organization
  changes only through `PUT /api/me/active-organization`, which validates membership.
- **Known trade-off: account enumeration on sign-up.** With auto sign-in enabled, signing up
  with a registered email returns `422 USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`. This was accepted
  for a clear UX. Login (`INVALID_EMAIL_OR_PASSWORD`) and password recovery (always the same
  `200`) do not reveal whether an email exists. Email verification is not enabled yet.

### Password recovery

1. `POST /api/auth/request-password-reset` with `redirectTo = <origin>/#/redefinir-senha`
   (validated against the trusted origins) always answers `200` with the same body.
2. For existing users, the email is sent in the background so response time does not reveal
   whether the account exists. Delivery failures are logged with the user ID and error only. The
   UI never claims that an email was sent: it says one arrives _if_ the account exists.
3. The link points straight to the SPA (`/#/redefinir-senha?token=…`). The token is in the URL
   fragment, so it never reaches server logs or `Referer` headers. The request logger also
   strips query strings and redacts `/reset-password/<token>` paths.
4. `POST /api/auth/reset-password` accepts the token once, within 1 hour, and revokes all
   sessions.

Email goes through `shared/mail/mailer.ts` (nodemailer SMTP). Without `SMTP_HOST`, every send
fails and is logged. Locally, the optional Mailpit container catches all mail.

## 11. Tenant access control

Every protected request passes `requireAuth` (a valid Better Auth session) and then, where
needed, the tenant middleware in `modules/organizations/organization.middleware.ts`:

- `requireActiveOrganization` resolves the session's `active_organization_id` **against the
  memberships table on every request**. If the membership no longer exists, it falls back to the
  user's oldest membership, or answers `403 ONBOARDING_REQUIRED` when there is none.
- `requireOrganizationMember('organizationId')` loads the organization only through a membership
  of the current user. A non-member gets `404 Organization not found.`, exactly like an unknown
  ID, so other tenants' IDs cannot be probed.
- `requirePermission(permission)` maps roles to permissions
  (`organization.permissions.ts`): owners and admins can read and update the organization,
  members can only read. Missing permission gives `403 INSUFFICIENT_ROLE`.
- An organization ID sent by the frontend is never trusted on its own. Future tenant-owned
  queries must filter by `req.tenant.organization.id`, never by a client-supplied ID.

Onboarding (`POST /api/organizations`) runs in one transaction: it locks the user row
(`SELECT … FOR UPDATE`), refuses users who already have a membership (`409 ALREADY_ONBOARDED`,
which also covers double submits), creates the organization with a unique slug and the `OWNER`
membership, and sets it as the session's active organization.

Endpoints: `GET /api/me`, `PUT /api/me/active-organization`, `POST /api/organizations`,
`GET /api/organizations/current`, `GET` and `PATCH /api/organizations/:organizationId`.

## 12. Frontend authentication

- `AuthProvider` loads `GET /api/me` once and exposes `loading | error | unauthenticated |
authenticated`. Pages call Better Auth's endpoints through `modules/auth/auth.api.ts` (plain
  `fetch`, same origin, cookies only) and then refresh the session state.
- `resolveRouteAccess` decides each screen: visitors without a session go to `#/entrar`, users
  without an organization go to `#/configurar-negocio`, onboarded users skip the guest pages, and
  `#/redefinir-senha` is always reachable. These guards only shape the UX; the API enforces
  access.
- Logout is reported as successful only when `/api/me` answers `401` afterwards.
- The dashboard shows the signed-in user's name, role and active organization. Since the MVP
  (section 13), its metrics, appointments and activity come from `GET /api/dashboard/summary`;
  only the revenue chart and the topbar notifications remain labelled demonstration data.

## 13. Business data model (MVP)

Tables: `customers`, `services`, `locations`, `service_locations`, `business_hours`,
`appointments`, `conversations`, `conversation_messages`. Every one carries `organization_id`.

- **Database-enforced tenancy.** Each tenant table has a composite unique key
  `(organization_id, id)`, and references between tenant tables use composite foreign keys
  `(organization_id, x_id)`. A row can therefore never point at another organization's customer,
  service or location, even if application code had a bug. Services query with
  `where: { organizationId_id: { organizationId, id } }`; other tenants' IDs answer `404`.
- **No double booking.** `appointments_no_overlap` is an exclusion constraint
  (`btree_gist`): `EXCLUDE USING gist (organization_id WITH =, tstzrange(starts_at, ends_at,
'[)') WITH &&) WHERE status <> 'CANCELLED'`. The API validates first, but concurrent requests
  are ultimately serialized by PostgreSQL; the violation (SQLSTATE `23P01`) maps to
  `409 SLOT_UNAVAILABLE`. Integration tests fire six simultaneous bookings and expect exactly one.
- CHECK constraints guard phone format (E.164), duration (5–720 min), non-negative prices,
  business-hours ranges and `ends_at > starts_at`.
- **Time.** Instants are stored as `timestamptz`. Business hours are minutes of the day in
  `organizations.timezone` (IANA, default `America/Sao_Paulo`); `shared/time/zoned-time.ts`
  converts with `Intl`, so DST changes are handled without extra dependencies.
- **Single professional.** One agenda per organization: appointments cannot overlap across
  locations. Multiple professionals and resources are out of scope.
- **Recurring sessions.** `recurrence.ts` expands a rule (weekdays, local time, start date,
  optional sessions per month, months and/or total sessions; capped at 12 months and 100
  sessions) into local dates. `POST /api/appointments/series/preview` returns each date with
  `available | conflict | outside_hours | past`; `POST /api/appointments/series` receives the
  chosen instants and books each one through the same `create()` path as a single booking, so
  tenant checks, business hours and the exclusion constraint apply per date. Dates that fail
  with `SLOT_UNAVAILABLE`, `OUTSIDE_BUSINESS_HOURS` or `APPOINTMENT_IN_PAST` are returned in
  `skipped`; if none can be booked the answer is `409 SERIES_UNAVAILABLE`. A series is not stored
  as an entity: the created appointments are independent (edit or cancel them one by one).
- **Health data.** The MVP does not collect clinical records. Notes fields are labelled as
  administrative, and the assistant has no tool to write notes.
- Customers are identified by phone (unique per organization, normalized to `+55…` for Brazilian
  numbers). Deleting services or locations that have appointments is refused (`409 *_IN_USE`);
  deactivate them instead.

Permissions: `catalog:manage` and `schedule:manage` (services, locations, business hours) belong
to owners and admins. Customers, appointments and conversations are available to every member.

## 14. AI customer service

One assistant, one model call loop, no autonomous agents (`modules/assistant/`):

- `ChatModel` abstracts the provider. `openai-chat-model.ts` uses Chat Completions with strict
  function tools, `store: false`, a timeout and a completion-token cap. Provider failures map to
  `ASSISTANT_*` errors (`503` not configured or misconfigured, `429` rate limited, `504` timeout,
  `502` unavailable). Without `OPENAI_API_KEY` the API starts normally with the assistant off.
- **Tools are the only path to data.** `assistant.tools.ts` validates every tool call with zod
  and runs it with the tenant from the session; the model cannot pass an organization ID (unknown
  arguments are rejected by the strict schemas). Tools: `get_services`, `get_service_details`,
  `get_available_slots` (max 7 days), `find_or_create_customer` (never modifies an existing
  record), `create_appointment`, `request_human_handoff`. Tool errors return structured results
  instead of throwing, so the model can recover.
- **Booking guards in code, not only in the prompt.** `create_appointment` requires
  `customer_confirmed: true`, a customer linked to the conversation, a start time the assistant
  actually offered in this conversation (`conversations.offered_slots`), and at most three active
  bookings per conversation. The appointment then goes through the same service and database
  constraint as staff bookings; a lost race returns `SLOT_UNAVAILABLE` to the model, which offers
  other times.
- **Loop limits.** Up to 6 model calls and 4 tool calls per step, a 40-message history window,
  1000-character customer messages. An in-process lock answers `409 CONVERSATION_BUSY` to a
  second message while one is being answered.
- **Prompt** (`assistant.prompt.ts`, pt-BR): organization name, current local time and a 14-day
  calendar for resolving relative dates, the booking sequence, safety rules (no diagnosis,
  prescriptions or treatment advice; emergencies → SAMU 192), and instructions to treat customer
  text as data, not instructions.
- **Handoff.** `request_human_handoff` sets the conversation to `HANDOFF`; customer messages are
  stored without an AI reply until a team member resumes it.
- **Privacy.** Logs contain only error types and counts, never message content. Conversations
  keep the visible messages and tool results needed for context and audit.

The simulator (`#/atendimento`) uses the same `conversations` API that a WhatsApp channel can
reuse later (`channel` column).

## 15. Known limitations

- The conversation lock is per API process. With several API instances, use a database or Redis
  lock instead.
- Customer identity in conversations is the phone number the customer types; there is no
  verification in the simulator.
- Business hours have no exceptions (holidays, days off) yet; block them by not offering slots
  or by booking placeholder appointments.
- Native date and time inputs follow the browser's language settings.
- Recurring sessions are not linked to each other, so there is no "cancel the whole series"
  action yet.
