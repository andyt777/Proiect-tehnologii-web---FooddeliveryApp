// Etapa 11: regulile paginilor /login și /register (src/autentificare.js), rulate cu `node --test`
import { test } from "node:test";
import assert from "node:assert/strict";
import { CONTURI_DEMO, PAROLA_MIN, destinatieDupaLogin, valideazaInregistrare } from "../src/autentificare.js";

const BUN = { nume: "Maria", email: "maria@savoro.local", parola: "secreta123", confirmare: "secreta123" };

test("destinatieDupaLogin: pagina cerută înainte (cu ?căutare și #ancoră) sau „/”", () => {
  assert.equal(destinatieDupaLogin({ pathname: "/comenzi/1" }), "/comenzi/1");
  assert.equal(destinatieDupaLogin({ pathname: "/cos", search: "?x=1", hash: "#plata" }), "/cos?x=1#plata");
  assert.equal(destinatieDupaLogin({ pathname: "/", hash: "#comenzi" }), "/#comenzi");
  assert.equal(destinatieDupaLogin(undefined), "/");
  assert.equal(destinatieDupaLogin(null), "/");
  assert.equal(destinatieDupaLogin({}), "/");
});

test("destinatieDupaLogin: niciodată o adresă externă și nici înapoi la /login sau /register", () => {
  for (const pathname of ["https://rau.example", "//rau.example/x", "javascript:alert(1)", "comenzi/1", "/login", "/register", 42]) {
    assert.equal(destinatieDupaLogin({ pathname }), "/", String(pathname));
  }
  assert.equal(destinatieDupaLogin({ pathname: "/cont", search: "x=1", hash: "y" }), "/cont", "căutarea și ancora fără „?” / „#” se ignoră");
});

test("valideazaInregistrare: datele bune trec", () => {
  assert.equal(valideazaInregistrare(BUN), "");
  assert.equal(valideazaInregistrare({ ...BUN, nume: "  Ana  ", email: " ana@x.ro " }), "");
});

test("valideazaInregistrare: primul câmp greșit, în ordinea formularului", () => {
  assert.equal(valideazaInregistrare({ ...BUN, nume: "   " }), "Numele este obligatoriu.");
  assert.match(valideazaInregistrare({ ...BUN, nume: "A" }), /între 2 și 60/);
  assert.equal(valideazaInregistrare({ ...BUN, email: "fara-arond" }), "Email invalid.");
  assert.equal(valideazaInregistrare({ ...BUN, email: "a@b" }), "Email invalid.");
  assert.equal(valideazaInregistrare({ ...BUN, parola: "scurt", confirmare: "scurt" }), `Parola trebuie să aibă minimum ${PAROLA_MIN} caractere.`);
  assert.equal(valideazaInregistrare({ ...BUN, confirmare: "alta-parola" }), "Parolele nu coincid.");
  assert.equal(valideazaInregistrare({}), "Numele este obligatoriu.");
});

test("conturile demo afișate pe /login sunt cele cinci din schema.sql, câte unul pentru fiecare rol", () => {
  assert.equal(CONTURI_DEMO.length, 5);
  assert.ok(CONTURI_DEMO.every((c) => c.email.endsWith("@savoro.local")));
  assert.ok(Object.isFrozen(CONTURI_DEMO));
});
