# Stage 11: AI log

## Tools
- Claude (Claude Code)

## Conversations
- Claude Code session in VS Code, 7 Dec 2026 (Claude Code has no share link): stage 11 built by a subagent from the stage 11 guide, after the decisions beyond the guide (roles on the account, one visibility rule for orders, per-user idempotency keys, public home page) were approved.

## Key requests
### 1. Accounts, hashed passwords and the token
- Asked: follow the guide: `bcryptjs` and `jsonwebtoken`, `POST /auth/register` (201 `{ token, user }`, 409 for an email already used), `POST /auth/login` (401 with the same message for a wrong password and an unknown email), `GET /auth/me`, bcrypt cost 10, the hash never sent back, `middleware/auth.js` with `requireAuth`, and a server that refuses to start without a `JWT_SECRET` of at least 32 characters; `JWT_SECRET` and `JWT_EXPIRES_IN=2h` in `backend/.env.example`.
- Got: `routes/auth.js`, `middleware/auth.js` (`requireAuth`, `incarcaCont`, `requireRol`), `token.js` (HS256, payload `{ sub, email, rol }`, `problemaJwtSecret()` used by `server.js` and tested on its own), `validation/auth.js`. The accounts live in the store (MariaDB or memory) like every other resource. Five demo accounts with the password `parola123` (one bcrypt hash, generated with `bcryptjs` and checked to start with `$2b$10$`).
- Changed or rejected: The guide's routes use the pool directly; here they go through the repository layer from stage 10, so the tests run without Docker. Login also compares against a dummy hash when the email is unknown, so both failures take about the same time. Passwords over 72 bytes are refused, because bcrypt would silently ignore the rest.

### 2. The ownership rule and the roles
- Asked: remove the demo user constant everywhere; the owner only from `req.user.id`; another user's order -> 404 on GET, PATCH and DELETE. Beyond the guide: the role lives on the account (client, restaurant, livrator, admin), register always creates a client, one scope helper for every orders query, each role doing only its own transitions, per-user idempotency keys, ownership on the other resources.
- Got: `users.rol`, `users.restaurant_id`, `livratori.user_id`, `recenzii.user_id`, `chei_idempotenta` with the key `(user_id, cheie)`; `reguli/acces.js` with `filtruComenzi(cont)` (SQL for MariaDB) and `comandaInScop` (the same rule for the in-memory store); the role checks inside `modificareComanda` (403 for the wrong role, 409 when the change is impossible for everyone, 404 outside the scope). Mutations on the menu, restaurant profiles, couriers and reviews check the role and the owner.
- Changed or rejected: The "Livrată" checkbox on `/` stays a client action (the course checks it from the list), so the client may still mark his own order delivered; restaurants and couriers use it only for their own step. A price sent by a client is ignored, like the other server-computed fields. The role is read from the token, so a role change needs a new login (written in the README as a trade-off).

### 3. The frontend
- Asked: the guide's `api.js` (token in `localStorage` under `savoro_token`, `Authorization` sent automatically, 401 on a protected route -> logout), `AuthContext.jsx`, `ProtectedRoute.jsx`, the login and register pages with the required `data-testid`, the user's name and "Ieșire" in the header; beyond the guide: no more role switcher, `/` stays public, the role pages need the matching account.
- Got: the files from the guide, styled with the "Pădure" tokens; the orders section on `/` only for a logged-in client (a call to log in for visitors, the way to the role page for the other roles); `/cos` usable without an account, "Plasează" goes to `/login` and back; `/comenzi/:id`, `/cont` and the role pages private; the restaurant and courier pages use the account's restaurant / courier instead of a select; `/cont` shows the account's name and email, read-only.
- Changed or rejected: `ProtectedRoute` passes the layout context on (`<Outlet context={...} />`): a plain `<Outlet />` would replace it with `undefined` and break `useMagazin()` on the private pages. The phone, the addresses and the favourites are now stored per account (`profil:<id>`, `favorite:<id>`), and the cart is emptied at logout, so two accounts on one browser do not see each other's data.

### 4. Checks
- Asked: run the guide's checks with curl, the database query on the hashes, every test suite, lint and build.
- Got: see the commands and their real output in the stage report; backend tests for register / login / `/auth/me`, bad and expired tokens, separate lists, 404 on another user's order, every role, per-user idempotency keys and the `JWT_SECRET` check; frontend tests for the `Authorization` header, the 401 handling, the per-account storage keys, the redirect after login and the register validation.
- Changed or rejected: The browser flow (login, reload, logout, two users) was not run with an automated browser.

## What I learned / what did not work
- 404, not 403, for another user's order: the answer does not even confirm that the order exists.
- The token is signed, not encrypted: its middle part can be read with `base64 -d`, so it must never hold a secret.
- A nested route that renders `<Outlet />` resets the outlet context; it has to pass it on.
- Keeping two copies of a rule (SQL and JavaScript) is a risk; the in-memory tests and the MariaDB integration test check the same cases on both.
