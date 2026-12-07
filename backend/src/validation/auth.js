// Stage 11: the account fields of POST /auth/register. The role is not a field: every new account is a client.
// The name has the limits of the contact name of an order (NUME_MIN, NUME_MAX), so it can fill the cart directly.
// bcrypt uses only the first 72 bytes of a password, so a longer one is refused instead of being cut silently.
import { NUME_MAX, NUME_MIN } from "../constants.js";
import { gresit, ok, valideazaCampuri } from "./comune.js";

export const PAROLA_MIN = 8;
export const PAROLA_MAX_OCTETI = 72;
export const EMAIL_MAX = 255;
const FORMAT_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function nume(valoare) {
  const text = typeof valoare === "string" ? valoare.trim() : "";
  if (text === "") return gresit("Numele este obligatoriu");
  if (text.length < NUME_MIN || text.length > NUME_MAX) return gresit(`Numele are între ${NUME_MIN} și ${NUME_MAX} de caractere`);
  return ok(text);
}

// The email is stored lowercase, so login is case-insensitive
export function normalizeazaEmail(valoare) {
  return typeof valoare === "string" ? valoare.trim().toLowerCase() : "";
}

function email(valoare) {
  const text = normalizeazaEmail(valoare);
  return FORMAT_EMAIL.test(text) && text.length <= EMAIL_MAX ? ok(text) : gresit("Email invalid");
}

function parola(valoare) {
  if (typeof valoare !== "string" || valoare.length < PAROLA_MIN) return gresit(`Parola trebuie să aibă minimum ${PAROLA_MIN} caractere`);
  if (Buffer.byteLength(valoare, "utf8") > PAROLA_MAX_OCTETI) return gresit(`Parola poate avea cel mult ${PAROLA_MAX_OCTETI} de octeți`);
  return ok(valoare);
}

const CAMPURI = {
  nume: { obligatoriu: "Numele este obligatoriu", verifica: nume },
  email: { obligatoriu: "Email invalid", verifica: email },
  parola: { obligatoriu: `Parola trebuie să aibă minimum ${PAROLA_MIN} caractere`, verifica: parola },
};

export function valideazaInregistrare(corp) {
  return valideazaCampuri(corp, CAMPURI);
}
