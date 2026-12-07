// Etapa 11: /register. Patru câmpuri, validate întâi aici (autentificare.js), apoi pe server; erorile serverului
// (ex. 409, email deja folosit) apar în formular. Orice cont nou e de client: rolurile speciale sunt doar conturi demo.
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { CircleAlert, UserPlus } from "lucide-react";
import { useAuth } from "../auth/AuthContext.jsx";
import { PAROLA_MIN, destinatieDupaLogin, valideazaInregistrare } from "../autentificare.js";
import { NUME_MAX } from "../profil.js";
import styles from "./AuthForm.module.css";

export default function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [nume, setNume] = useState("");
  const [email, setEmail] = useState("");
  const [parola, setParola] = useState("");
  const [confirmare, setConfirmare] = useState("");
  const [eroare, setEroare] = useState("");
  const [trimite, setTrimite] = useState(false);
  const numeRef = useRef(null);
  const destinatie = destinatieDupaLogin(location.state?.from);

  useEffect(() => {
    numeRef.current?.focus();
  }, []);

  if (user) return <Navigate to={destinatie} replace />;

  async function handleSubmit(e) {
    e.preventDefault();
    if (trimite) return;
    const mesaj = valideazaInregistrare({ nume, email, parola, confirmare });
    if (mesaj) {
      setEroare(mesaj);
      return;
    }
    setTrimite(true);
    try {
      await register(nume.trim(), email.trim(), parola);
      navigate(destinatie, { replace: true });
    } catch (err) {
      setEroare(err.message);
    } finally {
      setTrimite(false);
    }
  }

  const descriere = eroare ? "register-eroare" : undefined;

  return (
    <div className={`wrap ${styles.pagina}`}>
      <section className={styles.foaie} aria-labelledby="register-titlu">
        <h1 id="register-titlu" className={styles.titlu}>Cont nou</h1>
        <p className={styles.intro}>Cu un cont poți comanda din coș și îți vezi comenzile de pe orice pagină. Parola se salvează doar ca hash.</p>
        <form className={styles.form} onSubmit={handleSubmit} noValidate>
          <div className={styles.camp}>
            <label htmlFor="register-nume">Nume</label>
            <input id="register-nume" ref={numeRef} type="text" value={nume} onChange={(e) => setNume(e.target.value)} autoComplete="name" maxLength={NUME_MAX} aria-describedby={descriere} />
          </div>
          <div className={styles.camp}>
            <label htmlFor="register-email">Email</label>
            <input id="register-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" maxLength={255} aria-describedby={descriere} />
          </div>
          <div className={styles.camp}>
            <label htmlFor="register-parola">Parolă</label>
            <input id="register-parola" type="password" value={parola} onChange={(e) => setParola(e.target.value)} autoComplete="new-password" maxLength={72} aria-describedby={`register-parola-indiciu${descriere ? ` ${descriere}` : ""}`} />
            <span id="register-parola-indiciu" className={styles.indiciu}>Minimum {PAROLA_MIN} caractere.</span>
          </div>
          <div className={styles.camp}>
            <label htmlFor="register-confirmare">Confirmă parola</label>
            <input id="register-confirmare" type="password" value={confirmare} onChange={(e) => setConfirmare(e.target.value)} autoComplete="new-password" maxLength={72} aria-describedby={descriere} />
          </div>
          {eroare && (
            <p id="register-eroare" className={styles.eroare} role="alert" data-testid="register-error">
              <CircleAlert size={18} aria-hidden="true" />
              {eroare}
            </p>
          )}
          <button type="submit" className={`btn-primary ${styles.trimite}`} aria-disabled={trimite}>
            <UserPlus size={18} aria-hidden="true" />
            {trimite ? "Se creează…" : "Creează cont"}
          </button>
        </form>
        <p className={styles.alt}>Ai deja cont? <Link to="/login" state={location.state}>Autentifică-te</Link></p>
      </section>
    </div>
  );
}
