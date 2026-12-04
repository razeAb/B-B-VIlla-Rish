import React, { useCallback, useEffect, useState } from "react";
import { FiCalendar, FiClock, FiUsers, FiBarChart2, FiRefreshCw, FiHome, FiPlus, FiLogOut, FiPhone, FiMessageCircle, FiArrowRight, FiMessageSquare } from "react-icons/fi";
import { api, db, hasToken, login, logout, PROPERTIES, SOURCES, today, addDays, fmtFull, nights, money, guestName, waLink, overlaps, paidFor, bookingCol, errorText } from "./lib";
import Calendar from "./Calendar";
import BookingForm from "./BookingForm";
import Customers from "./Customers";
import Reports from "./Reports";
import Sync, { syncAll } from "./Sync";
import Messages, { Reminders } from "./Messages";
import "./admin.css";

const greeting = () => {
  const h = new Date().getHours();
  return h >= 5 && h < 12 ? "בוקר טוב" : h < 17 && h >= 12 ? "צהריים טובים" : h >= 17 && h < 22 ? "ערב טוב" : "לילה טוב";
};

export default function AdminApp() {
  const [signedIn, setSignedIn] = useState(hasToken());
  useEffect(() => {
    document.title = "יומן וילה ריש";
  }, []);
  if (!signedIn) return <Login onDone={() => setSignedIn(true)} />;
  return <Dashboard onSignOut={() => { logout(); setSignedIn(false); }} />;
}

const NotConfigured = () => <div className="adm-card adm-narrow"><h2>היומן עוד לא מחובר</h2><p>צריך להוסיף ב-Netlify את המשתנים MONGODB_URI ו-ADMIN_PASSWORD, ולפרסם את האתר מחדש.</p></div>;

function Shell({ children, header }) {
  return <div className="adm" dir="rtl">{header || <header className="adm-header"><div className="adm-brand">VILLA RISH<small>יומן הזמנות</small></div></header>}<main className="adm-main">{children}</main></div>;
}

function Login({ onDone }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notConfigured, setNotConfigured] = useState(false);
  const submit = async e => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const r = await login(password);
    setBusy(false);
    if (r.data?.token) return onDone();
    if (r.error === "not_configured") return setNotConfigured(true);
    setError(r.status === 429 ? "יותר מדי ניסיונות. נסי שוב בעוד רבע שעה." : r.status === 401 ? "הסיסמה לא נכונה" : r.error);
  };
  if (notConfigured) return <Shell><NotConfigured /></Shell>;
  return <Shell><form className="adm-card adm-narrow" onSubmit={submit}>
    <h2>כניסה ליומן</h2>
    <input type="text" name="username" autoComplete="username" value="villa-rish" readOnly hidden />
    <label className="adm-field">סיסמה<input type="password" dir="ltr" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
    {error && <p className="adm-error" role="alert">{error}</p>}
    <button className="adm-btn adm-btn-primary adm-wide" disabled={busy}>{busy ? "נכנסת…" : "כניסה"}</button>
  </form></Shell>;
}

const EMPTY = { bookings: [], customers: [], payments: [], feeds: [], blocks: [], token: "" };

