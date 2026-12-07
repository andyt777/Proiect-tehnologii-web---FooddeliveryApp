// Etapa 10: GET /categorii (tw.json "categories") și categoria din fiecare comandă.
import { test } from "node:test";
import assert from "node:assert/strict";
import { porneste } from "./helpers.js";

test("GET /categorii -> [{ id, nume }] ordonate după nume", async (t) => {
  const { cerere } = await porneste(t);
  const r = await cerere("GET", "/categorii");
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, [{ id: 3, nume: "Asian" }, { id: 2, nume: "Burgers" }, { id: 1, nume: "Pizza" }]);
});

test("fiecare comandă din listă are numele unei categorii din /categorii și categorie_id-ul ei", async (t) => {
  const { cerere } = await porneste(t);
  const categorii = (await cerere("GET", "/categorii")).body;
  const comenzi = (await cerere("GET", "/comenzi")).body;
  for (const c of comenzi) {
    const categorie = categorii.find((x) => x.nume === c.categorie);
    assert.ok(categorie, `comanda ${c.id}: ${c.categorie}`);
    assert.equal(c.categorie_id, categorie.id);
  }
  const noua = await cerere("POST", "/comenzi", { preparat: "Ramen cu porc", restaurant: "Sushi Kyo", livrare: "standard", categorie_id: 99 });
  assert.equal(noua.status, 201);
  assert.equal(noua.body.categorie, "Asian");
  assert.equal(noua.body.categorie_id, 3, "categoria o calculează serverul; categorie_id trimis de client e ignorat");
});

test("POST /categorii nu există (lista e doar de citit) -> 404", async (t) => {
  const { cerere } = await porneste(t);
  assert.equal((await cerere("POST", "/categorii", { nume: "Desert" })).status, 404);
});
