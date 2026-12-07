// /livratori: livratorii demo. Id-uri numerice, puse de server.
import { Router } from "express";
import { cerereGresita, conflict } from "../erori.js";
import { parseId } from "../ids.js";
import { areCursaInLucru } from "../reguli/comenzi.js";
import { valideazaLivrator } from "../validation.js";
import { dateValide, gasesteSau404 } from "./util.js";

const NU_EXISTA = "Livratorul nu există";

function verificaNumeUnic(lista, nume, idEditat = null) {
  if (lista.some((l) => l.id !== idEditat && typeof l.nume === "string" && l.nume.toLowerCase() === nume.toLowerCase())) {
    throw cerereGresita("Există deja un livrator cu acest nume");
  }
}

export function routerLivratori(store) {
  const router = Router();
  const { livratori, comenzi } = store;

  router.get("/", async (req, res) => {
    res.json(await livratori.toate());
  });

  router.get("/:id", async (req, res) => {
    res.json(await gasesteSau404(livratori, parseId(req.params.id), NU_EXISTA));
  });

  router.post("/", async (req, res) => {
    const date = dateValide(valideazaLivrator(req.body));
    verificaNumeUnic(await livratori.toate(), date.nume);
    res.status(201).json(await livratori.adauga(date));
  });

  router.patch("/:id", async (req, res) => {
    const id = parseId(req.params.id);
    await gasesteSau404(livratori, id, NU_EXISTA);
    const schimbari = dateValide(valideazaLivrator(req.body, { partial: true }));
    if (Object.hasOwn(schimbari, "nume")) verificaNumeUnic(await livratori.toate(), schimbari.nume, id);
    res.json(await livratori.modifica(id, schimbari));
  });

  router.delete("/:id", async (req, res) => {
    const id = parseId(req.params.id);
    await gasesteSau404(livratori, id, NU_EXISTA);
    if (areCursaInLucru(await comenzi.toateDinSistem(), id)) throw conflict("Livratorul are o cursă în lucru și nu poate fi șters");
    await livratori.sterge(id);
    res.status(204).end();
  });

  return router;
}
