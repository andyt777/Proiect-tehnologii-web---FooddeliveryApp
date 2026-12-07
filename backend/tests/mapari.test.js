// Etapa 10: transformarea rândurilor MariaDB în obiectele API-ului (funcții pure, fără bază de date)
// și tratarea erorilor bazei de date în app.js (cu un depozit fals care aruncă erorile mysql2).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createApp, mesajCheieStraina } from "../src/app.js";
import { creeazaStore } from "../src/data/store.js";
import { laIso, mapComanda, mapPreparat, mapProfil, mapUser, randComanda, randuriProgram } from "../src/data/mariadb/mapari.js";
import { tokenDemo } from "./helpers.js";

const RAND = {
  id: 7, preparat: "Pizza Diavola × 2", livrata: 1, livrare: "express", categorie_id: 1, categorie_nume: "Pizza",
  restaurant_nume: "Pizzeria Napoli", pret: 96, speciala: 0, created_at: new Date("2026-12-01T10:00:00.123Z"),
  stare: "livrata", plata_metoda: "card_simulat", plata_stare: "platita", livrare_stare: "livrata", livrator_id: 2,
  timp_preparare: 20, motiv: null, adresa: "Str. Lungă 1", contact_nume: "Ana", contact_telefon: "0722123456",
  programata_la: null, cupon: "SAVORO10", reducere: 9,
};

test("mapComanda: BOOLEAN 0/1 -> false/true, DATETIME -> ISO, plata și contact ca obiecte, numele din JOIN", () => {
  const istoric = [{ comanda_id: 7, stare: "plasata", la: new Date("2026-12-01T10:00:00.123Z") }, { comanda_id: 7, stare: "livrata", la: new Date("2026-12-01T10:40:00Z") }];
  assert.deepEqual(mapComanda(RAND, istoric), {
    id: 7, preparat: "Pizza Diavola × 2", livrata: true, livrare: "express", categorie: "Pizza", categorie_id: 1,
    restaurant: "Pizzeria Napoli", pret: 96, speciala: false, creata: "2026-12-01T10:00:00.123Z", stare: "livrata",
    plata: { metoda: "card_simulat", stare: "platita" }, livrareStare: "livrata", livratorId: 2, timpPreparare: 20, motiv: null,
    istoric: [{ stare: "plasata", la: "2026-12-01T10:00:00.123Z" }, { stare: "livrata", la: "2026-12-01T10:40:00.000Z" }],
    adresa: "Str. Lungă 1", contact: { nume: "Ana", telefon: "0722123456" }, programataLa: null, cupon: "SAVORO10", reducere: 9,
  });
});

test("mapComanda: fără categorie (LEFT JOIN cu NULL) și fără contact", () => {
  const c = mapComanda({ ...RAND, categorie_id: null, categorie_nume: null, contact_nume: null, contact_telefon: null, livrata: 0 });
  assert.equal(c.categorie, null);
  assert.equal(c.categorie_id, null);
  assert.equal(c.contact, null);
  assert.equal(c.livrata, false);
  assert.deepEqual(c.istoric, []);
});

test("randComanda: doar coloanele din lista albă; plata, contactul și datele se desfac pe coloane", () => {
  const rand = randComanda(
    { preparat: "X", restaurant: "Burger Van", categorie: "Burgers", plata: { metoda: "numerar", stare: "neplatita" }, contact: null, creata: "2026-12-01T10:00:00.000Z", livrareStare: "neasignata", istoric: [], "x; DROP TABLE comenzi": 1 },
    { restaurantId: 2, categorieId: 2 },
  );
  assert.deepEqual(Object.keys(rand).sort(), ["categorie_id", "contact_nume", "contact_telefon", "created_at", "livrare_stare", "plata_metoda", "plata_stare", "preparat", "restaurant_id"]);
  assert.equal(rand.restaurant_id, 2);
  assert.equal(rand.created_at.toISOString(), "2026-12-01T10:00:00.000Z");
  assert.equal(rand.contact_nume, null);
});

