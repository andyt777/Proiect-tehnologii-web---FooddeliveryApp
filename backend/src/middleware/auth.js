// Stage 11: the middleware that protects routes.
// requireAuth: the "Authorization: Bearer <token>" header is mandatory; req.user = { id, email, rol } comes only from the token.
// incarcaCont: the account behind the token (its restaurant or courier link), as req.cont, for the ownership rules.
// requireRol: 403 when the account is authenticated but its role may not use the route.
import { ETICHETE_ROL } from "../reguli/acces.js";
import { citesteToken } from "../token.js";

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const [tip, token] = header.split(" ");
  if (tip !== "Bearer" || !token) {
    return res.status(401).json({ error: "Autentificare necesară" });
  }
  try {
    req.user = citesteToken(token);
    next();
  } catch {
    return res.status(401).json({ error: "Token invalid sau expirat" });
  }
}

export function incarcaCont(store) {
  return async (req, res, next) => {
    const user = await store.users.gaseste(req.user.id);
    if (!user) return res.status(401).json({ error: "Utilizatorul nu mai există" });
    req.cont = { id: user.id, rol: req.user.rol, restaurant: user.restaurant, livratorId: user.livratorId };
    next();
  };
}

export function requireRol(...roluri) {
  return (req, res, next) => {
    if (roluri.includes(req.user?.rol)) return next();
    const permise = roluri.map((r) => ETICHETE_ROL[r] ?? r).join(", ");
    return res.status(403).json({ error: `Acțiunea e permisă doar pentru: ${permise}.` });
  };
}

// requireAuth + incarcaCont, for routers that protect only some of their routes
export function autentificat(store) {
  return [requireAuth, incarcaCont(store)];
}
