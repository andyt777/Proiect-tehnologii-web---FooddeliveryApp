// /recenzii: o recenzie pentru fiecare comandă livrată. Id-uri numerice, puse de server.
// Etapa 11: citirea e publică; o recenzie nouă o lasă doar clientul care a primit comanda, iar modificarea și
// ștergerea le face autorul ei sau adminul. Autorul (user_id) vine din token și nu apare în răspunsuri.
import { Router } from "express";
import { cerereGresita, conflict, interzis } from "../erori.js";
import { parseId } from "../ids.js";
import { autentificat, requireRol } from "../middleware/auth.js";
import { valideazaRecenzie } from "../validation.js";
import { dateValide, gasesteSau404 } from "./util.js";

const NU_EXISTA = "Recenzia nu există";

export function routerRecenzii(store) {
  const router = Router();
  const { recenzii, comenzi } = store;
  const auth = autentificat(store);

  async function verificaAutor(req, id) {
    if (req.cont.rol === "admin") return;
    if (String(await recenzii.autor(id)) !== String(req.cont.id)) throw interzis("Doar autorul recenziei sau adminul o poate schimba.");
  }

  router.get("/", async (req, res) => {
    res.json(await recenzii.toate());
  });

  router.get("/:id", async (req, res) => {
    res.json(await gasesteSau404(recenzii, parseId(req.params.id), NU_EXISTA));
  });

  router.post("/", auth, requireRol("client"), async (req, res) => {
    const date = dateValide(valideazaRecenzie(req.body));
    const comanda = await comenzi.gaseste(date.comandaId, req.cont);
    if (!comanda) throw cerereGresita("Comanda recenzată nu există");
    if (comanda.livrata !== true) throw cerereGresita("Doar o comandă livrată poate primi o recenzie");
    if ((await recenzii.toate()).some((r) => String(r.comandaId) === String(date.comandaId))) throw conflict("Comanda are deja o recenzie");
    const { comandaId, ...rest } = date;
    res.status(201).json(await recenzii.adauga({ userId: req.cont.id, comandaId, restaurant: comanda.restaurant, ...rest }));
  });

  // Se pot schimba doar nota și textul; comanda și restaurantul rămân cele de la creare
  router.patch("/:id", auth, async (req, res) => {
    const id = parseId(req.params.id);
    await gasesteSau404(recenzii, id, NU_EXISTA);
    await verificaAutor(req, id);
    const date = dateValide(valideazaRecenzie(req.body, { partial: true }));
    const schimbari = {};
    if (Object.hasOwn(date, "nota")) schimbari.nota = date.nota;
    if (Object.hasOwn(date, "text")) schimbari.text = date.text;
    if (Object.keys(schimbari).length === 0) throw cerereGresita("Se pot modifica doar nota și text");
    res.json(await recenzii.modifica(id, schimbari));
  });

  router.delete("/:id", auth, async (req, res) => {
    const id = parseId(req.params.id);
    await gasesteSau404(recenzii, id, NU_EXISTA);
    await verificaAutor(req, id);
    await recenzii.sterge(id);
    res.status(204).end();
  });

  return router;
}
