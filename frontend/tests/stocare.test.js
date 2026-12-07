// Etapa 11: cheile localStorage ale fiecărui cont (src/stocare.js), rulate cu `node --test`
import { test } from "node:test";
import assert from "node:assert/strict";
import { cheieUtilizator } from "../src/stocare.js";

test("cheieUtilizator: fiecare cont are cheia lui, deci doi utilizatori din același browser nu-și văd profilul", () => {
  assert.equal(cheieUtilizator("profil", 1), "profil:1");
  assert.equal(cheieUtilizator("profil", 2), "profil:2");
  assert.notEqual(cheieUtilizator("favorite", 1), cheieUtilizator("favorite", 2));
  assert.equal(cheieUtilizator("favorite", "7"), "favorite:7");
});

test("cheieUtilizator: vizitatorul (fără id) folosește cheia simplă", () => {
  assert.equal(cheieUtilizator("profil", null), "profil");
  assert.equal(cheieUtilizator("profil", undefined), "profil");
});

test("cheieUtilizator: un id ciudat nu produce chei noi (cade pe cheia simplă)", () => {
  for (const id of [0, -1, 1.5, NaN, "", "abc", "1:2", "../x", "007", {}, [], true, Number.MAX_VALUE]) {
    assert.equal(cheieUtilizator("profil", id), "profil", String(id));
  }
});
