// Stage 11: the demo accounts of the in-memory store (tests), the same as the users in database/schema.sql.
// All have the password "parola123", stored only as a bcrypt hash (cost 10). seed.json stays unchanged
// (the frontend tests check its exact shape), so the owner of every seed order is kept here.
export const HASH_PAROLA_DEMO = "$2b$10$0r7sWmx9r5QPjoj2ajsyO.syWK0lnxnkm8i.qy5Rvco..0LIuSoeS";

export const CONTURI_DEMO = Object.freeze([
  Object.freeze({ id: 1, nume: "Ana Demo", email: "ana@savoro.local", rol: "client", restaurantSlug: null, livratorId: null }),
  Object.freeze({ id: 2, nume: "Bogdan Demo", email: "bogdan@savoro.local", rol: "client", restaurantSlug: null, livratorId: null }),
  Object.freeze({ id: 3, nume: "Pizzeria Napoli", email: "restaurant@savoro.local", rol: "restaurant", restaurantSlug: "pizzeria-napoli", livratorId: null }),
  Object.freeze({ id: 4, nume: "Andrei Livrator", email: "livrator@savoro.local", rol: "livrator", restaurantSlug: null, livratorId: 1 }),
  Object.freeze({ id: 5, nume: "Admin Demo", email: "admin@savoro.local", rol: "admin", restaurantSlug: null, livratorId: null }),
]);

// Seed orders 1-3 belong to Ana, 4-6 to Bogdan (as in schema.sql)
export const PROPRIETARI_SEED = Object.freeze({ 1: 1, 2: 1, 3: 1, 4: 2, 5: 2, 6: 2 });