test("laIso, mapPreparat, mapProfil și randuriProgram", () => {
  assert.equal(laIso(null), null);
  assert.equal(laIso("2026-12-01 10:00:00.500"), "2026-12-01T10:00:00.500Z");
  assert.deepEqual(mapPreparat({ id: "p1", preparat: "Pizza Margherita", restaurant_nume: "Pizzeria Napoli", categorie_nume: "Pizza", pret: 42, imagine: null, disponibil: 1 }), {
    id: "p1", preparat: "Pizza Margherita", restaurant: "Pizzeria Napoli", categorie: "Pizza", pret: 42, imagine: null, disponibil: true,
  });
  const profil = mapProfil({ slug: "sushi-kyo", descriere: "", telefon: "", pauzat: 0 }, [{ zi: "luni", deschide: "09:00:00", inchide: "22:30:00" }]);
  assert.deepEqual(profil.program.luni, { deschide: "09:00", inchide: "22:30" });
  assert.equal(profil.program.duminica, null);
  assert.equal(profil.pauzat, false);
  assert.deepEqual(randuriProgram(profil.program), [["luni", "09:00", "22:30"]]);
});

test("Etapa 11: mapUser întoarce contul cu legăturile lui și fără hash-ul parolei", () => {
  const rand = { id: 3, nume: "Pizzeria Napoli", email: "restaurant@savoro.local", parola_hash: "$2b$10$x", rol: "restaurant", restaurant_slug: "pizzeria-napoli", restaurant_nume: "Pizzeria Napoli", livrator_id: null };
  assert.deepEqual(mapUser(rand), { id: 3, nume: "Pizzeria Napoli", email: "restaurant@savoro.local", rol: "restaurant", restaurant: { slug: "pizzeria-napoli", nume: "Pizzeria Napoli" }, livratorId: null });
  const livrator = mapUser({ ...rand, rol: "livrator", restaurant_slug: null, restaurant_nume: null, livrator_id: 1 });
  assert.deepEqual([livrator.restaurant, livrator.livratorId], [null, 1]);
  assert.equal("parola_hash" in mapUser(rand) || "parolaHash" in mapUser(rand), false);
});

// Un depozit în memorie în care o metodă aruncă eroarea dată (cum ar face mysql2)
async function aplicatieCuEroare(t, eroare) {
  const store = creeazaStore();
  store.comenzi.adauga = async () => {
    throw eroare;
  };
  const server = createApp({ store }).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const res = await fetch(`http://localhost:${server.address().port}/comenzi`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenDemo("ana")}` },
    body: JSON.stringify({ preparat: "Lab", restaurant: "Pizzeria Napoli", livrare: "standard" }),
  });
  return { status: res.status, body: await res.json() };
}

test("ER_NO_REFERENCED_ROW_2 (cheie străină inexistentă) -> 400 cu mesaj clar, nu 500", async (t) => {
  const err = Object.assign(new Error("Cannot add or update a child row: a foreign key constraint fails (`savoro`.`comenzi`, CONSTRAINT `fk_comenzi_categorie` FOREIGN KEY (`categorie_id`) REFERENCES `categorii` (`id`) ON DELETE SET NULL)"), { code: "ER_NO_REFERENCED_ROW_2" });
  assert.deepEqual(await aplicatieCuEroare(t, err), { status: 400, body: { error: "Categoria nu există" } });
  assert.equal(mesajCheieStraina("... CONSTRAINT `fk_comenzi_livrator` FOREIGN KEY ..."), "Livratorul nu există");
  assert.equal(mesajCheieStraina("altceva"), "Datele trimise se referă la o înregistrare care nu există");
});

test("ER_DUP_ENTRY -> 409; baza de date oprită (ECONNREFUSED) -> 503", async (t) => {
  assert.equal((await aplicatieCuEroare(t, Object.assign(new Error("Duplicate entry"), { code: "ER_DUP_ENTRY" }))).status, 409);
  const origConsole = console.error;
  console.error = () => {};
  t.after(() => {
    console.error = origConsole;
  });
  assert.equal((await aplicatieCuEroare(t, Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" }))).status, 503);
});
