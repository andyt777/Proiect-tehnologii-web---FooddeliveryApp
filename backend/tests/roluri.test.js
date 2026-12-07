// Stage 11: the ownership rule and the roles. The owner and the role come only from the token (req.user / req.cont);
// an order outside an account's scope gives 404 (it "does not exist" for that account); a wrong role gives 403.
import { test } from "node:test";
import assert from "node:assert/strict";
import { porneste } from "./helpers.js";

const SAMPLE = { restaurant: "Pizzeria Napoli", livrare: "standard" };
const ids = (lista) => lista.map((c) => c.id);

async function inregistreaza(cerere, nume) {
  const r = await cerere("POST", "/auth/register", { nume, email: `${nume.toLowerCase()}@test.local`, parola: "parola-test-1" }, { ca: null });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body.token;
}

// --- proprietatea comenzilor (cerințele S11-R4, S11-R5, S11-R6) ---

test("Ana și Bogdan văd liste complet separate (comenzile 1-3 și 4-6)", async (t) => {
  const { cerere, ca } = await porneste(t);
  assert.deepEqual(ids((await cerere("GET", "/comenzi")).body), [1, 2, 3]);
  assert.deepEqual(ids((await ca("bogdan")("GET", "/comenzi")).body), [4, 5, 6]);
});

test("comanda altui client -> 404 la GET, PATCH și DELETE, iar comanda rămâne neatinsă", async (t) => {
  const { cerere, ca } = await porneste(t);
  for (const [metoda, corp] of [["GET"], ["PATCH", { livrata: false }], ["PATCH", { preparat: "Furată" }], ["DELETE"]]) {
    const r = await cerere(metoda, "/comenzi/4", corp);
    assert.equal(r.status, 404, metoda);
    assert.deepEqual(r.body, { error: "Comanda nu există" });
  }
  assert.equal((await cerere("POST", "/recenzii", { comandaId: 4, nota: 1 })).status, 400, "nici recenzie pe comanda altcuiva");
  const aLuiBogdan = await ca("bogdan")("GET", "/comenzi/4");
  assert.equal(aLuiBogdan.status, 200);
  assert.equal(aLuiBogdan.body.preparat, "Ramen cu porc");
  assert.equal(aLuiBogdan.body.livrata, true);
});

test("ca verificarea automată: doi utilizatori noi, elementul primului nu apare la al doilea și dă 404", async (t) => {
  const { cerere } = await porneste(t, { ca: null });
  const unu = await inregistreaza(cerere, "Primul");
  const doi = await inregistreaza(cerere, "Doilea");
  const creata = await cerere("POST", "/comenzi", { preparat: "X", livrata: false, ...SAMPLE }, { token: unu });
  assert.equal(creata.status, 201);
  assert.deepEqual(ids((await cerere("GET", "/comenzi", undefined, { token: unu })).body), [creata.body.id]);
  assert.deepEqual((await cerere("GET", "/comenzi", undefined, { token: doi })).body, []);
  for (const [metoda, corp] of [["GET"], ["PATCH", { livrata: true }], ["DELETE"]]) {
    assert.equal((await cerere(metoda, `/comenzi/${creata.body.id}`, corp, { token: doi })).status, 404, metoda);
  }
  assert.equal((await cerere("GET", `/comenzi/${creata.body.id}`, undefined, { token: unu })).body.livrata, false);
});

test("user_id din corp sau din adresă e ignorat: proprietarul e mereu cel din token", async (t) => {
  const { cerere, ca } = await porneste(t);
  const r = await cerere("POST", "/comenzi", { preparat: "Pentru Bogdan?", ...SAMPLE, user_id: 2, userId: 2 });
  assert.equal(r.status, 201);
  assert.ok(ids((await cerere("GET", "/comenzi")).body).includes(r.body.id));
  assert.equal((await ca("bogdan")("GET", `/comenzi/${r.body.id}`)).status, 404);
  assert.deepEqual(ids((await cerere("GET", "/comenzi?user_id=2")).body), [1, 2, 3, r.body.id]);
  assert.equal((await cerere("GET", "/comenzi/4?user_id=2")).status, 404);
  assert.equal("user_id" in r.body || "userId" in r.body, false);
});

