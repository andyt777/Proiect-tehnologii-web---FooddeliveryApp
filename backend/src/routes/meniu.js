// /meniu: preparatele restaurantelor. Id-uri text („p1”), puse de server la POST.
import { Router } from "express";
import { cerereGresita } from "../erori.js";
import { parseIdText } from "../ids.js";
import { valideazaPreparat } from "../validation.js";
import { dateValide, gasesteSau404 } from "./util.js";

const NU_EXISTA = "Preparatul nu există";

// Comenzile se leagă de meniu prin nume, deci un restaurant nu poate avea două preparate cu același nume
function verificaDublura(lista, { preparat, restaurant }, idEditat = null) {
  const nume = preparat.toLowerCase();
  if (lista.some((p) => p.id !== idEditat && p.restaurant === restaurant && typeof p.preparat === "string" && p.preparat.trim().toLowerCase() === nume)) {
    throw cerereGresita("Restaurantul are deja un preparat cu acest nume");
  }
}

export function routerMeniu(store) {
  const router = Router();
  const { meniu } = store;

  router.get("/", async (req, res) => {
    res.json(await meniu.toate());
  });

  router.get("/:id", async (req, res) => {
    res.json(await gasesteSau404(meniu, parseIdText(req.params.id), NU_EXISTA));
  });

  router.post("/", async (req, res) => {
    const date = dateValide(valideazaPreparat(req.body));
    verificaDublura(await meniu.toate(), date);
    res.status(201).json(await meniu.adauga(date));
  });

  router.patch("/:id", async (req, res) => {
    const id = parseIdText(req.params.id);
    const existent = await gasesteSau404(meniu, id, NU_EXISTA);
    const schimbari = dateValide(valideazaPreparat(req.body, { partial: true }));
    if (Object.hasOwn(schimbari, "preparat") || Object.hasOwn(schimbari, "restaurant")) verificaDublura(await meniu.toate(), { ...existent, ...schimbari }, id);
    res.json(await meniu.modifica(id, schimbari));
  });

  router.delete("/:id", async (req, res) => {
    const id = parseIdText(req.params.id);
    await gasesteSau404(meniu, id, NU_EXISTA);
    await meniu.sterge(id);
    res.status(204).end();
  });

  return router;
}
