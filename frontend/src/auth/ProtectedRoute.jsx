// Etapa 11: învelește rutele private; un vizitator ajunge la /login, iar pagina cerută rămâne în state.from,
// ca după autentificare să se întoarcă exact acolo. Protecția reală e pe server (401 / 404); aceasta e doar navigarea.
// Outlet primește mai departe contextul din Layout (un <Outlet /> fără context l-ar înlocui cu undefined pentru useMagazin).
import { Navigate, Outlet, useLocation, useOutletContext } from "react-router-dom";
import { useAuth } from "./AuthContext.jsx";

export default function ProtectedRoute() {
  const { user, verificare } = useAuth();
  const location = useLocation();
  const context = useOutletContext();

  if (verificare) return <p className="info wrap" role="status">Se verifică sesiunea…</p>;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet context={context} />;
}