test("Idempotency-Key e per utilizator: aceeași cheie la alt cont dă o comandă nouă, nu comanda Anei", async (t) => {
  const { cerere, ca } = await porneste(t);
  const corp = { preparat: "Pizza Margherita", ...SAMPLE };
  const antete = { "Idempotency-Key": "cos-comun-1" };
  const ana = await cerere("POST", "/comenzi", corp, { antete });
  const bogdan = await ca("bogdan")("POST", "/comenzi", corp, { antete });
  assert.equal(bogdan.status, 201);
  assert.notEqual(bogdan.body.id, ana.body.id);
  assert.equal(bogdan.headers.get("idempotent-replayed"), null);
  const bogdanAltCorp = await ca("bogdan")("POST", "/comenzi", { ...corp, preparat: "Pizza Diavola" }, { antete: { "Idempotency-Key": "cos-comun-2" } });
  assert.equal(bogdanAltCorp.status, 201);
  const anaDinNou = await cerere("POST", "/comenzi", corp, { antete });
  assert.equal(anaDinNou.headers.get("idempotent-replayed"), "true");
  assert.equal(anaDinNou.body.id, ana.body.id);
  assert.equal((await ca("bogdan")("GET", `/comenzi/${ana.body.id}`)).status, 404);
});

// --- rolurile pe /comenzi ---

test("doar clienții plasează comenzi: restaurant, livrator și admin -> 403", async (t) => {
  const { ca } = await porneste(t);
  for (const rol of ["restaurant", "livrator", "admin"]) {
    const r = await ca(rol)("POST", "/comenzi", { preparat: "X", ...SAMPLE });
    assert.equal(r.status, 403, rol);
    assert.match(r.body.error, /Client/);
  }
});

test("restaurantul vede doar comenzile restaurantului lui (Pizzeria Napoli: 1 și 5)", async (t) => {
  const { ca } = await porneste(t);
  const restaurant = ca("restaurant");
  assert.deepEqual(ids((await restaurant("GET", "/comenzi")).body), [1, 5]);
  assert.equal((await restaurant("GET", "/comenzi/2")).status, 404);
  assert.equal((await restaurant("GET", "/comenzi/5")).status, 200);
});

test("adminul vede toate comenzile; un cont nou nu vede nimic", async (t) => {
  const { cerere, ca } = await porneste(t, { ca: null });
  assert.deepEqual(ids((await ca("admin")("GET", "/comenzi")).body), [1, 2, 3, 4, 5, 6]);
  const token = await inregistreaza(cerere, "Nou");
  assert.deepEqual((await cerere("GET", "/comenzi", undefined, { token })).body, []);
});

test("fiecare rol face doar tranzițiile lui: clientul nu acceptă, restaurantul nu anulează și nu editează", async (t) => {
  const { cerere, ca } = await porneste(t);
  const restaurant = ca("restaurant");
  const livrator = ca("livrator");
  const c = (await cerere("POST", "/comenzi", { preparat: "Pizza Margherita", ...SAMPLE })).body;

  let r = await cerere("PATCH", `/comenzi/${c.id}`, { stare: "acceptata", timpPreparare: 20 });
  assert.equal(r.status, 403);
  assert.match(r.body.error, /Rolul Client/);
  assert.equal((await restaurant("PATCH", `/comenzi/${c.id}`, { stare: "anulata", motiv: "Nu vrem" })).status, 403);
  assert.equal((await restaurant("PATCH", `/comenzi/${c.id}`, { preparat: "Altceva" })).status, 403);
  assert.equal((await restaurant("PATCH", `/comenzi/${c.id}`, { livrata: true })).status, 403, "bifa e a clientului");
  assert.equal((await restaurant("DELETE", `/comenzi/${c.id}`)).status, 403);
  assert.equal((await livrator("PATCH", `/comenzi/${c.id}`, { stare: "acceptata", timpPreparare: 20 })).status, 403);

  r = await restaurant("PATCH", `/comenzi/${c.id}`, { stare: "acceptata", timpPreparare: 20 });
  assert.equal(r.status, 200);
  assert.equal((await cerere("PATCH", `/comenzi/${c.id}`, { stare: "in_preparare" })).status, 403);
  assert.equal((await cerere("PATCH", `/comenzi/${c.id}`, { livrareStare: "asignata", livratorId: 1 })).status, 403, "pașii livrării nu sunt ai clientului");
  assert.equal((await restaurant("PATCH", `/comenzi/${c.id}`, { livrareStare: "asignata", livratorId: 1 })).status, 403);
  assert.equal((await restaurant("PATCH", `/comenzi/${c.id}`, { stare: "in_preparare" })).status, 200);
  assert.equal((await restaurant("PATCH", `/comenzi/${c.id}`, { stare: "in_livrare" })).status, 409, "imposibil pentru oricine: 409, nu 403");
});

