// Stage 10: the repositories on MariaDB. Same interface as the in-memory store (../store.js), all async,
// so the routes and the rules in src/reguli/ do not know where the data lives.
// Every value from the client travels as a `?` parameter; the only SQL text built in code is
// `SET ?` / `IN (?)` (escaped by mysql2) and column names from the whitelist in mapari.js.
import { createHash } from "node:crypto";
import { ANTET_CHEIE } from "../../idempotenta.js";
import { cerereGresita, conflict } from "../../erori.js";
import { filtruComenzi } from "../../reguli/acces.js";
import { mapComanda, mapLivrator, mapPreparat, mapProfil, mapRecenzie, mapUser, randComanda, randuriProgram } from "./mapari.js";

// JOIN with restaurante and LEFT JOIN with categorii: the answer always has the names, also for orders without a category.
// Reused for the list, the detail and after every INSERT / UPDATE.
export const SELECT_COMANDA = `
  SELECT c.id, c.preparat, c.livrata, c.livrare, c.categorie_id, cat.nume AS categorie_nume, r.nume AS restaurant_nume,
         c.pret, c.speciala, c.created_at, c.stare, c.plata_metoda, c.plata_stare, c.livrare_stare, c.livrator_id,
         c.timp_preparare, c.motiv, c.adresa, c.contact_nume, c.contact_telefon, c.programata_la, c.cupon, c.reducere
  FROM comenzi c
  JOIN restaurante r ON r.id = c.restaurant_id
  LEFT JOIN categorii cat ON cat.id = c.categorie_id
`;

const SELECT_PREPARAT = `
  SELECT m.id, m.preparat, r.nume AS restaurant_nume, cat.nume AS categorie_nume, m.pret, m.imagine, m.disponibil
  FROM meniu m
  JOIN restaurante r ON r.id = m.restaurant_id
  LEFT JOIN categorii cat ON cat.id = m.categorie_id
`;

const SELECT_RECENZIE = `
  SELECT rv.id, rv.comanda_id, r.nume AS restaurant_nume, rv.nota, rv.text, rv.created_at
  FROM recenzii rv
  JOIN restaurante r ON r.id = rv.restaurant_id
`;

// Stage 11: the account with its links (restaurant for role restaurant, courier for role livrator)
const SELECT_USER = `
  SELECT u.id, u.nume, u.email, u.parola_hash, u.rol, r.slug AS restaurant_slug, r.nume AS restaurant_nume, l.id AS livrator_id
  FROM users u
  LEFT JOIN restaurante r ON r.id = u.restaurant_id
  LEFT JOIN livratori l ON l.user_id = u.id
`;

const SELECT_PROFIL = `
  SELECT r.id AS restaurant_id, r.slug, p.descriere, p.telefon, p.pauzat
  FROM profiluri_restaurante p
  JOIN restaurante r ON r.id = p.restaurant_id
`;

// Runs `lucru(conn)` in a transaction: everything is saved, or nothing (rollback on any error)
async function inTranzactie(pool, lucru) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const rezultat = await lucru(conn);
    await conn.commit();
    return rezultat;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function idRestaurant(db, nume) {
  const [rows] = await db.query("SELECT id FROM restaurante WHERE nume = ?", [nume]);
  if (rows.length === 0) throw cerereGresita("Restaurantul nu există");
  return rows[0].id;
}

async function idCategorie(db, nume) {
  if (nume === null || nume === undefined) return null;
  const [rows] = await db.query("SELECT id FROM categorii WHERE nume = ?", [nume]);
  if (rows.length === 0) throw cerereGresita("Categoria nu există");
  return rows[0].id;
}

// The ids behind the names sent by the API (restaurant, categorie), only for the fields present
async function idsDupaNume(db, campuri) {
  const ids = {};
  if (Object.hasOwn(campuri, "restaurant")) ids.restaurantId = await idRestaurant(db, campuri.restaurant);
  if (Object.hasOwn(campuri, "categorie")) ids.categorieId = await idCategorie(db, campuri.categorie);
  return ids;
}

