import { Route, Routes } from "react-router-dom"; // Etapa 8: harta rutelor, cu React Router
import Layout from "./components/Layout.jsx"; // antetul, navigația, subsolul și starea comună tuturor paginilor
import ProtectedRoute from "./auth/ProtectedRoute.jsx"; // Etapa 11: rutele private trimit vizitatorul la /login
import ComenziPage from "./pages/ComenziPage.jsx"; // „/”: hero, categorii, restaurante, meniu și comenzile
import RestaurantPage from "./pages/RestaurantPage.jsx"; // redesign: „/restaurante/:slug”, un restaurant și preparatele lui
import CosPage from "./pages/CosPage.jsx"; // redesign: „/cos”, coșul și plasarea comenzii
import FavoritePage from "./pages/FavoritePage.jsx"; // redesign: „/favorite”, preparatele salvate
import ComandaDetaliuPage from "./pages/ComandaDetaliuPage.jsx"; // „/comenzi/:id”: o singură comandă
import ContPage from "./pages/ContPage.jsx"; // fluxul complet: „/cont”, numele, telefonul și adresele salvate
import PanouRestaurantPage from "./pages/PanouRestaurantPage.jsx";
import PanouLivratorPage from "./pages/PanouLivratorPage.jsx";
import PanouAdminPage from "./pages/PanouAdminPage.jsx";
import DesprePage from "./pages/DesprePage.jsx"; // „/despre”: pagina de prezentare
import LoginPage from "./pages/LoginPage.jsx"; // Etapa 11: autentificarea
import RegisterPage from "./pages/RegisterPage.jsx"; // Etapa 11: contul nou
import NotFoundPage from "./pages/NotFoundPage.jsx"; // orice altă adresă: pagina 404

// Etapa 8: App conține doar harta rutelor. Layout înconjoară fiecare pagină; pagina se desenează în locul <Outlet /> din Layout.
// Ruta de detaliu folosește exact numele resursei din tw.json („comenzi”): /comenzi/:id.
// Etapa 11: „/” rămâne publică (meniul se vede fără cont; comenzile apar după autentificare), la fel restaurantele,
// coșul (plasarea cere cont), favoritele și Despre. Detaliul comenzii, contul și panourile rolurilor sunt private.
export default function App() { // componenta principală
  return ( // JSX-ul rutelor
    <Routes>{/* alege prima rută potrivită adresei curente */}
      <Route element={<Layout />}>{/* ruta fără path: doar layout-ul comun */}
        <Route path="/" element={<ComenziPage />} />{/* pagina principală */}
        <Route path="/restaurante/:slug" element={<RestaurantPage />} />{/* :slug, ex. „sushi-kyo”; unul necunoscut arată 404 */}
        <Route path="/cos" element={<CosPage />} />{/* coșul */}
        <Route path="/favorite" element={<FavoritePage />} />{/* favoritele */}
        <Route path="/despre" element={<DesprePage />} />{/* pagina de prezentare */}
        <Route path="/login" element={<LoginPage />} />{/* Etapa 11: autentificarea */}
        <Route path="/register" element={<RegisterPage />} />{/* Etapa 11: contul nou */}
        <Route element={<ProtectedRoute />}>{/* Etapa 11: doar pentru utilizatori autentificați */}
          <Route path="/comenzi/:id" element={<ComandaDetaliuPage />} />{/* :id e un parametru; useParams() îl întoarce ca text */}
          <Route path="/cont" element={<ContPage />} />{/* contul: datele din server și telefonul, adresele din acest browser */}
          {/* paginile rolurilor; căile sunt cele din RUTE_ROL (src/rol.js), iar PoartaRol cere rolul potrivit */}
          <Route path="/restaurant" element={<PanouRestaurantPage />} />
          <Route path="/livrator" element={<PanouLivratorPage />} />
          <Route path="/admin" element={<PanouAdminPage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />{/* * prinde orice adresă care nu s-a potrivit mai sus */}
      </Route>
    </Routes>
  ); // sfârșitul JSX-ului
} // sfârșitul componentei
