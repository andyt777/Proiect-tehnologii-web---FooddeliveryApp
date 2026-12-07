// Etapa 11: utilizatorul curent, disponibil oricărei componente prin useAuth(), fără props din nivel în nivel.
// Rolul (client, restaurant, livrator, admin) vine de la server, din cont; interfața doar îl citește.
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import * as api from "../api.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [verificare, setVerificare] = useState(() => Boolean(api.getToken()));

  const logout = useCallback(() => {
    api.setToken(null);
    setUser(null);
  }, []);

  // La pornire: dacă există un token salvat, /auth/me spune dacă mai e valid; unul expirat scoate din cont fără erori pe ecran
  useEffect(() => {
    api.setUnauthorizedHandler(logout);
    if (!api.getToken()) return;
    let ignore = false;
    api
      .fetchMe()
      .then((date) => { if (!ignore) setUser(date); })
      .catch(() => { if (!ignore) logout(); })
      .finally(() => { if (!ignore) setVerificare(false); });
    return () => { ignore = true; };
  }, [logout]);

  const login = useCallback(async (email, parola) => {
    const { token, user: cont } = await api.login(email, parola);
    api.setToken(token);
    setUser(cont);
  }, []);

  const register = useCallback(async (nume, email, parola) => {
    const { token, user: cont } = await api.register(nume, email, parola);
    api.setToken(token);
    setUser(cont);
  }, []);

  return (
    <AuthContext.Provider value={{ user, verificare, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// Hook-ul stă lângă context; regula de lint de mai jos privește doar Fast Refresh
// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth trebuie folosit în interiorul <AuthProvider>");
  return ctx;
}