function Dashboard({ onSignOut }) {
  const [data, setData] = useState(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [view, setView] = useState("home");
  const [editing, setEditing] = useState(null);
  const [toast, setToast] = useState("");

  const reload = useCallback(async () => {
    const r = await api("data");
    setLoaded(true);
    if (r.error) {
      setLoadError(r.error);
      return null;
    }
    setLoadError("");
    setData(r.data);
    return r.data;
  }, []);

  const notify = msg => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  useEffect(() => {
    reload().then(d => {
      const stale = d?.feeds.some(f => !f.last_synced || Date.now() - new Date(f.last_synced) > 3600000);
      if (stale) syncAll().then(reload);
    });
  }, [reload]);

  const go = v => {
    setView(v);
    window.scrollTo(0, 0);
  };
  const openBooking = b => setEditing(b);
  const pending = data.bookings.filter(b => b.status === "pending");
  const signOut = onSignOut;

  const header = <header className="adm-header">
    <div className="adm-brand">VILLA RISH<small>יומן הזמנות</small></div>
    <div className="adm-hello">{greeting()},<br /><span>וילה ריש</span></div>
  </header>;

  if (!loaded) return <Shell header={header}><p className="adm-muted adm-center">טוען…</p></Shell>;
  if (loadError === "not_configured") return <Shell header={header}><NotConfigured /></Shell>;
  if (loadError) return <Shell header={header}><div className="adm-card adm-narrow"><h2>לא הצלחתי לטעון את היומן</h2><p className="adm-error">{loadError}</p><p className="adm-muted">אם זו הפעם הראשונה: בדקי ב-MongoDB Atlas שתחת Network Access מופיע 0.0.0.0/0.</p><button className="adm-btn" onClick={reload}>לנסות שוב</button></div></Shell>;

  const props = { data, reload, openBooking, notify };
  return <Shell header={header}>
    {view !== "home" && <button className="adm-back" onClick={() => go("home")}><FiArrowRight /> לדף הבית</button>}
    {view === "home" && <Home {...props} go={go} pending={pending} />}
    {view === "calendar" && <Calendar {...props} />}
    {view === "pending" && <Pending {...props} pending={pending} />}
    {view === "customers" && <Customers {...props} />}
    {view === "reports" && <Reports {...props} />}
    {view === "sync" && <Sync {...props} />}
    {view === "messages" && <Messages {...props} />}
    {editing && <BookingForm {...props} booking={editing} onClose={() => setEditing(null)} />}
    {toast && <div className="adm-toast" role="status">{toast}</div>}
    <nav className="adm-bottom" aria-label="ניווט">
      <button className={view === "home" ? "on" : ""} onClick={() => go("home")}><FiHome /><span>בית</span></button>
      <button onClick={() => openBooking({})}><FiPlus /><span>הזמנה</span></button>
      <button className={view === "calendar" ? "on" : ""} onClick={() => go("calendar")}><FiCalendar /><span>יומן</span></button>
      <button className={view === "reports" ? "on" : ""} onClick={() => go("reports")}><FiBarChart2 /><span>דוחות</span></button>
      <button onClick={signOut}><FiLogOut /><span>התנתקות</span></button>
    </nav>
  </Shell>;
}

function Home({ data, go, pending, openBooking, reload }) {
  const t = today();
  const week = addDays(t, 7);
  const upcoming = data.bookings.filter(b => b.status === "confirmed" && b.check_in >= t && b.check_in <= week);
  const inHouse = data.bookings.filter(b => b.status === "confirmed" && b.property === "villa" && b.check_in < t && b.check_out > t);
  const tiles = [
    ["calendar", "יומן והזמנות", FiCalendar, "t-green"],
    ["pending", "הזמנות בהמתנה", FiClock, "t-mint", pending.length],
    ["customers", "מאגר לקוחות", FiUsers, "t-yellow"],
    ["reports", "תשלומים ודוחות", FiBarChart2, "t-lilac"],
    ["sync", "סנכרון Booking ו-Airbnb", FiRefreshCw, "t-blue"],
    ["messages", "הודעות וואטסאפ", FiMessageSquare, "t-pink"],
  ];
  return <>
    <div className="adm-tiles">
      {tiles.map(([v, label, Icon, cls, badge]) => <button key={v} className={`adm-tile ${cls}`} onClick={() => go(v)}>
        {badge > 0 && <span className="adm-badge">{badge}</span>}
        <Icon /><span>{label}</span>
      </button>)}
      <button className="adm-tile t-peach" onClick={() => openBooking({})}><FiPlus /><span>הזמנה חדשה</span></button>
    </div>
    <Reminders data={data} reload={reload} openBooking={openBooking} go={go} />
    <section className="adm-card">
      <h3>השבוע הקרוב</h3>
      {inHouse.map(b => <BookingRow key={b.id} b={b} data={data} onClick={() => openBooking(b)} label="נמצאים עכשיו" />)}
      {upcoming.length === 0 && inHouse.length === 0 && <p className="adm-muted">אין הגעות ב-7 הימים הקרובים.</p>}
      {upcoming.map(b => <BookingRow key={b.id} b={b} data={data} onClick={() => openBooking(b)} />)}
    </section>
  </>;
}

export function BookingRow({ b, data, onClick, label }) {
  const balance = Number(b.price) - paidFor(data.payments, b.id);
  return <button className="adm-row" onClick={onClick}>
    <span className={`adm-dot s-${b.status}`} />
    <span className="adm-row-main">
      <strong>{guestName(b, data.customers)}</strong>
      <small>{b.service_title || PROPERTIES[b.property]} · {fmtFull(b.check_in)}{b.property === "villa" ? ` · ${nights(b)} לילות` : b.start_time ? ` · ${b.start_time.slice(0, 5)}` : ""} · {SOURCES[b.source] || b.source}{label ? ` · ${label}` : ""}</small>
    </span>
    {b.status !== "cancelled" && balance > 0 && <span className="adm-owe">יתרה {money(balance)}</span>}
  </button>;
}

function Pending({ data, pending, reload, openBooking, notify }) {
  const reject = async b => {
    if (!window.confirm("לדחות את הבקשה?")) return;
    const { error } = await db.update(bookingCol(b), b.id, { status: "cancelled" });
    if (error) return notify(errorText(error));
    await reload();
    notify("הבקשה נדחתה");
  };
  const busy = b => data.bookings.some(o => o.id !== b.id && o.status === "confirmed" && o.property === b.property && overlaps(b.check_in, b.check_out, o.check_in, o.check_out) && (b.property !== "spa" || !b.start_time || !o.start_time || (b.start_time < (o.end_time || "24:00") && o.start_time < (b.end_time || "24:00")))) || data.blocks.some(x => x.property === b.property && overlaps(b.check_in, b.check_out, x.start_date, x.end_date));
  return <section>
    <h2 className="adm-title">הזמנות בהמתנה</h2>
    {pending.length === 0 && <p className="adm-card adm-muted">אין בקשות שמחכות לאישור.</p>}
    {pending.map(b => <article className="adm-card adm-pending" key={b.id}>
      <div className="adm-pending-head"><strong>{guestName(b, data.customers)}</strong><span className="adm-chip">{SOURCES[b.source] || b.source}</span></div>
      <p>{b.service_title || PROPERTIES[b.property]} · {b.property === "spa" ? `${fmtFull(b.check_in)}${b.start_time ? ` · ${b.start_time}` : ""}` : `${fmtFull(b.check_in)} עד ${fmtFull(b.check_out)} · ${nights(b)} לילות`}{b.guests ? ` · ${b.guests} אורחים` : ""}</p>
      {b.notes && <p className="adm-muted adm-clamp" title={b.notes}>{b.notes}</p>}
      {busy(b) && <p className="adm-error">שימי לב: התאריכים האלה כבר תפוסים</p>}
      <div className="adm-actions">
        <button className="adm-btn adm-btn-primary" onClick={() => openBooking({ ...b, status: "confirmed" })}>אישור</button>
        <button className="adm-btn" onClick={() => reject(b)}>דחייה</button>
        {b.phone && <a className="adm-btn" href={`tel:${b.phone}`}><FiPhone /> חיוג</a>}
        {waLink(b.phone) && <a className="adm-btn" href={waLink(b.phone)} target="_blank" rel="noreferrer"><FiMessageCircle /> וואטסאפ</a>}
      </div>
    </article>)}
  </section>;
}
