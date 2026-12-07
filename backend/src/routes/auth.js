// Stage 11: /auth. Register, login and the current user.
// The routes and the fields (nume, email, parola) are the ones from the course guide; the accounts live in the store
// (MariaDB or memory), like every other resource, so the routes do not know where the data is.
import { randomUUID } from "node:crypto";
import { Router } from "express";
import bcrypt from "bcryptjs";
import { conflict } from "../erori.js";
import { requireAuth } from "../middleware/auth.js";
import { creeazaToken } from "../token.js";
import { normalizeazaEmail, valideazaInregistrare } from "../validation/auth.js";
import { dateValide } from "./util.js";

export const BCRYPT_COST = 10;
const MESAJ_LOGIN = "Email sau parolă greșită";

// Compared when the email does not exist, so a wrong email takes as long as a wrong password
const HASH_FALS = bcrypt.hashSync(randomUUID(), BCRYPT_COST);

// The hash never leaves the server
export function userPublic(user) {
  return { id: user.id, nume: user.nume, email: user.email, rol: user.rol, restaurant: user.restaurant ?? null, livratorId: user.livratorId ?? null };
}

export function routerAuth(store) {
  const router = Router();
  const { users } = store;

  // Every new account is a client: a `rol` in the body is ignored by the validation (whitelist)
  router.post("/register", async (req, res) => {
    const { nume, email, parola } = dateValide(valideazaInregistrare(req.body));
    const parolaHash = await bcrypt.hash(parola, BCRYPT_COST);
    let user;
    try {
      user = await users.adauga({ nume, email, parolaHash });
    } catch (err) {
      if (err.code === "ER_DUP_ENTRY") throw conflict("Există deja un cont cu acest email");
      throw err;
    }
    res.status(201).json({ token: creeazaToken(user), user: userPublic(user) });
  });

  // The same 401 message for an unknown email and for a wrong password: nobody can find out which accounts exist
  router.post("/login", async (req, res) => {
    const email = normalizeazaEmail(req.body?.email);
    const parola = typeof req.body?.parola === "string" ? req.body.parola : "";
    const user = email ? await users.gasesteDupaEmail(email) : null;
    const potrivire = await bcrypt.compare(parola, user?.parolaHash ?? HASH_FALS);
    if (!user || !potrivire) return res.status(401).json({ error: MESAJ_LOGIN });
    res.json({ token: creeazaToken(user), user: userPublic(user) });
  });

  // Checks the token and returns the current user (the frontend calls it when the page is reloaded)
  router.get("/me", requireAuth, async (req, res) => {
    const user = await users.gaseste(req.user.id);
    if (!user) return res.status(401).json({ error: "Utilizatorul nu mai există" });
    res.json(userPublic(user));
  });

  return router;
}
