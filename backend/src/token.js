// Stage 11: the JWT of a session. The payload is signed, not encrypted: anyone can read it, nobody can change it
// without JWT_SECRET. It carries only { sub, email, rol }, never a password or a hash.
// Trade-off: the role is read from the token, so a role change in the database applies at the next login.
import jwt from "jsonwebtoken";
import { ROLURI } from "./reguli/stari.js";

export const JWT_SECRET_MIN = 32;
export const JWT_EXPIRES_IN_IMPLICIT = "2h";
const ALGORITM = "HS256";

// null if the secret is usable, otherwise the message server.js prints before refusing to start
export function problemaJwtSecret(secret) {
  if (typeof secret !== "string" || secret.length < JWT_SECRET_MIN) {
    return `JWT_SECRET lipsește sau e prea scurt (minimum ${JWT_SECRET_MIN} de caractere).`;
  }
  return null;
}

export function creeazaToken(user) {
  return jwt.sign({ sub: String(user.id), email: user.email, rol: user.rol }, process.env.JWT_SECRET, {
    algorithm: ALGORITM,
    expiresIn: process.env.JWT_EXPIRES_IN || JWT_EXPIRES_IN_IMPLICIT,
  });
}

// { id, email, rol } from a valid token; throws for a bad signature, an expired token or an unexpected payload
export function citesteToken(token) {
  const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: [ALGORITM] });
  const id = Number(payload.sub);
  if (!Number.isSafeInteger(id) || id <= 0 || !ROLURI.includes(payload.rol)) throw new Error("Token cu conținut neașteptat");
  return { id, email: payload.email, rol: payload.rol };
}
