import React, { useEffect, useRef, useState } from "react";
import { FiX, FiTrash2, FiPhone, FiMessageCircle } from "react-icons/fi";
import { BookingMessages, villaRules, villaRulesReady } from "./Messages";
import { db, PROPERTIES, SOURCES, STATUSES, METHODS, today, addDays, nights, money, overlaps, waLink, fmtFull, bookingCol, errorText, timePlus, VILLA_SLUG } from "./lib";

export default function BookingForm({ booking, data, reload, notify, onClose }) {
  const isNew = !booking.id;
  const fromSpaSite = booking.origin === "spa";
  const spaServices = (data.services || []).filter(s => s.slug !== VILLA_SLUG && (s.active || s.id === booking.service_id));
  const existingCustomer = data.customers.find(c => c.id === booking.customer_id);
  // New villa bookings start with the villa rules in the notes (editable per booking).
  const rules = villaRulesReady(data) ? villaRules(data).trim() : "";
  const startsAsVilla = (booking.property || "villa") === "villa";
  const [f, setF] = useState({
    property: booking.property || "villa",
    customer_id: booking.customer_id || null,
    guest_name: existingCustomer?.name || booking.guest_name || "",
    phone: existingCustomer?.phone || booking.phone || "",
    email: existingCustomer?.email || "",
    check_in: booking.check_in || today(),
    check_out: booking.check_out || addDays(booking.check_in || today(), 1),
    start_time: booking.start_time?.slice(0, 5) || "",
    end_time: booking.end_time?.slice(0, 5) || "",
    guests: booking.guests || "",
    price: booking.price ?? "",
    source: booking.source || "direct",
    status: booking.status || "confirmed",
    notes: booking.notes || (isNew && startsAsVilla ? rules : ""),
    service_id: booking.service_id || spaServices[0]?.id || "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialog = useRef(null);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const set = (k, v) => setF(p => ({ ...p, [k]: v }));
  // The rules belong to villa bookings: add them when switching to the villa, drop them (if untouched) when switching to the spa.
  const switchProperty = k => setF(p => ({ ...p, property: k, notes: k === "villa" ? (p.notes.trim() ? p.notes : rules) : p.notes === rules ? "" : p.notes }));
  const isSpa = f.property === "spa";
  // Spa bookings (and villa stays sold on the spa website) are kept in the spa site's database.
  const inSpaDb = fromSpaSite || (isNew && isSpa);
  const service = (data.services || []).find(s => s.id === f.service_id);
  const isVillaStay = fromSpaSite && !isSpa;
  const paidOnline = !!booking.paid_online;
  // Packages block the spa for one 3-hour window (service.block), even when they also include the suite.
  const endTime = inSpaDb && isSpa ? timePlus(f.start_time, service?.block ?? service?.duration) : f.end_time;
  const checkOut = isSpa ? f.check_in : f.check_out;

  const q = f.guest_name.trim().toLowerCase();
  const digits = f.phone.replace(/\D/g, "");
  const suggestions = f.customer_id || (q.length < 2 && digits.length < 4) ? [] : data.customers.filter(c => (q.length >= 2 && c.name.toLowerCase().includes(q)) || (digits.length >= 4 && (c.phone || "").replace(/\D/g, "").includes(digits))).slice(0, 4);
  const pick = c => setF(p => ({ ...p, customer_id: c.id, guest_name: c.name, phone: c.phone || "", email: c.email || "" }));

  const conflicts = f.status === "cancelled" ? [] : [
    ...data.bookings.filter(b => b.id !== booking.id && b.status === "confirmed" && b.property === f.property && overlaps(f.check_in, checkOut, b.check_in, b.check_out) && (!isSpa || !f.start_time || !b.start_time || (f.start_time < (b.end_time || "24:00") && b.start_time < (endTime || "24:00")))),
    ...data.blocks.filter(x => x.property === f.property && overlaps(f.check_in, checkOut, x.start_date, x.end_date)),
  ];

  const payments = isNew ? [] : data.payments.filter(p => p.booking_id === booking.id);
  const paid = payments.reduce((s, p) => s + Number(p.amount), 0);

  const save = async e => {
    e.preventDefault();
    if (!isSpa && !isVillaStay && f.check_out <= f.check_in) return setError("תאריך העזיבה חייב להיות אחרי תאריך ההגעה");
    if (inSpaDb && (!f.guest_name.trim() || !f.phone.trim())) return setError(errorText("name_phone_required"));
    if (inSpaDb && isSpa && (!f.service_id || !f.start_time)) return setError("בחרי טיפול ושעת התחלה");
    const force = conflicts.length > 0;
    if (force && !window.confirm("התאריכים האלה כבר תפוסים. לשמור בכל זאת?")) return;
    setBusy(true);
    setError("");
    let customerId = f.customer_id;
    const name = f.guest_name.trim();
    if (!customerId && name) {
      const { data: c, error } = await db.create("customers", { name, phone: f.phone.trim() || null, email: f.email.trim() || null });
      if (error) {
        setBusy(false);
        return setError("שמירת הלקוח נכשלה: " + error);
      }
      customerId = c.id;
    } else if (customerId && (f.email.trim() || f.phone.trim())) {
      await db.update("customers", customerId, { phone: f.phone.trim() || null, email: f.email.trim() || null });
    }
    const row = {
      property: f.property,
      customer_id: customerId,
      guest_name: name || null,
      phone: f.phone.trim() || null,
      check_in: f.check_in,
      check_out: checkOut,
      start_time: isSpa && f.start_time ? f.start_time : null,
      end_time: isSpa && f.end_time ? f.end_time : null,
      guests: f.guests ? Number(f.guests) : null,
      price: Number(f.price) || 0,
      source: f.source,
      status: f.status,
      notes: f.notes.trim() || null,
    };
    const spaRow = { customer_id: customerId, guest_name: name, phone: f.phone.trim(), email: f.email.trim(), check_in: f.check_in, price: Number(f.price) || 0, status: f.status, notes: f.notes.trim(), force, ...(isSpa ? { service_id: f.service_id, start_time: f.start_time } : {}), ...(paidOnline ? {} : { source: f.source }) };
    const col = inSpaDb ? "spa_bookings" : "bookings";
    const body = inSpaDb ? spaRow : row;
    const { error } = isNew ? await db.create(col, body) : await db.update(col, booking.id, body);
    setBusy(false);
    if (error) return setError("השמירה נכשלה: " + errorText(error));
    await reload();
    notify(isNew ? "ההזמנה נשמרה" : "ההזמנה עודכנה");
    onClose();
  };

  const remove = async () => {
    if (!window.confirm("למחוק את ההזמנה לגמרי? אפשר במקום זה לשנות סטטוס ל'בוטלה'.")) return;
    const { error } = await db.remove(bookingCol(booking), booking.id);
    if (error) return setError(errorText(error));
    await reload();
    notify("ההזמנה נמחקה");
    onClose();
  };

  return <dialog ref={dialog} className="adm-dialog" onClose={onClose} onCancel={onClose} dir="rtl">
    <form onSubmit={save}>
      <div className="adm-dialog-head"><h2>{isNew ? "הזמנה חדשה" : "עריכת הזמנה"}</h2><button type="button" className="adm-icon" onClick={onClose} aria-label="סגירה"><FiX /></button></div>

      {isNew ? <div className="adm-seg">{Object.entries(PROPERTIES).map(([k, v]) => <button type="button" key={k} className={f.property === k ? "on" : ""} onClick={() => switchProperty(k)}>{v}</button>)}</div>
        : <p className="adm-chip-line"><span className="adm-chip">{booking.service_title || PROPERTIES[f.property]}</span>{fromSpaSite && <span className="adm-muted">{paidOnline ? "הוזמן ושולם באתר הספא" : "מסונכרן עם אתר הספא"}</span>}</p>}

      <fieldset className="adm-group"><legend>אורח</legend>
        <label className="adm-field">שם<input value={f.guest_name} onChange={e => setF(p => ({ ...p, guest_name: e.target.value, customer_id: p.customer_id && e.target.value !== p.guest_name ? null : p.customer_id }))} autoComplete="off" /></label>
        {f.customer_id && <p className="adm-chip-line"><span className="adm-chip">לקוח קיים</span><button type="button" className="adm-link" onClick={() => set("customer_id", null)}>לקוח אחר</button></p>}
        {suggestions.length > 0 && <div className="adm-suggest"><small>לקוחות קיימים:</small>{suggestions.map(c => <button type="button" key={c.id} onClick={() => pick(c)}>{c.name}{c.phone ? ` · ${c.phone}` : ""}</button>)}</div>}
        <div className="adm-two">
          <label className="adm-field">טלפון<input type="tel" dir="ltr" value={f.phone} onChange={e => set("phone", e.target.value)} /></label>
          <label className="adm-field">אימייל<input type="email" dir="ltr" value={f.email} onChange={e => set("email", e.target.value)} /></label>
        </div>
        {!isNew && f.phone && <div className="adm-actions"><a className="adm-btn" href={`tel:${f.phone}`}><FiPhone /> חיוג</a>{waLink(f.phone) && <a className="adm-btn" href={waLink(f.phone)} target="_blank" rel="noreferrer"><FiMessageCircle /> וואטסאפ</a>}</div>}
      </fieldset>

      <fieldset className="adm-group"><legend>מתי</legend>
        {isSpa && inSpaDb ? <>
          <label className="adm-field">טיפול<select required value={f.service_id} onChange={e => { const svc = spaServices.find(x => x.id === e.target.value); setF(p => ({ ...p, service_id: e.target.value, price: isNew && svc ? svc.price : p.price })); }}>{spaServices.map(x => <option key={x.id} value={x.id}>{x.title} ({x.duration >= 120 ? `${Math.round(x.duration / 60)} שעות` : `${x.duration} דק׳`})</option>)}</select></label>
          <div className="adm-two">
            <label className="adm-field">תאריך<input type="date" required value={f.check_in} onChange={e => set("check_in", e.target.value)} /></label>
            <label className="adm-field">שעת התחלה<input type="time" required value={f.start_time} onChange={e => set("start_time", e.target.value)} /></label>
          </div>
          {f.start_time && service && <p className="adm-muted">מסתיים ב-{endTime}{(service.block ?? service.duration) >= 1440 ? " (למחרת)" : ""} · השעה נחסמת גם באתר הספא{service.block && service.block < service.duration ? " · הסוויטה לא נחסמת אוטומטית" : ""}</p>}
        </> : isSpa ? <>
          <label className="adm-field">תאריך<input type="date" required value={f.check_in} onChange={e => set("check_in", e.target.value)} /></label>
          <div className="adm-two">
            <label className="adm-field">משעה<input type="time" value={f.start_time} onChange={e => set("start_time", e.target.value)} /></label>
            <label className="adm-field">עד שעה<input type="time" value={f.end_time} onChange={e => set("end_time", e.target.value)} /></label>
          </div>
        </> : isVillaStay ? <>
          <label className="adm-field">הגעה<input type="date" required value={f.check_in} onChange={e => set("check_in", e.target.value)} /></label>
          <p className="adm-muted">שהייה מאתר הספא · עזיבה {fmtFull(addDays(f.check_in, nights(booking) || 1))}</p>
        </> : <div className="adm-two">
          <label className="adm-field">הגעה<input type="date" required value={f.check_in} onChange={e => { const v = e.target.value; setF(p => ({ ...p, check_in: v, check_out: p.check_out <= v ? addDays(v, 1) : p.check_out })); }} /></label>
          <label className="adm-field">עזיבה<input type="date" required min={addDays(f.check_in, 1)} value={f.check_out} onChange={e => set("check_out", e.target.value)} /></label>
        </div>}
        {!isSpa && !isVillaStay && f.check_out > f.check_in && <p className="adm-muted">{nights({ check_in: f.check_in, check_out: f.check_out })} לילות</p>}
        {conflicts.length > 0 && <p className="adm-error">תפוס: {conflicts.map(c => c.start_date ? `חסימה מ-${data.feeds.find(x => x.id === c.feed_id)?.source || "יומן חיצוני"} (${fmtFull(c.start_date)})` : `${c.guest_name || "הזמנה"} (${fmtFull(c.check_in)})`).join(", ")}</p>}
      </fieldset>

      <fieldset className="adm-group"><legend>פרטים</legend>
        <div className="adm-two">
          {!inSpaDb && <label className="adm-field">{isSpa ? "משתתפים" : "אורחים"}<input type="number" min="1" inputMode="numeric" value={f.guests} onChange={e => set("guests", e.target.value)} /></label>}
          <label className="adm-field">מחיר (₪)<input type="number" min="0" inputMode="decimal" value={f.price} onChange={e => set("price", e.target.value)} /></label>
        </div>
        <div className="adm-two">
          {paidOnline ? <label className="adm-field">מקור<input readOnly value={SOURCES.spa_site} /></label> : <label className="adm-field">מקור<select value={f.source} onChange={e => set("source", e.target.value)}>{Object.entries(SOURCES).filter(([k]) => k !== "spa_site").map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>}
          <label className="adm-field">סטטוס<select value={f.status} onChange={e => set("status", e.target.value)}>{Object.entries(STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        </div>
        <label className="adm-field">הערות<textarea rows={f.notes.split("\n").length > 2 ? 6 : 2} value={f.notes} onChange={e => set("notes", e.target.value)} /></label>
        {isNew && f.property === "villa" && !rules && <p className="adm-muted">כדי שתקנון הווילה ייכנס כאן אוטומטית, השלימי אותו במסך "הודעות וואטסאפ".</p>}
      </fieldset>

      {paidOnline && <p className="adm-muted">שולם באשראי באתר הספא. לביטול עם החזר כספי, בטלי מניהול הספא באתר הספא.</p>}
      {error && <p className="adm-error" role="alert">{error}</p>}
      <div className="adm-actions adm-sticky">
        <button className="adm-btn adm-btn-primary" disabled={busy}>{busy ? "שומרת…" : "שמירה"}</button>
        <button type="button" className="adm-btn" onClick={onClose}>ביטול</button>
        {!isNew && !paidOnline && <button type="button" className="adm-btn adm-danger" onClick={remove}><FiTrash2 /> מחיקה</button>}
      </div>
    </form>

    <BookingMessages booking={booking} data={data} reload={reload} />
    {!isNew && <Payments booking={booking} payments={payments} paid={paid} price={Number(f.price) || 0} reload={reload} notify={notify} />}
  </dialog>;
}

function Payments({ booking, payments, paid, price, reload, notify }) {
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("bit");
  const [date, setDate] = useState(today());
  const add = async e => {
    e.preventDefault();
    if (!Number(amount)) return;
    const { error } = await db.create("payments", { booking_id: booking.id, amount: Number(amount), method, paid_on: date });
    if (error) return notify("שמירת התשלום נכשלה");
    setAmount("");
    await reload();
    notify("התשלום נרשם");
  };
  const del = async id => {
    if (!window.confirm("למחוק את התשלום?")) return;
    await db.remove("payments", id);
    await reload();
  };
  const balance = price - paid;
  return <form className="adm-group adm-pay" onSubmit={add}>
    <h3>תשלומים</h3>
    <div className="adm-pay-sum"><span>מחיר <strong>{money(price)}</strong></span><span>שולם <strong>{money(paid)}</strong></span><span className={balance > 0 ? "owe" : "ok"}>יתרה <strong>{money(balance)}</strong></span></div>
    {payments.map(p => <div className="adm-pay-row" key={p.id}><span>{fmtFull(p.paid_on)}</span><span>{METHODS[p.method] || p.method}</span><strong>{money(p.amount)}</strong>{p.readonly ? <span /> : <button type="button" className="adm-icon" onClick={() => del(p.id)} aria-label="מחיקת תשלום"><FiTrash2 /></button>}</div>)}
    <div className="adm-pay-add">
      <input type="number" min="0" inputMode="decimal" placeholder="סכום" aria-label="סכום" value={amount} onChange={e => setAmount(e.target.value)} />
      <select value={method} onChange={e => setMethod(e.target.value)} aria-label="אמצעי תשלום">{Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      <input type="date" value={date} onChange={e => setDate(e.target.value)} aria-label="תאריך תשלום" />
      <button className="adm-btn">הוספה</button>
    </div>
  </form>;
}
