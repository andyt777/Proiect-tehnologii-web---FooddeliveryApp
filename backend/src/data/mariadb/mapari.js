// Pure functions between MariaDB rows and the JSON objects of the API (no database access here, so they are unit tested).
// MariaDB returns BOOLEAN as 0 / 1 and DATETIME as Date; the API keeps the contract the frontend already uses
// (booleans, ISO strings, nested plata / contact, names of restaurant and category instead of ids).
import { ZILE } from "../../constants.js";

// Date (or "YYYY-MM-DD HH:MM:SS.mmm" in UTC) -> ISO string; null stays null
export function laIso(valoare) {
  if (valoare === null || valoare === undefined) return null;
  const data = valoare instanceof Date ? valoare : new Date(`${String(valoare).replace(" ", "T")}Z`);
  return Number.isNaN(data.getTime()) ? null : data.toISOString();
}

// ISO string from the API -> Date for a DATETIME(3) column (the pool writes it in UTC)
export function dinIso(text) {
  if (text === null || text === undefined) return null;
  const data = new Date(text);
  return Number.isNaN(data.getTime()) ? null : data;
}

// One row of SELECT_COMANDA (+ its history rows) -> the order object of the API
export function mapComanda(row, istoric = []) {
  return {
    id: row.id,
    preparat: row.preparat,
    livrata: Boolean(row.livrata),
    livrare: row.livrare,
    categorie: row.categorie_nume ?? null,
    categorie_id: row.categorie_id ?? null,
    restaurant: row.restaurant_nume,
    pret: row.pret ?? null,
    speciala: Boolean(row.speciala),
    creata: laIso(row.created_at),
    stare: row.stare,
    plata: { metoda: row.plata_metoda, stare: row.plata_stare },
    livrareStare: row.livrare_stare ?? null,
    livratorId: row.livrator_id ?? null,
    timpPreparare: row.timp_preparare ?? null,
    motiv: row.motiv ?? null,
    istoric: istoric.map((e) => ({ stare: e.stare, la: laIso(e.la) })),
    adresa: row.adresa ?? null,
    contact: row.contact_nume ? { nume: row.contact_nume, telefon: row.contact_telefon } : null,
    programataLa: laIso(row.programata_la),
    cupon: row.cupon ?? null,
    reducere: row.reducere ?? 0,
  };
}

// API field -> column, for the fields stored as they are (whitelist: only these names can reach the SQL text)
const COLOANE_COMANDA = Object.freeze({
  preparat: "preparat",
  livrata: "livrata",
  livrare: "livrare",
  pret: "pret",
  speciala: "speciala",
  stare: "stare",
  livrareStare: "livrare_stare",
  livratorId: "livrator_id",
  timpPreparare: "timp_preparare",
  motiv: "motiv",
  adresa: "adresa",
  cupon: "cupon",
  reducere: "reducere",
});

// Order fields (validated, computed by the rules) -> { column: value } for INSERT / UPDATE ... SET ?.
// `ids` has the restaurant_id / categorie_id already looked up by name. `istoric` is written separately.
export function randComanda(campuri, ids = {}) {
  const rand = {};
  for (const [camp, coloana] of Object.entries(COLOANE_COMANDA)) {
    if (Object.hasOwn(campuri, camp)) rand[coloana] = campuri[camp];
  }
  if (Object.hasOwn(campuri, "restaurant")) rand.restaurant_id = ids.restaurantId;
  if (Object.hasOwn(campuri, "categorie")) rand.categorie_id = ids.categorieId ?? null;
  if (Object.hasOwn(campuri, "creata")) rand.created_at = dinIso(campuri.creata) ?? new Date();
  if (Object.hasOwn(campuri, "programataLa")) rand.programata_la = dinIso(campuri.programataLa);
  if (Object.hasOwn(campuri, "plata") && campuri.plata) {
    rand.plata_metoda = campuri.plata.metoda;
    rand.plata_stare = campuri.plata.stare;
  }
  if (Object.hasOwn(campuri, "contact")) {
    rand.contact_nume = campuri.contact?.nume ?? null;
    rand.contact_telefon = campuri.contact?.telefon ?? null;
  }
  return rand;
}

export function mapPreparat(row) {
  return {
    id: row.id,
    preparat: row.preparat,
    restaurant: row.restaurant_nume,
    categorie: row.categorie_nume ?? null,
    pret: row.pret,
    imagine: row.imagine ?? null,
    disponibil: Boolean(row.disponibil),
  };
}

// Stage 11: an account row (users + its restaurant and courier links) -> the public user; the hash is never part of it
export function mapUser(row) {
  return {
    id: row.id,
    nume: row.nume,
    email: row.email,
    rol: row.rol,
    restaurant: row.restaurant_slug ? { slug: row.restaurant_slug, nume: row.restaurant_nume } : null,
    livratorId: row.livrator_id ?? null,
  };
}

export function mapLivrator(row) {
  return { id: row.id, nume: row.nume, online: Boolean(row.online), activ: Boolean(row.activ) };
}

export function mapRecenzie(row) {
  return {
    id: row.id,
    comandaId: row.comanda_id,
    restaurant: row.restaurant_nume,
    nota: row.nota,
    text: row.text,
    creata: laIso(row.created_at),
  };
}

// "09:00:00" (TIME) -> "09:00"
function ora(valoare) {
  return String(valoare).slice(0, 5);
}

// Profile row + its schedule rows -> { id: slug, descriere, telefon, pauzat, program: { luni..duminica } }; a missing day is closed (null)
export function mapProfil(row, programe = []) {
  const program = Object.fromEntries(ZILE.map((zi) => [zi, null]));
  for (const p of programe) program[p.zi] = { deschide: ora(p.deschide), inchide: ora(p.inchide) };
  return { id: row.slug, descriere: row.descriere, telefon: row.telefon, pauzat: Boolean(row.pauzat), program };
}

// { luni: { deschide, inchide } | null, ... } -> rows [zi, deschide, inchide] for the open days
export function randuriProgram(program) {
  return ZILE.filter((zi) => program?.[zi]).map((zi) => [zi, program[zi].deschide, program[zi].inchide]);
}
