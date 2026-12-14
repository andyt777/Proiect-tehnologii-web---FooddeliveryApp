# Savoro pentru portofoliu: plan de implementare

Data: 14 decembrie 2026. Stare: **decizii de produs luate, design tehnic încă neaprobat** (se face pe rând,
pachet cu pachet, înainte de cod).
Machetele discutate: `.superpowers/brainstorm/988-1797245117/content/` (necomise, doar locale).

## 1. De ce

Cursul (etapele 1–12) este terminat. Savoro devine **proiect de portofoliu**: trebuie să arate și să se
comporte ca o aplicație reală. Un recrutor se uită 1–2 minute: vrea să vadă repede ceva viu și credibil,
apoi poate citește README-ul și codul. De aici:

- elemente interactive memorabile („ca chitara de pe site-ul colegului”), bune de marketing, care **se termină
  cu o acțiune reală** (o comandă, un cupon), nu decor;
- funcții „smart” reale (AI), dar care nu strică aplicația dacă lipsește cheia API;
- finisare vizuală consecventă pe toate paginile.

**Anti-obiective** (eșec chiar dacă merge tehnic):
- aspect de „proiect de laborator / gimmick” sau de „AI slop” generic;
- jocuri care nu duc nicăieri în produs;
- aplicația nu mai pornește cu `cp .env.example .env` + `docker compose up --build`;
- reguli de business (prețuri, cupoane, puncte, stoc) decise doar în browser.

## 2. Constrângeri (nu se negociază)

- Pornirea rămâne cea din Etapa 12: `cp .env.example .env`, `docker compose up --build`; aplicația pe 8080
  (local pe calculatorul autorului: 8081, portul 8080 e ocupat), API pe 3001.
- Reperele verificatorului rămân: `tw.json`, atributele `data-testid` din etapele 7–8, rutele existente,
  login-ul, `/comenzi/:id`. Nu se redenumesc.
- Stiva rămâne: React 19 + Vite + React Router 7, CSS Modules + variabile din `frontend/src/index.css`
  (fără Tailwind), Express 5 + MariaDB, teste cu `node --test` (fără dependențe noi de test).
- Orice regulă care contează (preț, reducere, puncte, stoc, programare) se verifică **pe server**.
- Respectă `prefers-reduced-motion` (există `frontend/src/miscareRedusa.js`): versiune statică pentru cine îl are.
- Sunetul pornește doar după o interacțiune a utilizatorului și se poate opri.
- Accesibilitate: fiecare joc are și o cale cu tastatura sau un buton alternativ („Alege pentru mine”).
- Commit-uri locale, **fără push** (autorul face push), **fără linie `Co-Authored-By`**.
- Comentarii normale în cod, nu comentariu pe fiecare linie.

## 3. Ce există deja (de refolosit, nu de rescris)

| Modul | Ce face azi | Folosit de |
| ----- | ----------- | ---------- |
| `frontend/src/cupoane.js` | cupoane cu reguli fixe, **doar în frontend** | coș; pachetul 2 le mută pe server |
| `frontend/src/metrici.js` | indicatori admin + jurnal de evenimente din `istoric` | `/admin`; pachetul 7 |
| `frontend/src/recomandari.js` | rândul „Pentru tine”, reguli din istoric | pagina principală; pachetele 4 și 6 |
| `frontend/src/notificari.js`, `urmarireComenzi.js` | notificări prin citire la 10 s | antet; pachetul 3 |
| `frontend/src/traseu.js`, `TraseuSimulat.jsx` | traseu SVG simulat pe `/livrator` | pachetul 3 (livratorul) |
| `frontend/src/comenziLive.js` | citire periodică pentru panouri | panouri de rol |
| `backend/src/reguli/` (`stari.js`, `plata.js`, `comenzi.js`, `acces.js`) | stări, plată simulată, acces pe rol | toate pachetele |
| `frontend/public/img/*.webp` | 11 fotografii reale de mâncare | toate |

Fontul actual este **Gabarito** (o singură familie). Paleta „Pădure”: `--padure #133A2B`, `--padure-2 #1F5440`,
`--hartie #F5EFE2`, `--alb #FFFDF8`, `--cerneala #17211B`, `--sofran #E9B44C`.

## 4. Direcția vizuală (decisă)

**Combinație:**
- **Stilul C („brand puternic”)** doar în hero-ul paginii principale și în benzile de restaurant: verde plin,
  titluri mari și grase, carduri crem foarte rotunjite, șofran mai prezent.
