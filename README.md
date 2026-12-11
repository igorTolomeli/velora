# Velora

Multi-tenant SaaS platform for independent professionals and small service businesses
(physiotherapists, aesthetic professionals and other appointment-based services).

This repository currently contains the **platform foundation only**: project structure, tooling,
database foundation for multi-tenancy, Docker environment and an optional public preview tunnel.
Business modules (customers, scheduling, finance, etc.) are not implemented yet.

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

| Variable             | Purpose                                                          |
| -------------------- | ---------------------------------------------------------------- |
| `POSTGRES_USER`      | Database user                                                    |
| `POSTGRES_PASSWORD`  | Database password (use URL-safe characters)                      |
| `POSTGRES_DB`        | Database name                                                    |
| `POSTGRES_HOST_PORT` | Host port for PostgreSQL (default `5432`)                        |
| `API_HOST_PORT`      | Host port for direct API access (default `3000`)                 |
| `WEB_HOST_PORT`      | Host port for the frontend (default `5173`)                      |
| `WATCH_POLLING`      | `true` enables file polling for hot reload (required on Windows) |

If a default port is already used by another project, change the corresponding `*_HOST_PORT`.
All ports are bound to `127.0.0.1`, so nothing is reachable from your network.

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
npm test
```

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
- Anyone with the URL can access your local app while the tunnel runs. Share it only with people
  you trust and stop it when you are done. Quick Tunnels have no uptime guarantee and are meant
  for development previews only, not production hosting.

## Stopping the environment

```bash
docker compose --profile tunnel down    # stop and remove all containers (keeps the database)
docker compose --profile tunnel down -v # also delete the database volume (irreversible)
```

`npm run docker:down` stops the regular stack (it does not include the tunnel profile).
