# Stage 12: AI log

## Tools
- Claude (Claude Code)

## Conversations
- Claude Code session in VS Code, 14 Dec 2026 (Claude Code has no share link): stage 12 built from the stage 12 guide, then checked from a fresh clone of the repository.

## Key requests
### 1. The backend in a container
- Asked: follow the guide: `server.js` retries the database connection (10 tries, 3 s apart), `backend/Dockerfile` on `node:22-alpine` with `npm ci --omit=dev`, the source copied after the dependencies, `USER node`, and `backend/.dockerignore`.
- Got: the guide's files. The retry keeps the stage 10 fix for an empty `AggregateError` message (it prints the error code instead), does not wait after the last try, and reads an optional `DB_RETRIES`.
- Changed or rejected: `tests` is also in `.dockerignore`, so the test files do not end up in the production image.

### 2. The frontend in a container
- Asked: the two-step `frontend/Dockerfile` (Node builds, nginx serves), `VITE_API_URL` as a build argument, `frontend/nginx.conf` with `try_files` for React Router and a long cache for `/assets/`.
- Got: the guide's files; the final image is about 76 MB and has no Node. Beyond the guide: gzip for text files, `Cache-Control: no-cache` for `index.html` (so a new build is picked up at once), `X-Content-Type-Options` and `Referrer-Policy` headers.
- Changed or rejected: nginx does not inherit `add_header` from the `server` block into a `location` that has its own `add_header`, so the security headers are repeated in those blocks.

### 3. Compose and the .env file
- Asked: three services `db`, `backend`, `frontend`; `DB_HOST: db`; `CORS_ORIGIN` on the frontend port; `depends_on` with `service_healthy`; the database port no longer published; `${VAR:?...}` for the secrets; `.env.example` that starts the app as it is.
- Got: the guide's `docker-compose.yml` with the Savoro names (`savoro`, `savoro-db`, ...). Beyond the guide: a healthcheck on the backend (`wget` on `/health`) and the frontend waits for it to be healthy; `docker-compose.dev.yml` publishes MariaDB on `127.0.0.1:3306` only for `npm run dev`, because without a published port the local backend could no longer reach the database.
- Changed or rejected: the development file is not named `docker-compose.override.yml`, because compose would load it automatically and the checker's clean clone would then publish 3306 too (and fail if that port is taken).

### 4. Checks
- Asked: the from-scratch test of step 7.
- Got: a fresh clone in a temporary folder, the `.env.example` values, `docker compose up --build -d`: the three services healthy, `/comenzi/1` on the frontend answers 200 with `index.html`, the built JavaScript contains `http://localhost:3001`, CORS allows the frontend origin, login works, an order added before `docker compose down` is still there after `up -d`, the backend runs as `node` (uid 1000). All 94 backend tests pass.
- Changed or rejected: on my computer port 8080 is taken by another program, so the test used `FRONTEND_PORT=8081` (the guide's way to change a port). The test containers got other names, because my development database already uses `savoro-db`. Login through the browser was not run with an automated browser; it was checked with the same requests from Node.

## What I learned / what did not work
- The React code runs in the browser, not in the container: the API address must be the one seen from the computer, `localhost:3001`, not `backend:3001`.
- Vite writes `VITE_*` values into the files at build time, so changing them needs a rebuild, not a restart.
- `try_files ... /index.html` is what the Vite dev server did silently; nginx needs it written down.
- `depends_on` alone only orders the start; with `condition: service_healthy` it waits until the service really works.