export function amprentaCorp(corp) {
  return createHash("sha256").update(JSON.stringify(corp) ?? "").digest("hex");
}

// Stage 11: every query of an account goes through filtruComenzi(cont) (reguli/acces.js): an order outside the scope
// is not found, so the route answers 404. The scope values are `?` parameters; the SQL text comes only from acces.js.
function repoComenzi(pool) {
  async function cuIstoric(rows) {
    if (rows.length === 0) return [];
    const [istoric] = await pool.query("SELECT comanda_id, stare, la FROM istoric_comenzi WHERE comanda_id IN (?) ORDER BY id", [rows.map((r) => r.id)]);
    return rows.map((row) => mapComanda(row, istoric.filter((e) => e.comanda_id === row.id)));
  }

  async function scrieIstoric(conn, comandaId, istoric) {
    await conn.query("DELETE FROM istoric_comenzi WHERE comanda_id = ?", [comandaId]);
    if (istoric.length === 0) return;
    await conn.query("INSERT INTO istoric_comenzi (comanda_id, stare, la) VALUES ?", [istoric.map((e) => [comandaId, e.stare, new Date(e.la)])]);
  }

  async function gaseste(id, cont) {
    const { where, params } = filtruComenzi(cont);
    const [rows] = await pool.query(`${SELECT_COMANDA} WHERE c.id = ? AND ${where}`, [id, ...params]);
    return (await cuIstoric(rows))[0] ?? null;
  }

  // After a change made by an account that was allowed to make it, the answer is the saved order
  async function gasesteDupaModificare(id) {
    const [rows] = await pool.query(`${SELECT_COMANDA} WHERE c.id = ?`, [id]);
    return (await cuIstoric(rows))[0] ?? null;
  }

  return {
    async toate(cont) {
      const { where, params } = filtruComenzi(cont);
      const [rows] = await pool.query(`${SELECT_COMANDA} WHERE ${where} ORDER BY c.id`, params);
      return cuIstoric(rows);
    },
    // All orders of all users, only for the courier rules (who is busy, who delivered less); never sent to a client
    async toateDinSistem() {
      const [rows] = await pool.query(`${SELECT_COMANDA} WHERE c.livrator_id IS NOT NULL ORDER BY c.id`);
      return cuIstoric(rows);
    },
    gaseste,
    // `cont` = the client placing the order (user_id comes only from the token); `idempotenta` = { cheie, corp }:
    // the key is saved for this user in the same transaction as the order
    async adauga(date, cont, idempotenta) {
      const id = await inTranzactie(pool, async (conn) => {
        const rand = randComanda(date, await idsDupaNume(conn, date));
        const [rezultat] = await conn.query("INSERT INTO comenzi SET ?", [{ ...rand, user_id: cont.id }]);
        await scrieIstoric(conn, rezultat.insertId, date.istoric ?? []);
        if (idempotenta) {
          await conn.query(
            "INSERT INTO chei_idempotenta (user_id, cheie, amprenta, comanda_id) VALUES (?, ?, ?, ?)",
            [cont.id, idempotenta.cheie, amprentaCorp(idempotenta.corp), rezultat.insertId],
          );
        }
        return rezultat.insertId;
      });
      return gaseste(id, cont);
    },
    // comenzi + istoric_comenzi change together, in one transaction (the row is locked until commit)
    async modifica(id, schimbari, cont) {
      const { where, params } = filtruComenzi(cont);
      const gasita = await inTranzactie(pool, async (conn) => {
        const [rows] = await conn.query(`SELECT c.id FROM comenzi c WHERE c.id = ? AND ${where} FOR UPDATE`, [id, ...params]);
        if (rows.length === 0) return false;
        const rand = randComanda(schimbari, await idsDupaNume(conn, schimbari));
        if (Object.keys(rand).length > 0) await conn.query("UPDATE comenzi SET ? WHERE id = ?", [rand, id]);
        if (Array.isArray(schimbari.istoric)) await scrieIstoric(conn, id, schimbari.istoric);
        return true;
      });
      return gasita ? gasesteDupaModificare(id) : null;
    },
    async sterge(id, cont) {
      const { where, params } = filtruComenzi(cont);
      const [rezultat] = await pool.query(`DELETE c FROM comenzi c WHERE c.id = ? AND ${where}`, [id, ...params]);
      return rezultat.affectedRows > 0;
    },
  };
}

