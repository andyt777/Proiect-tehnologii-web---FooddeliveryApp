// Pornește o aplicație nouă (cu datele ei, din seed) pe un port liber; serverul se oprește la finalul testului.
// Etapa 11: cererile pleacă implicit cu token-ul Anei (client, comenzile 1-3). `ca("admin")` dă o funcție de cerere
// cu token-ul altui cont demo, iar `{ ca: null }` trimite o cerere fără token.
// Token-urile se semnează direct (fără bcrypt), ca testele să rămână rapide; autentificarea reală e în auth.test.js.
import { createApp } from "../src/app.js";
import { CONTURI_DEMO } from "../src/data/conturiDemo.js";
import { creeazaToken } from "../src/token.js";

// Doar pentru teste: serverul real citește secretul din backend/.env și refuză să pornească fără el
process.env.JWT_SECRET ??= "secret-doar-pentru-testele-node-test-0123456789";

export const PAROLA_DEMO = "parola123";

export const EMAILURI = Object.freeze({
  ana: "ana@savoro.local",
  bogdan: "bogdan@savoro.local",
  restaurant: "restaurant@savoro.local",
  livrator: "livrator@savoro.local",
  admin: "admin@savoro.local",
});

export function tokenDemo(cine) {
  const cont = CONTURI_DEMO.find((u) => u.email === EMAILURI[cine]);
  if (!cont) throw new Error(`Cont demo necunoscut: ${cine}`);
  return creeazaToken(cont);
}

export async function porneste(t, { ca = "ana" } = {}) {
  const server = createApp().listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const baza = `http://localhost:${server.address().port}`;

  // cerere(metoda, cale, corp?, { brut, antete, ca, token }) -> { status, headers, body }
  async function cerere(metoda, cale, corp, { brut, antete = {}, ca: cine = ca, token } = {}) {
    const jeton = token ?? (cine ? tokenDemo(cine) : null);
    const res = await fetch(`${baza}${cale}`, {
      method: metoda,
      headers: { "Content-Type": "application/json", ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}), ...antete },
      body: brut ?? (corp === undefined ? undefined : JSON.stringify(corp)),
    });
    const text = await res.text();
    return { status: res.status, headers: res.headers, body: text === "" ? null : JSON.parse(text) };
  }

  // O funcție de cerere ca alt cont: ca("admin")("GET", "/comenzi")
  const caCont = (cine) => (metoda, cale, corp, optiuni = {}) => cerere(metoda, cale, corp, { ...optiuni, ca: cine });

  return { baza, cerere, ca: caCont };
}
