# Velora

Multi-tenant SaaS platform for independent professionals and small service businesses
(physiotherapists, aesthetic professionals and other appointment-based services).

This repository contains the platform foundation (project structure, tooling, Docker environment,
optional public preview tunnel), **authentication, organization onboarding and multi-tenant access
control** (Better Auth with email and password) and the first functional MVP:

- **Clientes**: customer records (name, phone, email, administrative notes) and appointment history.
- **Configurações**: services (duration, price, locations), locations and weekly business hours.
- **Agenda**: week view, booking from real availability, confirm, complete, reschedule and cancel.
- **Atendimento IA**: a chat simulator backed by an OpenAI model that answers questions about
  services and books appointments through the API.
- **Dashboard**: indicators, upcoming appointments and recent activity from real data.

Finance, reports and the WhatsApp integration are not implemented. The dashboard revenue chart is
illustrative and labelled as such.

## Architecture

Modular monolith in an npm workspaces monorepo:

```text
apps/
  api/                      Express + TypeScript REST API
    prisma/                 Prisma schema and migrations
    prisma.config.ts        Prisma CLI configuration
    src/
      config/               Environment parsing and validation
      middlewares/          Request logging, 404 and error handling
      modules/<module>/     Feature modules (routes + services + tests)
      routes/               Mounts module routers under /api
      shared/               Prisma client, logger, error types
      app.ts                Express app factory (used by server and tests)
      server.ts             Process entry point and graceful shutdown
  web/                      React + TypeScript + Vite SPA
    src/
      components/           Reusable presentational components
      layouts/              Page layouts
      pages/                Route-level pages
      modules/<module>/     Feature modules (API calls, hooks, module components)
      shared/               Cross-cutting utilities (HTTP client)
docker/                     Development Dockerfile
docs/                       Architecture notes
docker-compose.yml          Local environment (db, api, web, optional tunnel)
```

The browser only talks to the Vite dev server. Requests to `/api/*` are proxied by Vite to the
API container, so the frontend always uses the relative URL `/api` and no CORS setup is needed.
See [docs/architecture.md](docs/architecture.md) for the main decisions.