- **Stilul A („calm și aerisit”, spre Wolt)** în restul aplicației (coș, comenzi, detaliu, cont, panouri):
  carduri albe rotunjite cu umbră fină, mult spațiu, verdele doar ca accent, densitate bună de informație.
- Referință de principii: **Wolt** (nu brandul lui).
- Autorul a cerut în mod explicit: **consecvență și detalii** (aceleași butoane, spații, iconițe, stări goale și
  de eroare peste tot) și **conținut mai „real”** (mai multe restaurante și preparate cu fotografii, rating,
  timp și cost de livrare, program).
- Pagini incluse în finisare: toate (principală + restaurant, coș + flux de comandă, panouri de rol,
  login/register/cont).

Deschis pentru designul pachetului 1: ce anume îl deranjează acum pe autor vizual, pagină cu pagină;
sursa fotografiilor noi (Unsplash/Pexels, stocate local, creditate în README).

## 5. Funcțiile decise (19), grupate în pachete

Ordinea pachetelor e propunerea curentă; **ordinea nu e confirmată încă** (prima întrebare la reluare).
Fiecare pachet: design scurt aprobat → plan → implementare → teste → commit separat.

### Pachetul 1: Finisarea vizuală + roata

**1. Roata „Ce mâncăm azi?”**: hero-ul paginii principale (stil C).
- Roata se învârte cu inerție la click/„Învârte” și se poate trage cu mouse-ul/degetul.
- Felii = preparate reale din `meniu` (poze, preț); se oprește pe unul → card cu „Adaugă în coș”.
- Alternativă accesibilă: buton „Alege pentru mine” care sare direct la rezultat.
- Deschis: toate preparatele sau filtrate (categorie, buget)? Câte felii vizibile?

**Finisarea**: toate paginile pe stilul combinat, plus conținut mai bogat (mai multe restaurante și preparate
în `database/schema.sql` și `backend/src/data/seed.json`, rating, timp, cost de livrare, program).

### Pachetul 2: Coșul inteligent

**2. Programarea pe axa timpului** (coș): tragi un cerc pe o axă; vezi live când începe restaurantul să
gătească și când pleacă livratorul. Serverul validează ora (program restaurant, minim de pregătire).
**3. Progres spre recompense** (coș): bară animată spre livrarea gratuită + punctele de fidelitate câștigate.
Pragul și punctele calculate pe server.
**4. Biletul răzuibil**: un cupon pe zi pentru fiecare cont, „răzuit” pe canvas; codul și validarea pe server
(mută `cupoane.js` pe server).
**5. Drop-ul zilei**: un preparat la reducere la o oră fixă, numărătoare inversă, porții limitate care scad
live; stocul verificat pe server (fără vânzare peste stoc).

Deschis: valoarea pragului de livrare gratuită, regula punctelor (ex. 1 punct/leu, 500 puncte = −20 lei),
ce reduceri poate da biletul, cine alege drop-ul (admin sau automat).

### Pachetul 3: După comandă

**6. Livratorul care te urmează** (`/comenzi/:id`, cât comanda e pe drum): scenă cu traseu restaurant → casă,
livratorul animat, timp estimat; refolosește `traseu.js`. Baza viitoarei urmăriri live (eventual SSE în loc
de citire la 10 s).
**7. Pariul pe timpul de livrare**: după plasare, cursor cu estimarea ta; la livrare, dacă ai nimerit ±2 min,
primești puncte (calculat pe server din `istoric`).
**8. Bacșiș cu personalitate**: după livrare, cursor de bacșiș; livratorul ilustrat reacționează (zâmbește,
face cu mâna, sare de bucurie). Bacșișul se salvează pe comandă, vizibil pe `/livrator`.

### Pachetul 4: Descoperire și joacă

