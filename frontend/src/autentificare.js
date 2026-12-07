// Etapa 11: regulile paginilor de autentificare, ca funcții pure testate cu `node --test`.
// Validarea de aici doar ajută utilizatorul; serverul verifică din nou tot (routes/auth.js).
import { NUME_MAX, NUME_MIN } from "./profil.js";

export const PAROLA_MIN = 8;
export const PAROLA_DEMO = "parola123";

// Conturile demo din database/schema.sql, afișate pe pagina de autentificare
export const CONTURI_DEMO = Object.freeze([
  Object.freeze({ email: "ana@savoro.local", rol: "Client" }),
  Object.freeze({ email: "bogdan@savoro.local", rol: "Client" }),
  Object.freeze({ email: "restaurant@savoro.local", rol: "Restaurant (Pizzeria Napoli)" }),
  Object.freeze({ email: "livrator@savoro.local", rol: "Livrator" }),
  Object.freeze({ email: "admin@savoro.local", rol: "Admin" }),
]);

const PAGINI_AUTENTIFICARE = Object.freeze(["/login", "/register"]);

// Unde ajunge utilizatorul după autentificare: pagina cerută înainte (state.from de la ProtectedRoute) sau „/”.
// Doar o cale internă („/cos”, „/comenzi/3?x#y”): niciodată o adresă externă și nici înapoi la /login.
export function destinatieDupaLogin(from) {
  const cale = typeof from?.pathname === "string" ? from.pathname : "";
  if (!cale.startsWith("/") || cale.startsWith("//") || PAGINI_AUTENTIFICARE.includes(cale)) return "/";
  const cautare = typeof from.search === "string" && from.search.startsWith("?") ? from.search : "";
  const ancora = typeof from.hash === "string" && from.hash.startsWith("#") ? from.hash : "";
  return `${cale}${cautare}${ancora}`;
}

// Formularul „Cont nou”: primul mesaj de eroare sau "" dacă totul e în regulă
export function valideazaInregistrare({ nume, email, parola, confirmare }) {
  const text = typeof nume === "string" ? nume.trim() : "";
  if (!text) return "Numele este obligatoriu.";
  if (text.length < NUME_MIN || text.length > NUME_MAX) return `Numele are între ${NUME_MIN} și ${NUME_MAX} de caractere.`;
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return "Email invalid.";
  if (typeof parola !== "string" || parola.length < PAROLA_MIN) return `Parola trebuie să aibă minimum ${PAROLA_MIN} caractere.`;
  if (parola !== confirmare) return "Parolele nu coincid.";
  return "";
}
