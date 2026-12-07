// The in-memory store (Stage 9), kept for the tests: every app created by the tests starts from a copy of seed.json
// and needs no database. Since Stage 10 it has the same async interface as the MariaDB store (mariadb/store.js),
// so the routes work with either one: server.js uses MariaDB, createApp() without arguments uses this one.
// Stage 11: users (the demo accounts from conturiDemo.js + the registered ones), the owner of every order and of every
// review, and the same visibility rule as MariaDB (reguli/acces.js).
import { readFileSync } from "node:fs";
import { CATEGORII, RESTAURANTE } from "../constants.js";
import { creeazaColectie, idCuPrefix, idNumeric } from "./colectie.js";
import { CONTURI_DEMO, HASH_PAROLA_DEMO, PROPRIETARI_SEED } from "./conturiDemo.js";
import { creeazaRegistruIdempotenta } from "../idempotenta.js";
import { comandaInScop } from "../reguli/acces.js";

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

// Orders: `proprietari` (id -> userId) plays the role of the user_id column; `cont` decides what an account sees.
// Like the database, every answer also has categorie_id next to the category name.
function repoComenzi(colectie, proprietari, registru) {
  const public_ = (c) => (c ? { ...c, categorie_id: idCategorie(c.categorie) } : null);
  const vizibila = (c, cont) => comandaInScop(c, cont, proprietari.get(c?.id));
  async function gaseste(id, cont) {
    const comanda = colectie.gaseste(id);
    return vizibila(comanda, cont) ? public_(comanda) : null;
  }
  return {
    toate: async (cont) => colectie.toate().filter((c) => vizibila(c, cont)).map(public_),
    toateDinSistem: async () => colectie.toate().map(public_),
    gaseste,
    async adauga(date, cont, idempotenta) {
      const comanda = colectie.adauga(date);
      proprietari.set(comanda.id, cont.id);
      const raspuns = public_(comanda);
      if (idempotenta) registru.salveaza(cont.id, idempotenta.cheie, idempotenta.corp, raspuns);
      return raspuns;
    },
    async modifica(id, schimbari, cont) {
      if (!(await gaseste(id, cont))) return null;
      return public_(colectie.modifica(id, schimbari));
    },
    async sterge(id, cont) {
      if (!(await gaseste(id, cont))) return false;
      proprietari.delete(id);
      return colectie.sterge(id);
    },
  };
}

// Reviews: the author (user_id) stays inside the store; the API never shows it
function repoRecenzii(colectie) {
  const autori = new Map();
  const public_ = (r) => (r ? { id: r.id, comandaId: r.comandaId, restaurant: r.restaurant, nota: r.nota, text: r.text, creata: r.creata } : null);
  return {
    toate: async () => colectie.toate().map(public_),
    gaseste: async (id) => public_(colectie.gaseste(id)),
    exista: async (id) => colectie.exista(id),
    autor: async (id) => autori.get(id) ?? null,
    async adauga({ userId, ...date }) {
      const recenzie = colectie.adauga(date);
      autori.set(recenzie.id, userId);
      return public_(recenzie);
    },
    modifica: async (id, schimbari) => public_(colectie.modifica(id, schimbari)),
    async sterge(id) {
      autori.delete(id);
      return colectie.sterge(id);
    },
  };
}

function cuLegaturi(user) {
  const restaurant = RESTAURANTE.find((r) => r.slug === user.restaurantSlug);
  return {
    id: user.id,
    nume: user.nume,
    email: user.email,
    rol: user.rol,
    restaurant: restaurant ? { slug: restaurant.slug, nume: restaurant.nume } : null,
    livratorId: user.livratorId ?? null,
  };
}

// Accounts: the email is unique (stored lowercase); a duplicate fails like MariaDB (ER_DUP_ENTRY)
function repoUsers() {
  const lista = CONTURI_DEMO.map((u) => ({ ...u, parolaHash: HASH_PAROLA_DEMO }));
  const urmatorId = idNumeric(lista);
  return {
    async gasesteDupaEmail(email) {
      const user = lista.find((u) => u.email === email);
      return user ? { ...cuLegaturi(user), parolaHash: user.parolaHash } : null;
    },
    async gaseste(id) {
      const user = lista.find((u) => u.id === id);
      return user ? cuLegaturi(user) : null;
    },
    async adauga({ nume, email, parolaHash }) {
      if (lista.some((u) => u.email === email)) throw Object.assign(new Error(`Duplicate entry '${email}' for key 'email'`), { code: "ER_DUP_ENTRY" });
      const user = { id: urmatorId(), nume, email, rol: "client", restaurantSlug: null, livratorId: null, parolaHash };
      lista.push(user);
      return cuLegaturi(user);
    },
  };
}

export function creeazaStore(seed = SEED) {
  const date = structuredClone(seed);
  const registru = creeazaRegistruIdempotenta();
  const proprietari = new Map(Object.entries(PROPRIETARI_SEED).map(([id, userId]) => [Number(id), userId]));
  return {
    users: repoUsers(),
    comenzi: repoComenzi(creeazaColectie(date.comenzi, idNumeric(date.comenzi)), proprietari, registru),
    // the Idempotency-Key of the orders already created, per user (see idempotenta.js)
    cheiComenzi: { cauta: async (cheie, corp, cont) => registru.cauta(cont.id, cheie, corp) },
    meniu: asincron(creeazaColectie(date.meniu, idCuPrefix("p", date.meniu))),
    livratori: asincron(creeazaColectie(date.livratori, idNumeric(date.livratori))),
    recenzii: repoRecenzii(creeazaColectie(date.recenzii, idNumeric(date.recenzii))),
    restaurante: asincron(creeazaColectie(date.restaurante, () => {
      throw new Error("Restaurantele primesc id-ul (slug-ul) de la client");
    })),
    categorii: { toate: async () => [...LISTA_CATEGORII].sort((a, b) => a.nume.localeCompare(b.nume)) },
  };
}
