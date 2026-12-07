// The in-memory store (Stage 9), kept for the tests: every app created by the tests starts from a copy of seed.json
// and needs no database. Since Stage 10 it has the same async interface as the MariaDB store (mariadb/store.js),
// so the routes work with either one: server.js uses MariaDB, createApp() without arguments uses this one.
import { readFileSync } from "node:fs";
import { CATEGORII } from "../constants.js";
import { creeazaColectie, idCuPrefix, idNumeric } from "./colectie.js";
import { creeazaRegistruIdempotenta } from "../idempotenta.js";

const SEED = JSON.parse(readFileSync(new URL("./seed.json", import.meta.url), "utf8"));

// The same ids as in database/schema.sql (Pizza 1, Burgers 2, Asian 3)
const LISTA_CATEGORII = Object.freeze(CATEGORII.map((nume, index) => Object.freeze({ id: index + 1, nume })));

function idCategorie(nume) {
  return LISTA_CATEGORII.find((c) => c.nume === nume)?.id ?? null;
}

// The synchronous collection behind an async interface (the same method names as before)
function asincron(colectie) {
  return {
    toate: async () => colectie.toate(),
    gaseste: async (id) => colectie.gaseste(id),
    exista: async (id) => colectie.exista(id),
    adauga: async (date, id) => colectie.adauga(date, id),
    modifica: async (id, schimbari) => colectie.modifica(id, schimbari),
    inlocuieste: async (id, date) => colectie.inlocuieste(id, date),
    sterge: async (id) => colectie.sterge(id),
  };
}

// Orders: the memory store has a single (demo) user, so `userId` is accepted and ignored here.
// Like the database, every answer also has categorie_id next to the category name.
function repoComenzi(colectie, registru) {
  const cuCategorieId = (c) => (c ? { ...c, categorie_id: idCategorie(c.categorie) } : null);
  return {
    toate: async () => colectie.toate().map(cuCategorieId),
    toateDinSistem: async () => colectie.toate().map(cuCategorieId),
    gaseste: async (id) => cuCategorieId(colectie.gaseste(id)),
    async adauga(date, userId, idempotenta) {
      const comanda = cuCategorieId(colectie.adauga(date));
      if (idempotenta) registru.salveaza(idempotenta.cheie, idempotenta.corp, comanda);
      return comanda;
    },
    modifica: async (id, schimbari) => cuCategorieId(colectie.modifica(id, schimbari)),
    sterge: async (id) => colectie.sterge(id),
  };
}

export function creeazaStore(seed = SEED) {
  const date = structuredClone(seed);
  const registru = creeazaRegistruIdempotenta();
  return {
    comenzi: repoComenzi(creeazaColectie(date.comenzi, idNumeric(date.comenzi)), registru),
    // the Idempotency-Key of the orders already created (see idempotenta.js)
    cheiComenzi: { cauta: async (cheie, corp) => registru.cauta(cheie, corp) },
    meniu: asincron(creeazaColectie(date.meniu, idCuPrefix("p", date.meniu))),
    livratori: asincron(creeazaColectie(date.livratori, idNumeric(date.livratori))),
    recenzii: asincron(creeazaColectie(date.recenzii, idNumeric(date.recenzii))),
    restaurante: asincron(creeazaColectie(date.restaurante, () => {
      throw new Error("Restaurantele primesc id-ul (slug-ul) de la client");
    })),
    categorii: { toate: async () => [...LISTA_CATEGORII].sort((a, b) => a.nume.localeCompare(b.nume)) },
  };
}