## Requirements

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Docker Engine 25+ with Compose v2)
- [Node.js](https://nodejs.org/) 22.12+ and npm 10+ (only needed to run lint, type checks and tests on the host)

No Cloudflare account is required.

## Configuration

Copy the example file and adjust values if needed:

```bash
cp .env.example .env        # PowerShell: Copy-Item .env.example .env
```

Then set `BETTER_AUTH_SECRET` to a random value of at least 32 characters (the stack refuses to
start without it):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

| Variable                       | Purpose                                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `POSTGRES_USER`                | Database user                                                                                           |
| `POSTGRES_PASSWORD`            | Database password (use URL-safe characters)                                                             |
| `POSTGRES_DB`                  | Database name                                                                                           |
| `POSTGRES_HOST_PORT`           | Host port for PostgreSQL (default `5432`)                                                               |
| `API_HOST_PORT`                | Host port for direct API access (default `3000`)                                                        |
| `WEB_HOST_PORT`                | Host port for the frontend (default `5173`)                                                             |
| `MAILPIT_UI_HOST_PORT`         | Host port for the local email inbox (default `8025`)                                                    |
| `WATCH_POLLING`                | `true` enables file polling for hot reload (required on Windows)                                        |
| `BETTER_AUTH_SECRET`           | **Required.** Signs session cookies. Keep it secret, never commit it                                    |
| `BETTER_AUTH_URL`              | Public URL of the web app (empty locally = `http://localhost:<WEB_HOST_PORT>`)                          |
| `AUTH_TRUSTED_ORIGINS`         | Extra allowed origins, comma-separated (default `https://*.trycloudflare.com`)                          |
| `SMTP_HOST`, `SMTP_PORT`       | Outgoing mail server (default: the Mailpit container, `mailpit:1025`)                                   |
| `SMTP_SECURE`                  | `true` for implicit TLS (port 465)                                                                      |
| `SMTP_USER`, `SMTP_PASSWORD`   | SMTP credentials (set both or neither)                                                                  |
| `MAIL_FROM`                    | Sender of system emails                                                                                 |
| `OPENAI_API_KEY`               | Enables the AI assistant (server-side only). Empty = assistant disabled                                 |
| `OPENAI_MODEL`                 | Model used by the assistant (default `gpt-6.1-terra`)                                                   |
| `OPENAI_TIMEOUT_MS`            | Provider request timeout (default `45000`)                                                              |
| `OPENAI_MAX_COMPLETION_TOKENS` | Cap per model response, including reasoning tokens (default `3000`)                                     |
| `OPENAI_REASONING_EFFORT`      | `none` (default; required by `gpt-6.1-terra` with tools), `minimal`, `low`, `medium`, `high`, or `omit` |

If a default port is already used by another project, change the corresponding `*_HOST_PORT`.
All ports are bound to `127.0.0.1`, so nothing is reachable from your network.

Outside development, `BETTER_AUTH_URL` must be the real `https` URL (cookies then become
`Secure`), `AUTH_TRUSTED_ORIGINS` should be emptied, and `AUTH_TRUSTED_PROXIES` must list only
the real reverse proxies. See [docs/architecture.md](docs/architecture.md#10-authentication-with-better-auth).

The API's `DATABASE_URL` is assembled in `docker-compose.yml`. The web container receives no
database credentials or secrets. Never prefix secrets with `VITE_`: Vite exposes `VITE_*`
variables to the browser bundle.

## Running with Docker

```bash
docker compose up --build -d     # or: npm run docker:up
docker compose logs -f           # or: npm run docker:logs
```

On startup the API container generates the Prisma client, applies pending migrations
(`prisma migrate deploy`) and starts the API in watch mode. Containers start in order
db → api → web, each waiting for the previous health check.

After changing dependencies (`package.json`), rebuild the images:

```bash
docker compose up --build -d --renew-anon-volumes
```

## Accessing the application

| What              | URL                                        |
| ----------------- | ------------------------------------------ |
| Frontend          | http://localhost:5173                      |
| API through proxy | http://localhost:5173/api/health           |
| API directly      | http://localhost:3000/api/health           |
| PostgreSQL        | `localhost:5432` (credentials from `.env`) |

`GET /api/health` returns `200` with `"status": "ok"` when the API and database are healthy, and
`503` with `"status": "degraded"` when the database is unreachable (2 s timeout).

## Accounts and organizations

Open http://localhost:5173: without a session you land on **Entrar** (`#/entrar`).

1. **Criar conta** (`#/criar-conta`): name, email and password (8–128 characters). You are signed
   in right away.
2. **Configurar negócio** (`#/configurar-negocio`): business name and optional type. This creates
   your organization with you as owner and opens the dashboard.
3. **Sair** in the profile menu ends the session on the server.
4. **Esqueceu a senha?** (`#/esqueci-a-senha`) emails a reset link, valid for 1 hour, that opens
   `#/redefinir-senha`.

Roles: `owner` and `admin` can update the organization, `member` can only read it. Each request
is checked on the API against the user's memberships; data from other organizations is never
returned.

## Business modules

Suggested first run after onboarding:

1. **Configurações → Locais**: add where you work (studio, home visits…).
2. **Configurações → Serviços**: add services with duration, price and the locations that offer
   them. Only active services at active locations can be booked.
3. **Configurações → Horário de atendimento**: set weekly hours (up to two intervals per day in
   the UI) in the organization time zone (default `America/Sao_Paulo`).
4. **Clientes**: add customers, or let the assistant register them while booking.
5. **Agenda → Novo agendamento**: pick customer, service and location; the free times come from
   the API.

Only owners and admins can change services, locations and hours. Every member can manage
customers, appointments and conversations.

Scheduling rules (enforced by the API and the database, not only the UI):

- One agenda per organization (single professional): appointments cannot overlap, regardless of
  location. PostgreSQL rejects overlapping non-cancelled appointments with an exclusion
  constraint, so two simultaneous bookings for the same time cannot both succeed.
- An appointment must fit entirely inside one business-hours interval, start in the future and be
  in whole minutes. Offered slots use 30-minute steps and start at least 60 minutes from now; the
  assistant can only book times it offered.
- Status flow: `pendente → confirmado → concluído`, or `cancelado`. Cancelled and completed
  appointments cannot be changed. Cancelling frees the time.
- The booking dialog opens on the first day with free times and explains closed days.
- **Recurring sessions** (optional, "Repetir em vários dias"): pick weekdays, a time (any minute,
  as long as it fits the business hours), a start date, optional sessions per month (spread
  evenly, alternating the chosen weekdays; months count from the start date) and a limit in
  months and/or total sessions (max 12 months, 100 sessions). "Ver datas" lists every date as
  free, taken, outside business hours or past; only the dates kept checked are booked. Each date
  is booked on its own, so a date taken in the meantime is skipped and reported instead of
  blocking the rest. Without recurrence the dialog books a single appointment as before.

### AI customer service (Atendimento IA)

Set `OPENAI_API_KEY` in `.env` and restart the API (`docker compose up -d api`). The API log says
whether the assistant is enabled. Without a key, the simulator shows that the assistant is not
configured and does not send messages.

In **Atendimento → Nova simulação** you play the customer. The assistant:

- answers only with services, prices, durations and free times returned by the API tools
  (`get_services`, `get_service_details`, `get_available_slots`); it never invents them;
- collects the customer's name and phone, repeats the booking details and only books after an
  explicit confirmation (`create_appointment`); it only reports success after the API stored it;
- does not diagnose, prescribe or give treatment advice, and hands the conversation to the team
  (`request_human_handoff`) when asked or when it cannot help. Handed-off conversations show
  **Aguardando equipe**; new messages are stored without an automatic reply until someone clicks
  **Devolver para a IA**.

The model never touches the database and never chooses the organization: tools run on the API
with the organization of the signed-in user. Bookings created by the assistant appear in the
agenda with a robot icon and on the dashboard. Requests to OpenAI use `store: false`; only error
types are logged, never message content.

### Local email inbox (Mailpit)

Password-reset emails need an SMTP server. Locally, the optional Mailpit container catches every
message, so nothing reaches real inboxes. It is not part of the default stack:

```bash
npm run mail:up      # docker compose --profile mail up -d mailpit
npm run mail:down    # docker compose --profile mail rm --stop --force mailpit
```

Open the inbox at **http://localhost:8025**. Only the web UI is published (on `127.0.0.1`); SMTP
stays on the Compose network. If Mailpit is not running, reset requests still answer normally,
but the email fails and the API logs `Password reset email could not be delivered` (without the
link). Start Mailpit and request the link again.

## Prisma migrations

Prisma commands run inside the API container, where `DATABASE_URL` is available:

```bash
# Create a migration after editing apps/api/prisma/schema.prisma, and apply it
docker compose exec api npm run prisma:migrate:dev --workspace @velora/api -- --name <change_name>

# Apply pending migrations (also runs automatically on API startup)
docker compose exec api npm run prisma:migrate:deploy --workspace @velora/api

# Check migration status
docker compose exec api npm run prisma:migrate:status --workspace @velora/api

# Regenerate the Prisma client after schema changes
docker compose exec api npm run prisma:generate --workspace @velora/api
```

Migrations are committed under `apps/api/prisma/migrations`.

## Quality checks (host)

```bash
npm install
npm run lint
npm run format:check
npm run typecheck    # also generates the Prisma client
npm test             # API unit tests and web tests (no database needed)
npm run test:integration
```

`test:integration` runs the API against a separate **`velora_test`** database on the Compose
PostgreSQL (`localhost:${POSTGRES_HOST_PORT}`, credentials from `.env`). The database is created
and migrated automatically, and its tables are truncated between tests. Your development data is
never touched; the setup refuses any database whose name does not end in `_test`. Override it
with `TEST_DATABASE_URL` if needed.

## Public preview with Cloudflare Quick Tunnel

The `tunnel` service uses the official `cloudflare/cloudflared` image and belongs to the `tunnel`
Compose profile, so it never starts with a plain `docker compose up`. It exposes only the
frontend (`web:5173`); the API is reached through the frontend's `/api` proxy and PostgreSQL is
never exposed.

Start it (the regular stack must be running or it will be started):

```bash
docker compose --profile tunnel up -d tunnel   # or: npm run tunnel:up
```

Find the public URL in the logs (look for `https://<random-words>.trycloudflare.com`):

```bash
docker compose logs tunnel                     # or: npm run tunnel:url
```

Open that URL on any device (phone, another computer, someone else's network). The URL changes
every time the tunnel starts and stops working as soon as the tunnel stops.

Stop it:

```bash
docker compose --profile tunnel rm --stop --force tunnel   # or: npm run tunnel:down
```

Notes:

- Vite only accepts the host names `localhost`, IP addresses and `*.trycloudflare.com`
  (`server.allowedHosts`). Other `Host` headers receive `403`.
- Sign-in works through the tunnel because `AUTH_TRUSTED_ORIGINS` allows
  `https://*.trycloudflare.com`. Password-reset links open on the address where they were
  requested.
- Anyone with the URL can access your local app while the tunnel runs. Share it only with people
  you trust and stop it when you are done. Quick Tunnels have no uptime guarantee and are meant
  for development previews only, not production hosting.

## Stopping the environment

```bash
docker compose --profile tunnel --profile mail down    # stop and remove all containers (keeps the database)
docker compose --profile tunnel --profile mail down -v # also delete the database volume (irreversible)
```

`npm run docker:down` stops the regular stack (it does not include the tunnel or mail profiles).
