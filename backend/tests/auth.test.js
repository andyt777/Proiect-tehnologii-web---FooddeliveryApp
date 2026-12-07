// Stage 11: register, login, /auth/me, the token middleware and the JWT_SECRET start-up check.
import { test } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app.js";
import { creeazaStore } from "../src/data/store.js";
import { problemaJwtSecret } from "../src/token.js";
import { EMAILURI, PAROLA_DEMO, porneste } from "./helpers.js";

const MESAJ_SECRET = "JWT_SECRET lipsește sau e prea scurt (minimum 32 de caractere).";

// An app whose store the test can inspect (the stored hash)
async function cuStore(t) {
  const store = creeazaStore();
  const server = createApp({ store }).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const baza = `http://localhost:${server.address().port}`;
  async function cerere(metoda, cale, corp, token) {
    const res = await fetch(`${baza}${cale}`, {
      method: metoda,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: corp === undefined ? undefined : JSON.stringify(corp),
    });
    const text = await res.text();
    return { status: res.status, body: text === "" ? null : JSON.parse(text) };
  }
  return { store, cerere };
}

test("problemaJwtSecret: lipsă, gol sau sub 32 de caractere -> mesajul de oprire; 32+ -> null", () => {
  for (const secret of [undefined, null, "", "scurt", "x".repeat(31), 12345678901234567890123456789012]) {
    assert.equal(problemaJwtSecret(secret), MESAJ_SECRET, String(secret));
  }
  assert.equal(problemaJwtSecret("x".repeat(32)), null);
  assert.equal(problemaJwtSecret("schimba-ma-cu-un-secret-lung-si-aleator-minim-32-caractere"), null);
});

test("POST /auth/register -> 201 { token, user }; parola e salvată doar ca hash bcrypt $2b$10$", async (t) => {
  const { store, cerere } = await cuStore(t);
  const r = await cerere("POST", "/auth/register", { nume: "  Maria  ", email: " Maria@Savoro.Local ", parola: "secreta123" });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.deepEqual(Object.keys(r.body).sort(), ["token", "user"]);
  assert.deepEqual(r.body.user, { id: 6, nume: "Maria", email: "maria@savoro.local", rol: "client", restaurant: null, livratorId: null });
  assert.equal(r.body.token.split(".").length, 3);
  assert.doesNotMatch(JSON.stringify(r.body), /secreta123|\$2b\$/);

  const salvat = await store.users.gasesteDupaEmail("maria@savoro.local");
  assert.notEqual(salvat.parolaHash, "secreta123");
  assert.match(salvat.parolaHash, /^\$2b\$10\$/);
  assert.equal(await bcrypt.compare("secreta123", salvat.parolaHash), true);

  const payload = jwt.decode(r.body.token);
  assert.deepEqual([payload.sub, payload.email, payload.rol], ["6", "maria@savoro.local", "client"]);
  assert.equal(payload.exp - payload.iat, 2 * 60 * 60, "JWT_EXPIRES_IN implicit: 2h");
  assert.equal("parola" in payload || "parolaHash" in payload, false);
});

test("register ignoră rolul trimis: orice cont nou e client", async (t) => {
  const { cerere } = await cuStore(t);
  const r = await cerere("POST", "/auth/register", { nume: "Hacker", email: "h@x.ro", parola: "parola123", rol: "admin", restaurant_id: 1, id: 1 });
  assert.equal(r.status, 201);
  assert.equal(r.body.user.rol, "client");
  assert.notEqual(r.body.user.id, 1);
  assert.equal(jwt.decode(r.body.token).rol, "client");
  assert.equal((await cerere("GET", "/comenzi", undefined, r.body.token)).body.length, 0, "un cont nou vede o listă goală");
});

test("register: email deja folosit (și cu alte majuscule) -> 409; date greșite -> 400", async (t) => {
  const { cerere } = await cuStore(t);
  for (const email of ["ana@savoro.local", "ANA@savoro.local"]) {
    const r = await cerere("POST", "/auth/register", { nume: "Ana", email, parola: "parola1234" });
    assert.equal(r.status, 409, email);
    assert.deepEqual(r.body, { error: "Există deja un cont cu acest email" });
  }
  const gresite = [
    [{ email: "a@b.ro", parola: "parola123" }, /Numele este obligatoriu/],
    [{ nume: "   ", email: "a@b.ro", parola: "parola123" }, /Numele este obligatoriu/],
    [{ nume: "Ana", email: "fara-arond", parola: "parola123" }, /Email invalid/],
    [{ nume: "Ana", email: "a@b.ro", parola: "scurta" }, /minimum 8 caractere/],
    [{ nume: "Ana", email: "a@b.ro", parola: 12345678 }, /minimum 8 caractere/],
    [{ nume: "Ana", email: "a@b.ro", parola: "ă".repeat(40) }, /72 de octeți/],
  ];
  for (const [corp, mesaj] of gresite) {
    const r = await cerere("POST", "/auth/register", corp);
    assert.equal(r.status, 400, JSON.stringify(corp));
    assert.match(r.body.error, mesaj);
  }
});

