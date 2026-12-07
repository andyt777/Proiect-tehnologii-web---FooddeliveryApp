// Pornește serverul. Toată logica e în app.js, ca testele să poată porni aplicația pe un port liber.
// Etapa 10: datele stau în MariaDB; fișierul .env din backend/ dă adresa și parola bazei (vezi .env.example).
import "dotenv/config";
import { createApp } from "./app.js";
import { creeazaStoreMariaDB } from "./data/mariadb/store.js";
import { pool } from "./db.js";

const PORT = Number(process.env.PORT) || 3001;

// Verifică legătura cu baza de date înainte de a primi cereri
try {
  await pool.query("SELECT 1");
  console.log("Conectat la MariaDB");
} catch (err) {
  // ECONNREFUSED pe localhost (IPv4 + IPv6) vine ca AggregateError, cu mesajul gol: atunci afișăm codul
  const motiv = err.message || err.code || err.errors?.map((e) => e.message).join("; ") || String(err);
  console.error("Nu mă pot conecta la baza de date:", motiv);
  process.exit(1);
}

const app = createApp({ store: creeazaStoreMariaDB(pool) });

app.listen(PORT, () => {
  console.log(`Savoro API pe http://localhost:${PORT}`);
});