// Idempotency-Key of POST /comenzi, kept in chei_idempotenta per user (survives restarts, unlike the in-memory registry)
function repoChei(pool, comenzi) {
  return {
    async cauta(cheie, corp, cont) {
      const [rows] = await pool.query("SELECT amprenta, comanda_id FROM chei_idempotenta WHERE user_id = ? AND cheie = ?", [cont.id, cheie]);
      if (rows.length === 0) return null;
      if (rows[0].amprenta !== amprentaCorp(corp)) {
        throw conflict(`Cheia ${ANTET_CHEIE} a fost deja folosită pentru o altă comandă. Trimite o cheie nouă pentru o comandă nouă.`);
      }
      return comenzi.gaseste(rows[0].comanda_id, cont);
    },
  };
}

// Stage 11: accounts. Register always creates a client (the column default); the hash leaves only through gasesteDupaEmail
function repoUsers(pool) {
  async function gaseste(id) {
    const [rows] = await pool.query(`${SELECT_USER} WHERE u.id = ?`, [id]);
    return rows.length ? mapUser(rows[0]) : null;
  }

  return {
    gaseste,
    async gasesteDupaEmail(email) {
      const [rows] = await pool.query(`${SELECT_USER} WHERE u.email = ?`, [email]);
      return rows.length ? { ...mapUser(rows[0]), parolaHash: rows[0].parola_hash } : null;
    },
    async adauga({ nume, email, parolaHash }) {
      const [rezultat] = await pool.query("INSERT INTO users (nume, email, parola_hash) VALUES (?, ?, ?)", [nume, email, parolaHash]);
      return gaseste(rezultat.insertId);
    },
  };
}

// The next free "p<n>" (the highest number + 1), as idCuPrefix in ../colectie.js
async function urmatorIdPreparat(db) {
  const [rows] = await db.query("SELECT id FROM meniu");
  const numere = rows.map((r) => /^p(\d+)$/.exec(r.id)?.[1]).filter(Boolean).map(Number);
  return `p${Math.max(0, ...numere) + 1}`;
}

function repoMeniu(pool) {
  async function gaseste(id) {
    const [rows] = await pool.query(`${SELECT_PREPARAT} WHERE m.id = ?`, [id]);
    return rows.length ? mapPreparat(rows[0]) : null;
  }

  function randPreparat(date, ids) {
    const rand = {};
    for (const camp of ["preparat", "pret", "imagine", "disponibil"]) {
      if (Object.hasOwn(date, camp)) rand[camp] = date[camp];
    }
    if (Object.hasOwn(date, "restaurant")) rand.restaurant_id = ids.restaurantId;
    if (Object.hasOwn(date, "categorie")) rand.categorie_id = ids.categorieId ?? null;
    return rand;
  }

  return {
    async toate() {
      const [rows] = await pool.query(`${SELECT_PREPARAT} ORDER BY CHAR_LENGTH(m.id), m.id`);
      return rows.map(mapPreparat);
    },
    gaseste,
    async exista(id) {
      return (await gaseste(id)) !== null;
    },
    async adauga(date) {
      const rand = randPreparat(date, await idsDupaNume(pool, date));
      // Two requests at the same time can pick the same id: the second one retries with the next number
      for (let incercare = 0; ; incercare += 1) {
        const id = await urmatorIdPreparat(pool);
        try {
          await pool.query("INSERT INTO meniu SET ?", [{ id, ...rand }]);
          return gaseste(id);
        } catch (err) {
          if (err.code !== "ER_DUP_ENTRY" || !/PRIMARY/.test(err.message) || incercare >= 2) throw err;
        }
      }
    },
    async modifica(id, schimbari) {
      const rand = randPreparat(schimbari, await idsDupaNume(pool, schimbari));
      if (Object.keys(rand).length > 0) await pool.query("UPDATE meniu SET ? WHERE id = ?", [rand, id]);
      return gaseste(id);
    },
    async sterge(id) {
      const [rezultat] = await pool.query("DELETE FROM meniu WHERE id = ?", [id]);
      return rezultat.affectedRows > 0;
    },
  };
}

