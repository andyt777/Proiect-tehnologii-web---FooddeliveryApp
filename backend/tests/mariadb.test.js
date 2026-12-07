// Etapa 10: testul de integrare pe MariaDB. Rulează doar când baza pornită cu docker compose răspunde
// (variabilele DB_* din backend/.env sau din shell); altfel se sare peste el, ca `npm test` să meargă și fără Docker.
// Lasă baza cum a găsit-o: tot ce creează, șterge la final.
// Etapa 11: cererile pleacă cu token-urile conturilor demo din schema.sql (Ana = 1, Bogdan = 2, admin = 5).
import "dotenv/config";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import mysql from "mysql2/promise";
import { createApp } from "../src/app.js";
import { creeazaStoreMariaDB } from "../src/data/mariadb/store.js";
import { tokenDemo } from "./helpers.js";

let pool = null;
let server = null;
let baza = "";
let motiv = "";

before(async () => {
  if (!process.env.DB_PASSWORD) {
    motiv = "DB_PASSWORD nu e setat (backend/.env lipsește)";
    return;
  }
  const incercare = mysql.createPool({
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || "savoro",
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || "savoro",
    charset: "utf8mb4",
    timezone: "Z",
    connectionLimit: 4,
    connectTimeout: 2000,
  });
  try {
    await incercare.query("SELECT 1");
  } catch (err) {
    motiv = `MariaDB nu răspunde (${err.code ?? err.message})`;
    await incercare.end();
    return;
  }
  pool = incercare;
  server = createApp({ store: creeazaStoreMariaDB(pool) }).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baza = `http://localhost:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (pool) await pool.end();
});

async function cerere(metoda, cale, corp, cine = "ana") {
  const antete = { "Content-Type": "application/json", ...(cine ? { Authorization: `Bearer ${tokenDemo(cine)}` } : {}) };
  const res = await fetch(`${baza}${cale}`, { method: metoda, headers: antete, body: corp === undefined ? undefined : JSON.stringify(corp) });
  const text = await res.text();
  return { status: res.status, body: text === "" ? null : JSON.parse(text) };
}

test("MariaDB: CRUD complet pe /comenzi, cu categoria din JOIN și istoricul în tranzacție", async (t) => {
  if (!pool) return t.skip(motiv);
  const categorii = (await cerere("GET", "/categorii")).body;
  assert.deepEqual(categorii.map((c) => c.nume), ["Asian", "Burgers", "Pizza"]);

  const creata = await cerere("POST", "/comenzi", { preparat: "Pizza Diavola × 2", restaurant: "Pizzeria Napoli", livrare: "standard" });
  assert.equal(creata.status, 201, JSON.stringify(creata.body));
  const id = creata.body.id;
  t.after(() => pool.query("DELETE FROM comenzi WHERE id = ?", [id]));
  assert.equal(creata.body.categorie, "Pizza");
  assert.equal(creata.body.pret, 96);
  assert.equal(creata.body.livrata, false);
  assert.deepEqual(creata.body.istoric.map((e) => e.stare), ["plasata"]);
  assert.deepEqual((await cerere("GET", `/comenzi/${id}`)).body, creata.body);
  assert.ok((await cerere("GET", "/comenzi")).body.some((c) => c.id === id));

  const editata = await cerere("PATCH", `/comenzi/${id}`, { preparat: "Burger vegetarian", restaurant: "Burger Van", livrare: "express" });
  assert.equal(editata.status, 200);
  assert.equal(editata.body.categorie, "Burgers");
  assert.equal(editata.body.pret, 36);

  const livrata = await cerere("PATCH", `/comenzi/${id}`, { livrata: true });
  assert.equal(livrata.body.livrata, true);
  assert.deepEqual(livrata.body.istoric.map((e) => e.stare), ["plasata", "livrata"]);
  assert.equal((await cerere("PATCH", `/comenzi/${id}`, { preparat: "Altceva" })).status, 409);

  assert.equal((await cerere("DELETE", `/comenzi/${id}`)).status, 204);
  assert.equal((await cerere("GET", `/comenzi/${id}`)).status, 404);
  const [istoric] = await pool.query("SELECT COUNT(*) AS n FROM istoric_comenzi WHERE comanda_id = ?", [id]);
  assert.equal(Number(istoric[0].n), 0, "ON DELETE CASCADE șterge și istoricul");
});

test("MariaDB: un text cu ghilimele și DROP TABLE se salvează intact; /comenzi/1 OR 1=1 nu dă 200", async (t) => {
  if (!pool) return t.skip(motiv);
  const preparat = "x'); DROP TABLE comenzi; -- \"ghilimele\"";
  const r = await cerere("POST", "/comenzi", { preparat, restaurant: "Sushi Kyo", livrare: "ridicare" });
  assert.equal(r.status, 201);
  t.after(() => pool.query("DELETE FROM comenzi WHERE id = ?", [r.body.id]));
  assert.equal((await cerere("GET", `/comenzi/${r.body.id}`)).body.preparat, preparat);
  assert.equal((await cerere("GET", "/comenzi/1%20OR%201=1")).status, 400);
  const [tabele] = await pool.query("SHOW TABLES LIKE 'comenzi'");
  assert.equal(tabele.length, 1);
});

test("MariaDB: Idempotency-Key se păstrează în tabelă; profilul restaurantului cu program", async (t) => {
  if (!pool) return t.skip(motiv);
  const cheie = `test-${Date.now()}`;
  const corp = { preparat: "Ramen cu porc", restaurant: "Sushi Kyo", livrare: "standard" };
  const trimite = (body, cine = "ana") => fetch(`${baza}/comenzi`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": cheie, Authorization: `Bearer ${tokenDemo(cine)}` },
    body: JSON.stringify(body),
  });
  const prima = await (await trimite(corp)).json();
  t.after(() => pool.query("DELETE FROM comenzi WHERE id = ?", [prima.id]));
  const a2a = await trimite(corp);
  assert.equal(a2a.status, 201);
  assert.equal(a2a.headers.get("idempotent-replayed"), "true");
  assert.equal((await a2a.json()).id, prima.id);
  assert.equal((await trimite({ ...corp, preparat: "Altceva" })).status, 409);
  const bogdan = await trimite(corp, "bogdan");
  assert.equal(bogdan.status, 201, "Etapa 11: aceeași cheie la alt cont = o comandă nouă");
  const aLuiBogdan = await bogdan.json();
  t.after(() => pool.query("DELETE FROM comenzi WHERE id = ?", [aLuiBogdan.id]));
  assert.notEqual(aLuiBogdan.id, prima.id);
  assert.equal(bogdan.headers.get("idempotent-replayed"), null);

  const existent = (await cerere("GET", "/restaurante/sushi-kyo")).status === 200;
  if (existent) return;
  t.after(() => pool.query("DELETE p FROM profiluri_restaurante p JOIN restaurante r ON r.id = p.restaurant_id WHERE r.slug = 'sushi-kyo'"));
  const program = { luni: { deschide: "10:00", inchide: "22:00" }, marti: null, miercuri: null, joi: null, vineri: null, sambata: null, duminica: { deschide: "18:00", inchide: "02:00" } };
  const profil = await cerere("POST", "/restaurante", { id: "sushi-kyo", descriere: "Test", telefon: "", pauzat: false, program }, "admin");
  assert.equal(profil.status, 201, JSON.stringify(profil.body));
  assert.deepEqual(profil.body, { id: "sushi-kyo", descriere: "Test", telefon: "", pauzat: false, program });
  const pauza = await cerere("PATCH", "/restaurante/sushi-kyo", { pauzat: true }, "admin");
  assert.equal(pauza.body.pauzat, true);
  assert.deepEqual(pauza.body.program, program);
});

test("MariaDB (Etapa 11): conturile demo, liste separate, 404 pe comanda altcuiva, scopul restaurantului și al livratorului", async (t) => {
  if (!pool) return t.skip(motiv);
  const proprii = (await cerere("GET", "/comenzi")).body;
  const [randuri] = await pool.query("SELECT id FROM comenzi WHERE user_id = 1 ORDER BY id");
  assert.deepEqual(proprii.map((c) => c.id), randuri.map((r) => r.id));
  for (const metoda of ["GET", "PATCH", "DELETE"]) {
    assert.equal((await cerere(metoda, "/comenzi/4", metoda === "PATCH" ? { livrata: false } : undefined)).status, 404, metoda);
  }
  assert.equal((await cerere("GET", "/comenzi/4", undefined, "bogdan")).status, 200);
  assert.equal((await cerere("GET", "/comenzi", undefined, null)).status, 401);

  const restaurant = (await cerere("GET", "/comenzi", undefined, "restaurant")).body;
  assert.ok(restaurant.length > 0 && restaurant.every((c) => c.restaurant === "Pizzeria Napoli"));
  const livrator = (await cerere("GET", "/comenzi", undefined, "livrator")).body;
  assert.ok(livrator.every((c) => c.livratorId === 1 || (c.livratorId === null && c.livrare !== "ridicare")));
  const toate = (await cerere("GET", "/comenzi", undefined, "admin")).body;
  const [numar] = await pool.query("SELECT COUNT(*) AS n FROM comenzi");
  assert.equal(toate.length, Number(numar[0].n));
});

test("MariaDB (Etapa 11): register salvează doar hash-ul bcrypt; login, /auth/me, 409 la email dublat", async (t) => {
  if (!pool) return t.skip(motiv);
  const email = `test-${Date.now()}@savoro.local`;
  t.after(() => pool.query("DELETE FROM users WHERE email = ?", [email]));
  const r = await cerere("POST", "/auth/register", { nume: "Test DB", email, parola: "parola-db-123", rol: "admin" }, null);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.user.rol, "client");
  const [rows] = await pool.query("SELECT parola_hash, rol FROM users WHERE email = ?", [email]);
  assert.match(rows[0].parola_hash, /^\$2b\$10\$/);
  assert.notEqual(rows[0].parola_hash, "parola-db-123");
  assert.equal(rows[0].rol, "client");
  assert.equal((await cerere("POST", "/auth/register", { nume: "Test DB", email, parola: "parola-db-123" }, null)).status, 409);
  const login = await cerere("POST", "/auth/login", { email, parola: "parola-db-123" }, null);
  assert.equal(login.status, 200);
  const gresit = await cerere("POST", "/auth/login", { email, parola: "gresita-123" }, null);
  const inexistent = await cerere("POST", "/auth/login", { email: `nu-${email}`, parola: "parola-db-123" }, null);
  assert.deepEqual([gresit.status, gresit.body], [inexistent.status, inexistent.body]);
});
