# Stage 10: AI log

## Tools
- Claude (Claude Code)

## Conversations
- Claude Code session in VS Code, 7 Dec 2026 (Claude Code has no share link): stage 10 built by a subagent from the stage 10 guide, after the architecture decisions (repository layer, schema, ownership, edit on the detail page) were approved.

## Key requests
### 1. MariaDB in Docker and the schema
- Asked: follow the guide: `docker-compose.yml` with `mariadb:11.4`, the passwords from `.env` (`${DB_PASSWORD:?...}`), a named volume, `database/schema.sql` mounted in `/docker-entrypoint-initdb.d`, a healthcheck; `users`, `categorii` and the entity table with primary keys, foreign keys, ENUM and BOOLEAN; the app connects as its own user, never as root.
- Got: `docker-compose.yml` (container `savoro-db`), `.env.example` at the root and in `backend/`, `.gitignore` with `.env`, `node_modules`, `dist`, and a schema with 11 InnoDB tables: `users`, `categorii`, `restaurante`, `profiluri_restaurante`, `program_restaurant`, `meniu`, `livratori`, `comenzi`, `istoric_comenzi`, `recenzii`, `chei_idempotenta`. Named foreign keys (CASCADE / SET NULL as the guide explains), an index on every foreign key and on `comenzi.stare`, ENUM values equal to `constants.js`, `DATETIME(3)` for dates. The seed is the same as `seed.json`, with the lifecycle values the in-memory store showed by default (state, payment, delivery step, history).
- Changed or rejected: More tables than the guide's three, because the app already has five resources and the order lifecycle; one JSON field per table would have hidden the relations. The opening hours reference the profile (not the restaurant), so deleting a profile deletes its hours. The idempotency table stores a SHA-256 of the body instead of the whole body (fixed size, no "data too long").

### 2. The backend on the database, without rewriting the rules
- Asked: keep the routes and the rules in `src/reguli/`, replace only the data layer: one async repository per resource, an in-memory version for the tests and a MariaDB version for the server; the `db.js` pool, `import "dotenv/config"` and the `SELECT 1` check in `server.js`; parameterized queries, a reused JOIN, `ER_NO_REFERENCED_ROW_2` -> 400, `GET /categorii`.
- Got: `src/db.js`, `src/data/mariadb/store.js` (repositories, transactions with `beginTransaction` / `commit` / `rollback`), `src/data/mariadb/mapari.js` (pure row <-> JSON functions), `src/data/store.js` with the same async interface, async routes (Express 5 forwards their errors), `src/routes/categorii.js`, and the error handler mapping foreign key errors to 400, duplicates to 409 and an unreachable database to 503. Every `comenzi` query has `AND c.user_id = ?` with `DEMO_USER_ID = 1`.
- Changed or rejected: `INSERT ... SET ?` / `UPDATE ... SET ?` with objects instead of building `col = ?` lists: the keys come from a whitelist, so a grep for `${` finds only the constant SELECT fragments. The category stays computed by the server (from the menu or the restaurant), so a client `categorie_id` is ignored and the foreign key error is covered by a test with a fake store. The server prints the error code when the message is empty (an `AggregateError` for ECONNREFUSED on IPv4 + IPv6).

### 3. Edit and delete on the detail page
- Asked: reuse the form for add and edit (`onAdd` -> `onSubmit`, `initial`, `submitLabel`, `resetDupaSalvare`), keep the stage 7 testids, add `detail-edit` and `detail-delete`, show the category on the card, add `fetchCategorii` to `api.js`, `"categories": "categorii"` in `tw.json`.
- Got: `ComandaForm` in two modes (the edit mode sends `{ preparat, restaurant, livrare }` and shows the server error in `form-error`), "Editează" / "Renunță" / "Șterge" on the detail page (`window.confirm`, then back to `/`), a category tag on each card, `fetchCategorii` with a test. A new server rule: the dish and restaurant change only while the order is "Plasată" (409 otherwise).
- Changed or rejected: No category select in the form (the guide's TaskFlow has one): in Savoro the category follows the restaurant or the menu dish, so letting the client pick it would allow wrong data.

### 4. Checks
- Asked: run everything that can be run: Docker, the JOIN, curl on every route, persistence, reset, tests, lint, build.
- Got: `docker compose up -d` healthy; the JOIN shows the 6 orders with their category names and diacritics intact; `CURRENT_USER()` is `savoro@%`, not root. Over curl: list 200, detail 200, `GET /categorii` 200, POST 201 (with `categorie_id: 99` ignored), a `DROP TABLE` title saved as text (201), `/comenzi/1%20OR%201=1` -> 400, edit 200, edit of a delivered order 409, delete 204 then 404, dispatch 200. The data survived a server restart and `docker compose down` + `up -d`; `down -v` + `up -d` brought back the 6 seed orders. Backend `npm test`: 65 passing with the database (62 without it, the 3 MariaDB tests skipped); frontend `npm test` 512 passing, `npm run lint` clean, `npm run build` ok.
- Changed or rejected: The guide's `docker compose exec db mariadb -u savoro -p ...` asks for the password interactively, so the same queries were run through mysql2 with the app's settings. The browser flow (edit / delete clicks) was not tested with an automated browser.

## What I learned / what did not work
- `schema.sql` runs only on an empty volume: after a change, `docker compose down -v` and `up -d`.
- MariaDB returns BOOLEAN as 0 / 1, so every row goes through a mapper before reaching the frontend.
- With `timezone: "Z"` in the pool, `DATETIME(3)` keeps the milliseconds and the ISO strings round-trip exactly.
- `utf8mb4_unicode_ci` compares without case and without accents, so a UNIQUE column can refuse a name that the JavaScript check accepted; the error handler turns that into 409 instead of 500.
- A failed INSERT (for example a foreign key error) still uses up an AUTO_INCREMENT id, so ids can skip numbers.
