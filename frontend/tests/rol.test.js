// Teste pentru rolurile conturilor (src/rol.js), rulate cu `node --test`
import { test } from "node:test";
import assert from "node:assert/strict";
import { ETICHETE_ROL, RUTE_ROL, esteRol, rutaPanou } from "../src/rol.js";
import { ROLURI } from "../src/stari.js";

// --- constante ---

test("fiecare rol cunoscut are etichetă și rută, fără chei în plus", () => {
  assert.deepEqual(Object.keys(ETICHETE_ROL).sort(), [...ROLURI].sort());
  assert.deepEqual(Object.keys(RUTE_ROL).sort(), [...ROLURI].sort());
  assert.equal(RUTE_ROL.client, "/");
  assert.equal(RUTE_ROL.admin, "/admin");
});

test("ETICHETE_ROL și RUTE_ROL sunt înghețate", () => {
  assert.ok(Object.isFrozen(ETICHETE_ROL));
  assert.ok(Object.isFrozen(RUTE_ROL));
});

// --- esteRol ---

test("esteRol acceptă doar cele patru roluri, scrise exact", () => {
  for (const rol of ["client", "restaurant", "livrator", "admin"]) assert.equal(esteRol(rol), true, rol);
  for (const v of ["Admin", " admin", "", null, undefined, 1, {}, ["admin"], "constructor", "toString"]) assert.equal(esteRol(v), false, String(v));
});

// --- rutaPanou (Etapa 11: linkul din navigație, după rolul contului) ---

test("rutaPanou: restaurantul, livratorul și adminul au panoul lor; clientul nu are link în plus", () => {
  assert.equal(rutaPanou("restaurant"), "/restaurant");
  assert.equal(rutaPanou("livrator"), "/livrator");
  assert.equal(rutaPanou("admin"), "/admin");
  assert.equal(rutaPanou("client"), null);
});

test("rutaPanou: un rol necunoscut sau lipsă nu deschide niciun panou", () => {
  for (const v of [undefined, null, "", "superadmin", "ADMIN", "__proto__", "constructor", 1, {}]) assert.equal(rutaPanou(v), null, String(v));
});
