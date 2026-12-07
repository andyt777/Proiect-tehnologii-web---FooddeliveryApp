// /categorii: the shared list of categories ({ id, nume }), sorted by name (tw.json "categories": "categorii").
// The category of an order is computed by the server (from the menu or the restaurant), so this list is read-only.
import { Router } from "express";

export function routerCategorii(store) {
  const router = Router();
  const { categorii } = store;

  router.get("/", async (req, res) => {
    res.json(await categorii.toate());
  });

  return router;
}