test("livratorul vede cursele lui și pe cele care așteaptă livrator; își ia doar lui o cursă și o duce doar pe a lui", async (t) => {
  const { cerere, ca } = await porneste(t);
  const restaurant = ca("restaurant");
  const livrator = ca("livrator");
  const admin = ca("admin");
  assert.deepEqual(ids((await livrator("GET", "/comenzi")).body), [1, 5], "comenzile plasate cu livrare, fără livrator");
  assert.equal((await livrator("GET", "/comenzi/3")).status, 404, "ridicarea nu are livrator");
  assert.equal((await livrator("GET", "/comenzi/2")).status, 404, "livrată de altcineva");

  for (const id of [1, 5]) assert.equal((await restaurant("PATCH", `/comenzi/${id}`, { stare: "acceptata", timpPreparare: 20 })).status, 200);
  assert.equal((await livrator("PATCH", "/comenzi/1", { livrareStare: "asignata", livratorId: 2 })).status, 403);
  assert.equal((await livrator("PATCH", "/comenzi/1", { livrareStare: "asignata", livratorId: 1 })).status, 200);
  assert.equal((await admin("PATCH", "/comenzi/5", { livrareStare: "asignata", livratorId: 2 })).status, 200);
  assert.deepEqual(ids((await livrator("GET", "/comenzi")).body), [1], "cursa Ioanei nu mai e a lui");
  assert.equal((await livrator("PATCH", "/comenzi/5", { livrareStare: "spre_restaurant" })).status, 404);

  assert.equal((await livrator("PATCH", "/comenzi/1", { livrareStare: "spre_restaurant" })).status, 200);
  assert.equal((await livrator("PATCH", "/comenzi/1", { stare: "in_preparare" })).status, 403);
  assert.equal((await livrator("PATCH", "/comenzi/1", { livrata: true })).status, 403);
  assert.equal((await livrator("DELETE", "/comenzi/1")).status, 403);
  assert.equal((await cerere("GET", "/comenzi/1")).body.livrareStare, "spre_restaurant");
});

test("dispatch doar pentru admin; DELETE: adminul poate șterge orice comandă", async (t) => {
  const { ca } = await porneste(t);
  for (const rol of ["ana", "restaurant", "livrator"]) assert.equal((await ca(rol)("POST", "/comenzi/1/dispatch")).status, 403, rol);
  assert.equal((await ca("admin")("DELETE", "/comenzi/4")).status, 204);
  assert.equal((await ca("bogdan")("GET", "/comenzi/4")).status, 404);
});

// --- celelalte resurse: citire publică, modificări după rol și proprietate ---

