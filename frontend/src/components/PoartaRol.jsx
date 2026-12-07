// Etapa 11: paginile /restaurant, /livrator și /admin se arată doar contului cu rolul lor (ProtectedRoute a cerut
// deja autentificarea). Alt rol vede o explicație și drumul spre pagina lui, fără buton de schimbare a rolului.
// Interfața doar ascunde: serverul refuză oricum acțiunile altui rol (403) și comenzile din afara vizorului (404).
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";
import { ETICHETE_ROL, RUTE_ROL } from "../rol.js";
import styles from "./Panou.module.css";

export default function PoartaRol({ rol, titlu, children }) {
  const { user } = useAuth();
  if (user?.rol === rol) return children;

  const rolCurent = user?.rol;
  return (
    <div className={`wrap ${styles.pagina}`}>
      <h1 className={styles.titlu}>{titlu}</h1>
      <div className="empty">
        <p>Pagina e pentru rolul {ETICHETE_ROL[rol]}</p>
        <p className="empty-hint">Ești autentificat ca {user?.nume ?? "vizitator"}{rolCurent ? `, cu rolul ${ETICHETE_ROL[rolCurent] ?? rolCurent}` : ""}. Pentru această pagină intră cu un cont de {ETICHETE_ROL[rol]}.</p>
        <Link to={RUTE_ROL[rolCurent] ?? "/"} className="btn-primary">{rolCurent && rolCurent !== "client" ? `Mergi la pagina ${ETICHETE_ROL[rolCurent]}` : "Mergi la pagina principală"}</Link>
      </div>
    </div>
  );
}