**9. „Ce fel de mâncăcios ești?”**: glisezi 6 carduri cu preparate (stânga nu, dreapta da) → profil amuzant
(ex. „Explorator Picant 🌶”) + imagine de distribuit + recomandări; preferințele se salvează pe cont.
**10. Filtrul de poftă**: etichete de stare („ceva cald”, „rapid”, „sub 50 lei”, „picant”, „ușor”,
„de împărțit”) care reordonează animat preparatele. Cere etichete pe preparate (coloană nouă).
**11. Harta poftelor Bucureștiului**: hartă stilizată (SVG, fără bibliotecă de hărți), cartiere cu „pete” calde
care pulsează; la hover: preparatul de top și „Comandă”. Date simulate, dar plauzibile, marcate ca demo.
**12. Construiește pizza** (pagina Pizzeria Napoli, deasupra meniului): tragi toppinguri pe blat, cu animație;
Savoro găsește pizza din meniu cea mai apropiată și o adaugă în coș.
**13. Tigaia muzicală** (pagina restaurantului asiatic sau pagina 404 / coș gol): **trebuie regândită**. Autorul a
spus explicit asta, iar o evaluare externă a numit-o „gimmick” fără legătură cu comanda. La reluare: întreabă ce
nu i-a plăcut, apoi propune o variantă care duce la o comandă (ex. ingredientele „cântate” compun un preparat
wok din meniu).

### Pachetul 5: Comanda de grup

**14. Comanda de grup cu nota împărțită**: coș comun pe server, link de invitație, fiecare își adaugă
preparatele, la final nota se împarte. Cel mai mare ca volum (model de date nou, permisiuni, expirare link).

### Pachetul 6: AI pentru client

**15. Asistentul „Spune ce vrei”**: textul „ceva picant sub 50 lei pentru 2” → coș propus din meniul real,
pe care îl revizuiești și îl confirmi (ca Ask DoorDash, 2026). LLM-ul primește doar meniul și cererea; ieșire
structurată (JSON validat), preparatele verificate pe server (fără preparate inventate).
**16. Comanda din fotografie**: încarci o poză (un preparat văzut undeva, frigiderul) → preparate asemănătoare
din meniu. Model cu înțelegere de imagini. Limită de mărime și tip de fișier, fișierul nu se păstrează.
**17. Preferințe învățate**: „fără ceapă”, „sos extra”, alergii (gluten, lactoză) memorate pe cont și aplicate
sau semnalate automat la fiecare comandă.

### Pachetul 7: AI pentru restaurant și admin

**18. Descrieri de meniu cu AI**: restaurantul scrie „pizza diavola, salam picant” → descriere apetisantă +
etichete (picant, vegetarian), editabile înainte de salvare.
**19. Sugestii de promoții**: din vânzările reale („marți seara vinzi puțin”) → propunere („−15% la burgeri”),
creată cu un click ca bilet sau drop (legătură cu pachetul 2). Se poate face întâi cu reguli, apoi cu LLM.

## 6. AI: furnizor și rezervă (decis)

- Autorul va folosi o **cheie Gemini** (Google AI Studio, plan gratuit). Limitele sunt pe proiect și se văd în
  AI Studio; înțelegerea imaginilor nu cere card (doar generarea de imagini cere).
- Cheia în `.env` (ex. `LLM_PROVIDER=gemini`, `GEMINI_API_KEY=`), **niciodată în cod sau pe GitHub**;
  `.env.example` o lasă goală.
- Un singur modul de backend pentru LLM (ex. `backend/src/ai/`), cu furnizorul interschimbabil (Gemini, Claude...).
- **Fără cheie, aplicația merge**: fiecare funcție AI are o rezervă cu reguli (căutare după cuvinte cheie,
  etichete), astfel încât verificatorul și oricine clonează repo-ul să nu vadă erori.
- Apelurile AI trec doar prin backend (cheia nu ajunge în browser), cu limită de cereri per cont, timeout și
  mesaj clar la eșec.
- Textul utilizatorului e tratat ca date, nu ca instrucțiuni (protecție la prompt injection); rezultatul e
  validat (doar preparate existente, prețuri de pe server).
- De verificat în AI Studio, la implementare: limitele exacte ale planului gratuit pentru modelul ales și
  condițiile de folosire a datelor pe planul gratuit; modelul Gemini disponibil atunci (versiunile se retrag).

## 7. Ce rămâne de decis la reluare (în ordine)

1. Confirmă ordinea pachetelor (sau alta).
2. Pachetul 1: ce te deranjează vizual acum, pagină cu pagină; câte restaurante și preparate noi; sursa pozelor.
3. Tigaia: ce nu ți-a plăcut și ce ar trebui să simtă cineva când se joacă.
4. Pentru fiecare pachet: design tehnic scurt (abordări + recomandare) → aprobare → plan → implementare.

## 8. Alte idei discutate și lăsate deoparte

Savoro Wrapped (nu i-a plăcut), meniul după vreme (Open-Meteo), duelul săptămânii, căutarea cu emoji,
recomandări AI generice, link public de deploy (nu ales acum; util pentru portofoliu, de reluat la final).
