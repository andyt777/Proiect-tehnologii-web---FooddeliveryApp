// /meniu: preparatele restaurantelor. Id-uri text („p1”), puse de server la POST.
// Etapa 11: citirea e publică; adăugarea, modificarea și ștergerea le face adminul sau restaurantul, doar în meniul lui.
import { Router } from "express";
import { cerereGresita, interzis } from "../erori.js";
import { parseIdText } from "../ids.js";
import { autentificat, requireRol } from "../middleware/auth.js";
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

// Restaurantul lucrează doar cu preparatele lui (și nu le poate muta la alt restaurant)
function verificaRestaurant(cont, ...restaurante) {
  if (cont.rol === "admin") return;
  if (restaurante.some((r) => r !== cont.restaurant?.nume)) throw interzis("Un restaurant poate schimba doar propriul meniu.");
}

export function routerMeniu(store) {
  const router = Router();
  const { meniu } = store;
  const auth = [...autentificat(store), requireRol("admin", "restaurant")];

  router.get("/", async (req, res) => {
    res.json(await meniu.toate());
  });

  router.get("/:id", async (req, res) => {
    res.json(await gasesteSau404(meniu, parseIdText(req.params.id), NU_EXISTA));
  });

  router.post("/", auth, async (req, res) => {
    const date = dateValide(valideazaPreparat(req.body));
    verificaRestaurant(req.cont, date.restaurant);
    verificaDublura(await meniu.toate(), date);
    res.status(201).json(await meniu.adauga(date));
  });

  router.patch("/:id", auth, async (req, res) => {
    const id = parseIdText(req.params.id);
    const existent = await gasesteSau404(meniu, id, NU_EXISTA);
    const schimbari = dateValide(valideazaPreparat(req.body, { partial: true }));
    verificaRestaurant(req.cont, existent.restaurant, schimbari.restaurant ?? existent.restaurant);
    if (Object.hasOwn(schimbari, "preparat") || Object.hasOwn(schimbari, "restaurant")) verificaDublura(await meniu.toate(), { ...existent, ...schimbari }, id);
    res.json(await meniu.modifica(id, schimbari));
  });

  router.delete("/:id", auth, async (req, res) => {
    const id = parseIdText(req.params.id);
    const existent = await gasesteSau404(meniu, id, NU_EXISTA);
    verificaRestaurant(req.cont, existent.restaurant);
    await meniu.sterge(id);
    res.status(204).end();
  });

  return router;
}