test("POST /auth/login: cont demo -> 200 { token, user }; email cu majuscule merge", async (t) => {
  const { cerere } = await porneste(t, { ca: null });
  const r = await cerere("POST", "/auth/login", { email: "ANA@savoro.local", parola: PAROLA_DEMO });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.user, { id: 1, nume: "Ana Demo", email: EMAILURI.ana, rol: "client", restaurant: null, livratorId: null });
  const me = await cerere("GET", "/auth/me", undefined, { token: r.body.token });
  assert.equal(me.status, 200);
  assert.deepEqual(me.body, r.body.user);
  const restaurant = await cerere("POST", "/auth/login", { email: EMAILURI.restaurant, parola: PAROLA_DEMO });
  assert.deepEqual(restaurant.body.user.restaurant, { slug: "pizzeria-napoli", nume: "Pizzeria Napoli" });
  const livrator = await cerere("POST", "/auth/login", { email: EMAILURI.livrator, parola: PAROLA_DEMO });
  assert.equal(livrator.body.user.livratorId, 1);
});

test("POST /auth/login: parolă greșită și email inexistent -> 401 cu exact același mesaj", async (t) => {
  const { cerere } = await porneste(t, { ca: null });
  const parolaGresita = await cerere("POST", "/auth/login", { email: EMAILURI.ana, parola: "gresita" });
  const emailInexistent = await cerere("POST", "/auth/login", { email: "nimeni@savoro.local", parola: PAROLA_DEMO });
  const gol = await cerere("POST", "/auth/login", {});
  for (const r of [parolaGresita, emailInexistent, gol]) {
    assert.equal(r.status, 401);
    assert.deepEqual(r.body, { error: "Email sau parolă greșită" });
  }
});

test("requireAuth: fără token sau cu antet greșit -> 401 „Autentificare necesară”", async (t) => {
  const { cerere } = await porneste(t, { ca: null });
  for (const antete of [{}, { Authorization: "" }, { Authorization: "Bearer" }, { Authorization: "Basic abc" }, { Authorization: "bearer x.y.z" }]) {
    const r = await cerere("GET", "/comenzi", undefined, { antete });
    assert.equal(r.status, 401, JSON.stringify(antete));
    assert.deepEqual(r.body, { error: "Autentificare necesară" });
  }
  assert.equal((await cerere("GET", "/auth/me")).status, 401);
});

test("requireAuth: token stricat, expirat, semnat cu alt secret sau fără semnătură -> 401 „Token invalid sau expirat”", async (t) => {
  const { cerere } = await porneste(t, { ca: null });
  const secret = process.env.JWT_SECRET;
  const continut = { sub: "1", email: EMAILURI.ana, rol: "client" };
  const nesemnat = `${Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url")}.${Buffer.from(JSON.stringify({ ...continut, rol: "admin" })).toString("base64url")}.`;
  const tokenuri = [
    "abc",
    "a.b.c",
    jwt.sign(continut, "alt-secret-de-cel-putin-32-de-caractere!!"),
    jwt.sign({ ...continut, exp: Math.floor(Date.now() / 1000) - 60 }, secret),
    jwt.sign({ ...continut, rol: "superadmin" }, secret),
    jwt.sign({ ...continut, sub: "abc" }, secret),
    nesemnat,
  ];
  for (const token of tokenuri) {
    const r = await cerere("GET", "/comenzi", undefined, { token });
    assert.equal(r.status, 401, token);
    assert.deepEqual(r.body, { error: "Token invalid sau expirat" });
  }
});

test("token valid al unui cont care nu mai există -> 401", async (t) => {
  const { cerere } = await porneste(t, { ca: null });
  const token = jwt.sign({ sub: "999", email: "fantoma@savoro.local", rol: "client" }, process.env.JWT_SECRET);
  assert.deepEqual((await cerere("GET", "/auth/me", undefined, { token })).body, { error: "Utilizatorul nu mai există" });
  assert.equal((await cerere("GET", "/comenzi", undefined, { token })).status, 401);
});

test("rutele publice merg fără token: /health, /meniu, /restaurante, /categorii, /recenzii, /livratori", async (t) => {
  const { cerere } = await porneste(t, { ca: null });
  for (const cale of ["/health", "/meniu", "/meniu/p1", "/restaurante", "/categorii", "/recenzii", "/livratori"]) {
    assert.equal((await cerere("GET", cale)).status, 200, cale);
  }
  const livratori = (await cerere("GET", "/livratori")).body;
  for (const l of livratori) assert.deepEqual(Object.keys(l).sort(), ["activ", "id", "nume", "online"], "nimic personal în lista publică");
});