test("meniu: adminul orice; restaurantul doar propriul meniu; clientul și vizitatorul nu", async (t) => {
  const { cerere, ca } = await porneste(t);
  const restaurant = ca("restaurant");
  const nou = { preparat: "Pizza Bianca", restaurant: "Pizzeria Napoli", categorie: "Pizza", pret: 40 };
  assert.equal((await cerere("POST", "/meniu", nou, { ca: null })).status, 401);
  assert.equal((await cerere("POST", "/meniu", nou)).status, 403);
  assert.equal((await restaurant("POST", "/meniu", nou)).status, 201);
  assert.equal((await restaurant("POST", "/meniu", { ...nou, preparat: "Burger X", restaurant: "Burger Van", categorie: "Burgers" })).status, 403);
  assert.equal((await restaurant("PATCH", "/meniu/p1", { pret: 43 })).status, 200);
  assert.equal((await restaurant("PATCH", "/meniu/p1", { restaurant: "Burger Van" })).status, 403);
  assert.equal((await restaurant("PATCH", "/meniu/p4", { disponibil: false })).status, 403);
  assert.equal((await restaurant("DELETE", "/meniu/p4")).status, 403);
  assert.equal((await ca("admin")("PATCH", "/meniu/p4", { disponibil: false })).status, 200);
});

test("restaurante: profilul îl scrie adminul sau restaurantul lui", async (t) => {
  const { cerere, ca } = await porneste(t);
  const profil = (id) => ({ id, descriere: "", telefon: "", pauzat: false, program: { luni: null, marti: null, miercuri: null, joi: null, vineri: null, sambata: null, duminica: null } });
  assert.equal((await cerere("POST", "/restaurante", profil("pizzeria-napoli"))).status, 403);
  assert.equal((await ca("restaurant")("POST", "/restaurante", profil("burger-van"))).status, 403);
  assert.equal((await ca("restaurant")("POST", "/restaurante", profil("pizzeria-napoli"))).status, 201);
  assert.equal((await ca("restaurant")("PATCH", "/restaurante/pizzeria-napoli", { pauzat: true })).status, 200);
  assert.equal((await ca("admin")("POST", "/restaurante", profil("burger-van"))).status, 201);
  assert.equal((await ca("restaurant")("DELETE", "/restaurante/burger-van")).status, 403);
});

test("livratori: adminul îi administrează; un livrator își schimbă doar propriul online", async (t) => {
  const { cerere, ca } = await porneste(t);
  const livrator = ca("livrator");
  assert.equal((await cerere("PATCH", "/livratori/1", { online: true })).status, 403);
  assert.equal((await livrator("PATCH", "/livratori/1", { online: true })).body.online, true);
  assert.equal((await livrator("PATCH", "/livratori/2", { online: true })).status, 403);
  assert.equal((await livrator("PATCH", "/livratori/1", { nume: "Altul" })).status, 403);
  assert.equal((await livrator("PATCH", "/livratori/1", { activ: true })).status, 403);
  assert.equal((await livrator("POST", "/livratori", { nume: "Nou" })).status, 403);
  assert.equal((await ca("restaurant")("DELETE", "/livratori/3")).status, 403);
  assert.equal((await ca("admin")("PATCH", "/livratori/1", { activ: false, online: false })).status, 200);
  assert.equal((await livrator("PATCH", "/livratori/1", { online: true })).status, 409, "dezactivat de admin");
});

test("recenzii: clientul comenzii livrate o lasă; autorul sau adminul o schimbă; autorul nu apare în răspuns", async (t) => {
  const { cerere, ca } = await porneste(t);
  const creata = await cerere("POST", "/recenzii", { comandaId: 2, nota: 5 });
  assert.equal(creata.status, 201);
  assert.deepEqual(Object.keys(creata.body).sort(), ["comandaId", "creata", "id", "nota", "restaurant", "text"]);
  assert.equal((await ca("restaurant")("POST", "/recenzii", { comandaId: 2, nota: 1 })).status, 403);
  assert.equal((await ca("bogdan")("PATCH", `/recenzii/${creata.body.id}`, { nota: 1 })).status, 403);
  assert.equal((await ca("bogdan")("DELETE", `/recenzii/${creata.body.id}`)).status, 403);
  assert.equal((await cerere("PATCH", `/recenzii/${creata.body.id}`, { nota: 4 })).body.nota, 4);
  assert.equal((await cerere("GET", "/recenzii", undefined, { ca: null })).body.length, 1);
  assert.equal((await ca("admin")("DELETE", `/recenzii/${creata.body.id}`)).status, 204);
});
