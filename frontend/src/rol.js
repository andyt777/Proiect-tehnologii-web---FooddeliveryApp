// Rolurile conturilor (client, restaurant, livrator, admin): textele și pagina fiecăruia.
// Etapa 11: rolul vine din cont (useAuth().user.rol), stabilit de server; comutatorul demo din antet a dispărut.
// Funcții pure (fără React sau localStorage), testate cu `node --test`.
import { ROLURI } from "./stari.js"; // rolurile cunoscute de tabelul tranzițiilor

// Textele afișate pentru fiecare rol
export const ETICHETE_ROL = Object.freeze({ client: "Client", restaurant: "Restaurant", livrator: "Livrator", admin: "Admin" }); // cheia = rolul din cont

// Pagina fiecărui rol; clientul rămâne pe pagina principală
export const RUTE_ROL = Object.freeze({ client: "/", restaurant: "/restaurant", livrator: "/livrator", admin: "/admin" }); // cheia = rolul

// true pentru un rol cunoscut
export function esteRol(valoare) { // primește orice valoare
  return ROLURI.includes(valoare); // doar cele patru texte fixe
} // sfârșitul funcției

// Panoul din navigație pentru rolul contului: „/restaurant”, „/livrator”, „/admin”; null pentru client sau un rol necunoscut
export function rutaPanou(rol) {
  return esteRol(rol) && rol !== "client" ? RUTE_ROL[rol] : null;
}