function repoLivratori(pool) {
  async function gaseste(id) {
    const [rows] = await pool.query("SELECT id, nume, online, activ FROM livratori WHERE id = ?", [id]);
    return rows.length ? mapLivrator(rows[0]) : null;
  }

  function randLivrator(date) {
    return Object.fromEntries(["nume", "online", "activ"].filter((c) => Object.hasOwn(date, c)).map((c) => [c, date[c]]));
  }

  return {
    async toate() {
      const [rows] = await pool.query("SELECT id, nume, online, activ FROM livratori ORDER BY id");
      return rows.map(mapLivrator);
    },
    gaseste,
    async exista(id) {
      return (await gaseste(id)) !== null;
    },
    async adauga(date) {
      const [rezultat] = await pool.query("INSERT INTO livratori SET ?", [randLivrator(date)]);
      return gaseste(rezultat.insertId);
    },
    async modifica(id, schimbari) {
      const rand = randLivrator(schimbari);
      if (Object.keys(rand).length > 0) await pool.query("UPDATE livratori SET ? WHERE id = ?", [rand, id]);
      return gaseste(id);
    },
    async sterge(id) {
      const [rezultat] = await pool.query("DELETE FROM livratori WHERE id = ?", [id]);
      return rezultat.affectedRows > 0;
    },
  };
}

function repoRecenzii(pool) {
  async function gaseste(id) {
    const [rows] = await pool.query(`${SELECT_RECENZIE} WHERE rv.id = ?`, [id]);
    return rows.length ? mapRecenzie(rows[0]) : null;
  }

  return {
    async toate() {
      const [rows] = await pool.query(`${SELECT_RECENZIE} ORDER BY rv.id`);
      return rows.map(mapRecenzie);
    },
    gaseste,
    async exista(id) {
      return (await gaseste(id)) !== null;
    },
    // Stage 11: the author of a review, only for the ownership check (never sent by the API)
    async autor(id) {
      const [rows] = await pool.query("SELECT user_id FROM recenzii WHERE id = ?", [id]);
      return rows.length ? rows[0].user_id : null;
    },
    async adauga({ userId, comandaId, restaurant, nota, text, creata }) {
      const restaurantId = await idRestaurant(pool, restaurant);
      const [rezultat] = await pool.query(
        "INSERT INTO recenzii (user_id, comanda_id, restaurant_id, nota, text, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        [userId, comandaId, restaurantId, nota, text ?? "", new Date(creata ?? Date.now())],
      );
      return gaseste(rezultat.insertId);
    },
    async modifica(id, schimbari) {
      const rand = Object.fromEntries(["nota", "text"].filter((c) => Object.hasOwn(schimbari, c)).map((c) => [c, schimbari[c]]));
      if (Object.keys(rand).length > 0) await pool.query("UPDATE recenzii SET ? WHERE id = ?", [rand, id]);
      return gaseste(id);
    },
    async sterge(id) {
      const [rezultat] = await pool.query("DELETE FROM recenzii WHERE id = ?", [id]);
      return rezultat.affectedRows > 0;
    },
  };
}

