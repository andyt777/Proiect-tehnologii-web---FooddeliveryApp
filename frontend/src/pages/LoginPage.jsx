// Etapa 11: /login. Formular controlat: validează, trimite, afișează eroarea serverului (aceeași pentru email
// inexistent și parolă greșită). După autentificare, utilizatorul ajunge la pagina cerută înainte (state.from) sau la „/”.
// Atributele data-testid (login-email, login-password, login-submit, login-error) sunt cerute de verificarea automată.
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { CircleAlert, LogIn } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";
import { CONTURI_DEMO, PAROLA_DEMO, destinatieDupaLogin } from "../autentificare.js";
import styles from "./AuthForm.module.css";

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [parola, setParola] = useState("");
  const [eroare, setEroare] = useState("");
  const [trimite, setTrimite] = useState(false);
  const emailRef = useRef(null);
  const destinatie = destinatieDupaLogin(location.state?.from);
  const cerutaInainte = destinatie !== "/";

  useEffect(() => {
    emailRef.current?.focus();
  }, []);

  if (user) return <Navigate to={destinatie} replace />;

  async function handleSubmit(e) {
    e.preventDefault();
    if (trimite) return;
    if (!email.trim() || !parola) {
      setEroare("Completează email-ul și parola.");
      return;
    }
    setTrimite(true);
    try {
      await login(email.trim(), parola);
      navigate(destinatie, { replace: true });
    } catch (err) {
      setEroare(err.message);
    } finally {
      setTrimite(false);
    }
  }

  return (
    <div className={`wrap ${styles.pagina}`}>
      <section className={styles.foaie} aria-labelledby="login-titlu">
        <h1 id="login-titlu" className={styles.titlu}>Autentificare</h1>
        <p className={styles.intro}>{cerutaInainte ? "Intră în cont ca să continui. Te ducem înapoi la pagina cerută." : "Intră în cont ca să comanzi și să-ți vezi comenzile."}</p>
        <form className={styles.form} onSubmit={handleSubmit} noValidate>
          <div className={styles.camp}>
            <label htmlFor="login-email">Email</label>
            <input id="login-email" ref={emailRef} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" maxLength={255} aria-invalid={Boolean(eroare)} aria-describedby={eroare ? "login-eroare" : undefined} data-testid="login-email" />
          </div>
          <div className={styles.camp}>
            <label htmlFor="login-parola">Parolă</label>
            <input id="login-parola" type="password" value={parola} onChange={(e) => setParola(e.target.value)} autoComplete="current-password" maxLength={200} aria-invalid={Boolean(eroare)} aria-describedby={eroare ? "login-eroare" : undefined} data-testid="login-password" />
          </div>
          {eroare && (
            <p id="login-eroare" className={styles.eroare} role="alert" data-testid="login-error">
              <CircleAlert size={18} aria-hidden="true" />
              {eroare}
            </p>
          )}
          <button type="submit" className={`btn-primary ${styles.trimite}`} aria-disabled={trimite} data-testid="login-submit">
            <LogIn size={18} aria-hidden="true" />
            {trimite ? "Se verifică…" : "Intră în cont"}
          </button>
        </form>
        <p className={styles.alt}>Nu ai cont? <Link to="/register" state={location.state}>Creează unul</Link></p>
        <details className={styles.demo}>
          <summary>Conturi demo (parola {PAROLA_DEMO})</summary>
          <ul>
            {CONTURI_DEMO.map((c) => (
              <li key={c.email}><code>{c.email}</code> <span>{c.rol}</span></li>
            ))}
          </ul>
        </details>
      </section>
    </div>
  );
}
