// /comenzi: resursa din tw.json. Id-uri numerice, puse de server.
// Regulile (stări, plată, livrare, program, alocare) sunt în src/reguli/; routerul doar le leagă de HTTP.
// Etapa 10: datele vin dintr-un depozit async (MariaDB în server.js, memorie în teste); rutele sunt async,
// iar Express 5 trimite singur erorile lor la handler-ul din app.js.
// Etapa 11: app.js pune requireAuth + incarcaCont în fața routerului, deci fiecare rută are req.cont (din token).
import { Router } from "express";
import { conflict, negasit } from "../erori.js";
import { cheieDinCerere } from "../idempotenta.js";
import { parseId } from "../ids.js";
import { campuriCalculate, campuriPlasare, modificareComanda, potrivireMeniu } from "../reguli/comenzi.js";
import { alegeLivrator, aplicaPasLivrare, mesajPasLivrare, poateAvansaLivrarea } from "../reguli/livrare.js";
import { requireRol } from "../middleware/auth.js";
import { slugRestaurant, verificaPlasare } from "../reguli/restaurant.js";
import { valideazaComanda } from "../validation.js";
import { dateValide } from "./util.js";

const NU_EXISTA = "Comanda nu există";

// Regula de proprietate: fiecare interogare filtrează după req.cont, adică după id-ul (și rolul) din token,
// niciodată după un user_id trimis de client. Ce nu e în vizorul contului nu există pentru el: 404 (reguli/acces.js).

export function routerComenzi(store) {
  const router = Router();
  const { comenzi, meniu, livratori, restaurante, cheiComenzi } = store;

  // Validează :id și încarcă o comandă din vizorul contului, sau 400 / 404
  async function incarca(req) {
    const comanda = await comenzi.gaseste(parseId(req.params.id), req.cont);
    if (!comanda) throw negasit(NU_EXISTA);
    return comanda;
  }

  router.get("/", async (req, res) => {
    res.json(await comenzi.toate(req.cont));
  });

  router.get("/:id", async (req, res) => {
    res.json(await incarca(req));
  });

  // 201 și la o cerere repetată cu aceeași Idempotency-Key (aceeași comandă, fără una nouă). Doar clienții plasează comenzi.
  router.post("/", requireRol("client"), async (req, res) => {
    const cheie = cheieDinCerere(req);
    const reluare = async () => {
      const anterioara = cheie ? await cheiComenzi.cauta(cheie, req.body, req.cont) : null;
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
      const comanda = await comenzi.adauga({ ...date, ...ciclu, ...campuriCalculate(date, listaMeniu) }, req.cont, idempotenta);
      res.status(201).json(comanda);
    } catch (err) {
      // Aceeași cheie trimisă de două ori în același timp: a doua cerere primește comanda creată de prima
      if (cheie && err.code === "ER_DUP_ENTRY" && (await reluare())) return;
      throw err;
    }
  });

  // Fiecare rol face doar pașii lui (reguli/comenzi.js): 403 pentru alt rol, 409 pentru un pas imposibil acum
  router.patch("/:id", async (req, res) => {
    const existenta = await incarca(req);
    const listaMeniu = await meniu.toate();
    const actor = { rol: req.cont.rol, livratorId: req.cont.livratorId };
    const schimbari = modificareComanda(existenta, dateValide(valideazaComanda(req.body, { partial: true })), { livratori: await livratori.toate(), actor });
    const rezultat = { ...existenta, ...schimbari };
    if (Object.hasOwn(schimbari, "preparat") || Object.hasOwn(schimbari, "restaurant")) Object.assign(schimbari, campuriCalculate(rezultat, listaMeniu));
    else if (Object.hasOwn(schimbari, "pret") && potrivireMeniu(rezultat, listaMeniu)) delete schimbari.pret;
    res.json(await comenzi.modifica(existenta.id, schimbari, req.cont));
  });

  // Alocarea automată (Dispatch): primul livrator disponibil, după regulile din reguli/livrare.js. Doar adminul.
  router.post("/:id/dispatch", requireRol("admin"), async (req, res) => {
    const comanda = await incarca(req);
    if (!poateAvansaLivrarea(comanda, "asignata")) throw conflict(mesajPasLivrare(comanda, "asignata"));
    const livrator = alegeLivrator(await livratori.toate(), await comenzi.toateDinSistem());
    if (!livrator) throw conflict("Niciun livrator disponibil acum: toți sunt offline, dezactivați sau au deja o cursă în lucru.");
    res.json(await comenzi.modifica(comanda.id, aplicaPasLivrare(comanda, "asignata", new Date(), { livratorId: livrator.id }), req.cont));
  });

  // Ștergerea: clientul, doar pe comenzile lui (altfel 404), și adminul
  router.delete("/:id", requireRol("client", "admin"), async (req, res) => {
    const comanda = await incarca(req);
    await comenzi.sterge(comanda.id, req.cont);
    res.status(204).end();
  });

  return router;
}