// Restaurant profiles: the API id is the slug; a restaurant without a profile row is not listed
function repoRestaurante(pool) {
  async function cuProgram(rows) {
    if (rows.length === 0) return [];
    const [programe] = await pool.query(
      "SELECT restaurant_id, zi, deschide, inchide FROM program_restaurant WHERE restaurant_id IN (?)",
      [rows.map((r) => r.restaurant_id)],
    );
    return rows.map((row) => mapProfil(row, programe.filter((p) => p.restaurant_id === row.restaurant_id)));
  }

  async function gaseste(slug) {
    const [rows] = await pool.query(`${SELECT_PROFIL} WHERE r.slug = ?`, [slug]);
    return (await cuProgram(rows))[0] ?? null;
  }

  async function idDupaSlug(db, slug) {
    const [rows] = await db.query("SELECT id FROM restaurante WHERE slug = ?", [slug]);
    if (rows.length === 0) throw cerereGresita("Restaurantul nu există");
    return rows[0].id;
  }

  // Profile fields + (if sent) the whole schedule, in one transaction
  async function scrieProfil(conn, restaurantId, date) {
    const rand = Object.fromEntries(["descriere", "telefon", "pauzat"].filter((c) => Object.hasOwn(date, c)).map((c) => [c, date[c]]));
    if (Object.keys(rand).length > 0) await conn.query("UPDATE profiluri_restaurante SET ? WHERE restaurant_id = ?", [rand, restaurantId]);
    if (Object.hasOwn(date, "program")) {
      await conn.query("DELETE FROM program_restaurant WHERE restaurant_id = ?", [restaurantId]);
      const randuri = randuriProgram(date.program);
      if (randuri.length > 0) {
        await conn.query("INSERT INTO program_restaurant (restaurant_id, zi, deschide, inchide) VALUES ?", [randuri.map((r) => [restaurantId, ...r])]);
      }
    }
  }

  async function modifica(slug, schimbari) {
    await inTranzactie(pool, async (conn) => {
      const restaurantId = await idDupaSlug(conn, slug);
      await scrieProfil(conn, restaurantId, schimbari);
    });
    return gaseste(slug);
  }

  return {
    async toate() {
      const [rows] = await pool.query(`${SELECT_PROFIL} ORDER BY r.id`);
      return cuProgram(rows);
    },
    gaseste,
    async exista(slug) {
      return (await gaseste(slug)) !== null;
    },
    async adauga(date, slug) {
      await inTranzactie(pool, async (conn) => {
        const restaurantId = await idDupaSlug(conn, slug);
        await conn.query("INSERT INTO profiluri_restaurante (restaurant_id) VALUES (?)", [restaurantId]);
        await scrieProfil(conn, restaurantId, date);
      });
      return gaseste(slug);
    },
    modifica,
    // PUT: the validator already filled every field (descriere, telefon, pauzat, program), so this replaces the profile
    inlocuieste: modifica,
    async sterge(slug) {
      const [rezultat] = await pool.query(
        "DELETE p FROM profiluri_restaurante p JOIN restaurante r ON r.id = p.restaurant_id WHERE r.slug = ?",
        [slug],
      );
      return rezultat.affectedRows > 0;
    },
  };
}

function repoCategorii(pool) {
  return {
    async toate() {
      const [rows] = await pool.query("SELECT id, nume FROM categorii ORDER BY nume");
      return rows;
    },
  };
}

export function creeazaStoreMariaDB(pool) {
  const comenzi = repoComenzi(pool);
  return {
    users: repoUsers(pool),
    comenzi,
    cheiComenzi: repoChei(pool, comenzi),
    meniu: repoMeniu(pool),
    livratori: repoLivratori(pool),
    recenzii: repoRecenzii(pool),
    restaurante: repoRestaurante(pool),
    categorii: repoCategorii(pool),
  };
}
