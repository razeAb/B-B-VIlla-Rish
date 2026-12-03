import React, { useState } from "react";
import { FiRefreshCw, FiTrash2, FiCopy } from "react-icons/fi";
import { api, db, PROPERTIES } from "./lib";

// Ask the server to pull the Booking.com / Airbnb feeds (all, or the given ids) and refresh blocked dates.
export async function syncAll(ids) {
  const r = await api("sync", { method: "POST", body: { ids } });
  return r.data?.results || [];
}

export default function Sync({ data, reload, notify }) {
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ property: "villa", source: "Booking", url: "" });
  const exportUrl = p => `${window.location.origin}/api/ical?property=${p}&token=${data.token}`;

  const run = async () => {
    setBusy(true);
    const r = await syncAll();
    await reload();
    setBusy(false);
    notify(r.length && r.every(x => x.ok) ? "הסנכרון הסתיים" : "חלק מהיומנים לא סונכרנו");
  };
  const add = async e => {
    e.preventDefault();
    if (!/^https:\/\//.test(f.url.trim())) return notify("הקישור צריך להתחיל ב-https://");
    const { data: feed, error } = await db.create("ical_feeds", { property: f.property, source: f.source, url: f.url.trim() });
    if (error) return notify("ההוספה נכשלה");
    setF({ ...f, url: "" });
    setBusy(true);
    await syncAll([feed.id]);
    await reload();
    setBusy(false);
    notify("היומן נוסף וסונכרן");
  };
  const del = async feed => {
    if (!window.confirm(`להסיר את היומן של ${feed.source}? התאריכים שנחסמו ממנו יימחקו מהיומן.`)) return;
    await db.remove("ical_feeds", feed.id);
    await reload();
  };
  const copy = async text => {
    try {
      await navigator.clipboard.writeText(text);
      notify("הקישור הועתק");
    } catch {
      window.prompt("העתיקי את הקישור:", text);
    }
  };

  return <section>
    <h2 className="adm-title">סנכרון Booking ו-Airbnb</h2>

    <div className="adm-card">
      <h3>1. יומנים שנכנסים אליי</h3>
      <p className="adm-muted">התאריכים התפוסים ב-Booking וב-Airbnb נחסמים כאן אוטומטית. הסנכרון רץ בכל פעם שפותחים את היומן (עד פעם בשעה), ואפשר להריץ אותו גם ידנית.</p>
      {data.feeds.map(feed => <div className="adm-row is-static" key={feed.id}>
        <span className={`adm-dot ${feed.last_error ? "s-cancelled" : "s-confirmed"}`} />
        <span className="adm-row-main"><strong>{feed.source} · {PROPERTIES[feed.property]}</strong><small>{feed.last_error ? `שגיאה: ${feed.last_error}` : feed.last_synced ? `סונכרן ${new Date(feed.last_synced).toLocaleString("he-IL", { dateStyle: "short", timeStyle: "short" })} · ${data.blocks.filter(b => b.feed_id === feed.id).length} חסימות` : "עוד לא סונכרן"}</small></span>
        <button className="adm-icon" onClick={() => del(feed)} aria-label={`הסרת ${feed.source}`}><FiTrash2 /></button>
      </div>)}
      {data.feeds.length > 0 && <button className="adm-btn adm-btn-primary" onClick={run} disabled={busy}><FiRefreshCw className={busy ? "spin" : ""} /> {busy ? "מסנכרנת…" : "סנכרון עכשיו"}</button>}
      <form className="adm-group" onSubmit={add}>
        <h4 className="adm-sub">הוספת יומן</h4>
        <div className="adm-two">
          <label className="adm-field">מקור<select value={f.source} onChange={e => setF({ ...f, source: e.target.value })}><option>Booking</option><option>Airbnb</option><option>Weekend</option><option>אחר</option></select></label>
          <label className="adm-field">עבור<select value={f.property} onChange={e => setF({ ...f, property: e.target.value })}>{Object.entries(PROPERTIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        </div>
        <label className="adm-field">קישור iCal (מתחיל ב-https)<input dir="ltr" type="url" required placeholder="https://..." value={f.url} onChange={e => setF({ ...f, url: e.target.value })} /></label>
        <button className="adm-btn" disabled={busy}>הוספה</button>
        <details className="adm-help"><summary>איפה מוצאים את הקישור?</summary>
          <p><strong>Booking:</strong> אקסטרהנט ← תעריפים וזמינות ← סנכרון יומנים ← ייצוא יומן. (אם חברת הניהול מחזיקה את הגישה, אפשר לבקש מהם את קישור הייצוא.)</p>
          <p><strong>Airbnb:</strong> לוח שנה ← זמינות ← סנכרון יומנים ← ייצוא יומן.</p>
        </details>
      </form>
    </div>

    <div className="adm-card">
      <h3>2. היומן שלי שיוצא אליהם</h3>
      <p className="adm-muted">כדי שהזמנות שאת רושמת כאן ייחסמו גם ב-Booking וב-Airbnb, מדביקים את הקישור הזה אצלם בתור "ייבוא יומן". רק תאריכים עוברים, בלי פרטי אורחים. כולל גם שהיות בווילה שהוזמנו באתר הספא.</p>
      {data.token ? [["villa", PROPERTIES.villa]].map(([k, v]) => <div className="adm-copy" key={k}><span>{v}</span><code dir="ltr">{exportUrl(k)}</code><button className="adm-icon" onClick={() => copy(exportUrl(k))} aria-label={`העתקת הקישור של ה${v}`}><FiCopy /></button></div>) : <p className="adm-error">חסר מפתח ייצוא.</p>}
      <p className="adm-muted">שימי לב: זה עובד רק באתר החי (Netlify), לא כשמריצים את האתר על המחשב.</p>
    </div>
  </section>;
}
