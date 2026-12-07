// /comenzi: resursa din tw.json. Id-uri numerice, puse de server.
// Regulile (stări, plată, livrare, program, alocare) sunt în src/reguli/; routerul doar le leagă de HTTP.
// Etapa 10: datele vin dintr-un depozit async (MariaDB în server.js, memorie în teste); rutele sunt async,
// iar Express 5 trimite singur erorile lor la handler-ul din app.js.
import { Router } from "express";
import { conflict, negasit } from "../erori.js";
import { cheieDinCerere } from "../idempotenta.js";
import { parseId } from "../ids.js";
import { campuriCalculate, campuriPlasare, modificareComanda, potrivireMeniu } from "../reguli/comenzi.js";
import { alegeLivrator, aplicaPasLivrare, mesajPasLivrare, poateAvansaLivrarea } from "../reguli/livrare.js";
import { slugRestaurant, verificaPlasare } from "../reguli/restaurant.js";
import { valideazaComanda } from "../validation.js";
import { dateValide } from "./util.js";

const NU_EXISTA = "Comanda nu există";

// Etapa 10: utilizator demo fix. În Etapa 11 este înlocuit cu id-ul din token (req.user.id).
export const DEMO_USER_ID = 1;

export function routerComenzi(store) {
  const router = Router();
  const { comenzi, meniu, livratori, restaurante, cheiComenzi } = store;

  // Validează :id și încarcă o comandă a utilizatorului, sau 400 / 404
  async function incarca(req) {
    const comanda = await comenzi.gaseste(parseId(req.params.id), DEMO_USER_ID);
    if (!comanda) throw negasit(NU_EXISTA);
    return comanda;
  }

  router.get("/", async (req, res) => {
    res.json(await comenzi.toate(DEMO_USER_ID));
  });

  router.get("/:id", async (req, res) => {
    res.json(await incarca(req));
  });

  // 201 și la o cerere repetată cu aceeași Idempotency-Key (aceeași comandă, fără una nouă)
  router.post("/", async (req, res) => {
    const cheie = cheieDinCerere(req);
    const reluare = async () => {
      const anterioara = cheie ? await cheiComenzi.cauta(cheie, req.body, DEMO_USER_ID) : null;
      if (anterioara) res.status(201).set("Idempotent-Replayed", "true").json(anterioara);
      return Boolean(anterioara);
    };
    if (await reluare()) return;

    const acum = new Date();
    const date = dateValide(valideazaComanda(req.body, { acum }));
    const ciclu = campuriPlasare(date, acum);
    const listaMeniu = await meniu.toate();
    if (ciclu.stare === "plasata") {
      const profil = await restaurante.gaseste(slugRestaurant(date.restaurant));
      verificaPlasare(date, { produs: potrivireMeniu(date, listaMeniu)?.produs ?? null, profil, acum });
    }
    const idempotenta = cheie ? { cheie, corp: req.body } : undefined;
    try {
      const comanda = await comenzi.adauga({ ...date, ...ciclu, ...campuriCalculate(date, listaMeniu) }, DEMO_USER_ID, idempotenta);
      res.status(201).json(comanda);
    } catch (err) {
      // Aceeași cheie trimisă de două ori în același timp: a doua cerere primește comanda creată de prima
      if (cheie && err.code === "ER_DUP_ENTRY" && (await reluare())) return;
      throw err;
    }
  });

  router.patch("/:id", async (req, res) => {
    const existenta = await incarca(req);
    const listaMeniu = await meniu.toate();
    const schimbari = modificareComanda(existenta, dateValide(valideazaComanda(req.body, { partial: true })), { livratori: await livratori.toate() });
    const rezultat = { ...existenta, ...schimbari };
    if (Object.hasOwn(schimbari, "preparat") || Object.hasOwn(schimbari, "restaurant")) Object.assign(schimbari, campuriCalculate(rezultat, listaMeniu));
    else if (Object.hasOwn(schimbari, "pret") && potrivireMeniu(rezultat, listaMeniu)) delete schimbari.pret;
    res.json(await comenzi.modifica(existenta.id, schimbari, DEMO_USER_ID));
  });

  // Alocarea automată (Dispatch): primul livrator disponibil, după regulile din reguli/livrare.js
  router.post("/:id/dispatch", async (req, res) => {
    const comanda = await incarca(req);
    if (!poateAvansaLivrarea(comanda, "asignata")) throw conflict(mesajPasLivrare(comanda, "asignata"));
    const livrator = alegeLivrator(await livratori.toate(), await comenzi.toateDinSistem());
    if (!livrator) throw conflict("Niciun livrator disponibil acum: toți sunt offline, dezactivați sau au deja o cursă în lucru.");
    res.json(await comenzi.modifica(comanda.id, aplicaPasLivrare(comanda, "asignata", new Date(), { livratorId: livrator.id }), DEMO_USER_ID));
  });

  router.delete("/:id", async (req, res) => {
    const comanda = await incarca(req);
    await comenzi.sterge(comanda.id, DEMO_USER_ID);
    res.status(204).end();
  });

  return router;
}
