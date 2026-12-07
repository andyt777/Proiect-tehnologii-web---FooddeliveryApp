// Etapa 11: ce se păstrează în localStorage pentru fiecare cont, ca două conturi din același browser să nu-și vadă datele.
// Profilul (telefon, adrese) și favoritele au câte o cheie pentru fiecare utilizator („profil:7”); vizitatorul folosește
// cheia simplă („profil”). Coșul rămâne al browserului (un vizitator îl umple, apoi se autentifică și plasează),
// dar se golește la ieșirea din cont. Tema e o preferință a dispozitivului și rămâne la fel.
// Funcții pure, testate cu `node --test`.

function esteIdUtilizator(id) {
  return (Number.isSafeInteger(id) && id > 0) || (typeof id === "string" && /^[1-9]\d{0,15}$/.test(id));
}

// cheieUtilizator("profil", 7) -> "profil:7"; fără utilizator (sau cu un id ciudat) -> "profil"
export function cheieUtilizator(baza, userId) {
  return esteIdUtilizator(userId) ? `${baza}:${userId}` : baza;
}
