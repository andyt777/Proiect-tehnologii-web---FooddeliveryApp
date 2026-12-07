// Aplicația Express: middleware-uri, rutele resurselor, 404 și handler-ul central de erori.
// createApp({ store }) primește depozitul de date: server.js trimite cel din MariaDB (Etapa 10); fără argument,
// fiecare aplicație (testele) primește unul nou în memorie, pornit din seed.json. `app` (implicit) e una în memorie.
// Etapa 11: /auth (înregistrare, autentificare, utilizatorul curent); tot ce e sub /comenzi cere un token valid,
// iar celelalte resurse cer token doar la modificări (în routerele lor).
import express from "express";
import cors from "cors";
import { creeazaStore } from "./data/store.js";
import { incarcaCont, requireAuth } from "./middleware/auth.js";
import { routerAuth } from "./routes/auth.js";
import { routerCategorii } from "./routes/categorii.js";
import { routerComenzi } from "./routes/comenzi.js";
import { routerMeniu } from "./routes/meniu.js";
import { routerLivratori } from "./routes/livratori.js";
import { routerRecenzii } from "./routes/recenzii.js";
import { routerRestaurante } from "./routes/restaurante.js";

const ERORI_CONEXIUNE = Object.freeze(["ECONNREFUSED", "PROTOCOL_CONNECTION_LOST", "ETIMEDOUT", "ER_CON_COUNT_ERROR"]);

// Mesajul pentru o cheie străină greșită, după numele constrângerii din schema.sql (fk_comenzi_categorie etc.)
export function mesajCheieStraina(mesajBaza = "") {
  const constrangere = /CONSTRAINT `(\w+)`/.exec(mesajBaza)?.[1] ?? "";
  if (constrangere.endsWith("_categorie")) return "Categoria nu există";
  if (constrangere.endsWith("_livrator")) return "Livratorul nu există";
  if (constrangere.endsWith("_restaurant")) return "Restaurantul nu există";
  if (constrangere.endsWith("_comanda")) return "Comanda nu există";
  return "Datele trimise se referă la o înregistrare care nu există";
}

export function createApp({ store = creeazaStore() } = {}) {
  const app = express();

  app.use(cors({ origin: process.env.CORS_ORIGIN || "http://localhost:5173" }));
  app.use(express.json());

  app.get("/health", (req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/auth", routerAuth(store));
  app.use("/comenzi", requireAuth, incarcaCont(store), routerComenzi(store));
  app.use("/meniu", routerMeniu(store));
  app.use("/livratori", routerLivratori(store));
  app.use("/recenzii", routerRecenzii(store));
  app.use("/restaurante", routerRestaurante(store));
  app.use("/categorii", routerCategorii(store));

  app.use((req, res) => {
    res.status(404).json({ error: "Ruta nu există" });
  });

  // Express recunoaște handler-ul de erori după cei 4 parametri, deci `next` rămâne chiar dacă nu e folosit.
  // express.json() marchează JSON-ul stricat cu type „entity.parse.failed” (status 400, mesaj în engleză).
  app.use((err, req, res, next) => {
    if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Corpul cererii nu este JSON valid" });
    if (err.type === "entity.too.large") return res.status(413).json({ error: "Corpul cererii este prea mare" });
    // Etapa 10: cheie străină invalidă (ex. categorie_id inexistent) -> 400, nu 500
    if (err.code === "ER_NO_REFERENCED_ROW_2") return res.status(400).json({ error: mesajCheieStraina(err.message) });
    // O valoare unică deja folosită (ex. același nume de livrator, cu alte diacritice) -> 409
    if (err.code === "ER_DUP_ENTRY") return res.status(409).json({ error: "Există deja o înregistrare cu aceste date" });
    if (ERORI_CONEXIUNE.includes(err.code)) {
      console.error(err);
      return res.status(503).json({ error: "Baza de date nu răspunde. Încearcă din nou peste câteva secunde." });
    }
    const status = err.status || 500;
    if (status === 500) console.error(err);
    res.status(status).json({ error: status === 500 ? "Eroare internă" : err.message });
  });

  return app;
}

const app = createApp();
export default app;
