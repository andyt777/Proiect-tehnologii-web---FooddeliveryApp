// Stage 11: who sees which orders. One rule, in two forms that must stay identical:
// filtruComenzi(cont) -> { where, params } for MariaDB (alias `c` = comenzi) and comandaInScop(...) for the in-memory store.
// `cont` = { id, rol, restaurant: { slug, nume } | null, livratorId } is built from the token (middleware/auth.js),
// never from the body or the query string. An order outside the scope does not exist for that account (404).
//   client     -> the orders he placed (user_id)
//   restaurant -> the orders of his restaurant
//   livrator   -> the orders assigned to him + the delivery orders still waiting for a courier
//                 (what /livrator shows under "Curse disponibile" and "În curând")
//   admin      -> all orders
import { esteRidicare, stareComanda } from "./stari.js";

export const ETICHETE_ROL = Object.freeze({ client: "Client", restaurant: "Restaurant", livrator: "Livrator", admin: "Admin" });

export const STARI_ASTEPTARE_LIVRATOR = Object.freeze(["plasata", "acceptata", "in_preparare", "gata"]);

const NIMIC = Object.freeze({ where: "1 = 0", params: Object.freeze([]) });

export function acelasiId(a, b) {
  return a !== null && a !== undefined && b !== null && b !== undefined && String(a) === String(b);
}

export function filtruComenzi(cont) {
  switch (cont?.rol) {
    case "admin":
      return { where: "1 = 1", params: [] };
    case "client":
      return { where: "c.user_id = ?", params: [cont.id] };
    case "restaurant":
      if (!cont.restaurant?.slug) return NIMIC;
      return { where: "c.restaurant_id = (SELECT r2.id FROM restaurante r2 WHERE r2.slug = ?)", params: [cont.restaurant.slug] };
    case "livrator":
      if (cont.livratorId === null || cont.livratorId === undefined) return NIMIC;
      return {
        where: "(c.livrator_id = ? OR (c.livrator_id IS NULL AND c.livrare <> 'ridicare' AND c.stare IN (?)))",
        params: [cont.livratorId, [...STARI_ASTEPTARE_LIVRATOR]],
      };
    default:
      return NIMIC;
  }
}

// The same rule on an order object of the API; `proprietarId` = the user who placed it
export function comandaInScop(comanda, cont, proprietarId) {
  if (!comanda) return false;
  switch (cont?.rol) {
    case "admin":
      return true;
    case "client":
      return acelasiId(proprietarId, cont.id);
    case "restaurant":
      return Boolean(cont.restaurant?.nume) && comanda.restaurant === cont.restaurant.nume;
    case "livrator": {
      if (cont.livratorId === null || cont.livratorId === undefined) return false;
      if (acelasiId(comanda.livratorId, cont.livratorId)) return true;
      const libera = comanda.livratorId === null || comanda.livratorId === undefined;
      return libera && !esteRidicare(comanda) && STARI_ASTEPTARE_LIVRATOR.includes(stareComanda(comanda));
    }
    default:
      return false;
  }
}
