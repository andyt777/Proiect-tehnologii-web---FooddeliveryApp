// Pornește serverul. Toată logica e în app.js, ca testele să poată porni aplicația pe un port liber.
// Etapa 10: datele stau în MariaDB; fișierul .env din backend/ dă adresa și parola bazei (vezi .env.example).
import "dotenv/config";
import { createApp } from "./app.js";
import { creeazaStoreMariaDB } from "./data/mariadb/store.js";
import { pool } from "./db.js";
import { problemaJwtSecret } from "./token.js";

const PORT = Number(process.env.PORT) || 3001;

// Etapa 11: fără secret, token-urile ar putea fi falsificate: serverul refuză să pornească (nu folosește un secret prestabilit)
const problemaSecret = problemaJwtSecret(process.env.JWT_SECRET);
if (problemaSecret) {
  console.error(problemaSecret);
  process.exit(1);
}

// ECONNREFUSED pe localhost (IPv4 + IPv6) vine ca AggregateError, cu mesajul gol: atunci afișăm codul
function motivEroare(err) {
  return err.message || err.code || err.errors?.map((e) => e.message).join("; ") || String(err);
}

// Etapa 12: în Docker, baza poate avea nevoie de câteva secunde în plus la prima pornire: se reîncearcă
async function asteaptaDb(incercari = Number(process.env.DB_RETRIES) || 10, pauzaMs = 3000) {
  for (let i = 1; i <= incercari; i++) {
    try {
      await pool.query("SELECT 1");
      console.log("Conectat la MariaDB");
      return;
    } catch (err) {
      console.log(`Baza de date indisponibilă (${i}/${incercari}): ${motivEroare(err)}`);
      if (i < incercari) await new Promise((r) => setTimeout(r, pauzaMs));
    }
  }
  console.error("Nu mă pot conecta la baza de date.");
  process.exit(1);
}

await asteaptaDb();

const app = createApp({ store: creeazaStoreMariaDB(pool) });

app.listen(PORT, () => {
  console.log(`Savoro API pe http://localhost:${PORT}`);
});
