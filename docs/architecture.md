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
- `User` has no credentials yet; authentication will be designed separately. Emails must be
  normalized to lowercase by the application before saving, since the unique index is
  case-sensitive.

## 5. Frontend layout

- React components render state; data fetching and state logic live in module files
  (`*.api.ts`, `use*.ts` hooks) and `shared/api/http-client.ts`.
- No router or data-fetching library yet: a single page does not need them. Add React Router
  and TanStack Query when real pages and server state arrive.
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
