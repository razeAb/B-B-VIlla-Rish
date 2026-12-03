import React, { useState } from "react";
import { FiSearch, FiPhone, FiMessageCircle, FiPlus } from "react-icons/fi";
import { db, money, waLink, isCustomersBooking } from "./lib";
import { BookingRow } from "./AdminApp";

export default function Customers({ data, reload, openBooking, notify }) {
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState(null);
  const stats = c => {
    const bks = data.bookings.filter(b => isCustomersBooking(c, b) && b.status !== "cancelled");
    return { count: bks.length, total: bks.reduce((s, b) => s + Number(b.price), 0) };
  };
  const query = q.trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  const list = data.customers.filter(c => !query || c.name.toLowerCase().includes(query) || (digits && (c.phone || "").replace(/\D/g, "").includes(digits)) || (c.email || "").toLowerCase().includes(query));

  const add = async () => {
    const name = window.prompt("שם הלקוח החדש:");
    if (!name?.trim()) return;
    const { data: c, error } = await db.create("customers", { name: name.trim() });
    if (error) return notify("ההוספה נכשלה");
    await reload();
    setOpenId(c.id);
  };

  const open = data.customers.find(c => c.id === openId);
  if (open) return <CustomerDetail c={open} data={data} reload={reload} notify={notify} openBooking={openBooking} back={() => setOpenId(null)} />;

  return <section>
    <div className="adm-day-head"><h2 className="adm-title">מאגר לקוחות <small>({data.customers.length})</small></h2><button className="adm-btn adm-btn-primary" onClick={add}><FiPlus /> לקוח</button></div>
    <label className="adm-search"><FiSearch /><input placeholder="חיפוש לפי שם, טלפון או אימייל" value={q} onChange={e => setQ(e.target.value)} aria-label="חיפוש לקוח" /></label>
    <div className="adm-card adm-list">
      {list.length === 0 && <p className="adm-muted">לא נמצאו לקוחות.</p>}
      {list.map(c => {
        const s = stats(c);
        return <button className="adm-row" key={c.id} onClick={() => setOpenId(c.id)}>
          <span className="adm-avatar">{c.name.trim()[0]}</span>
          <span className="adm-row-main"><strong>{c.name}</strong><small dir="ltr" className="adm-ltr">{c.phone || ""}</small></span>
          <span className="adm-row-end"><strong>{s.count}</strong> הזמנות<small>{money(s.total)}</small></span>
        </button>;
      })}
    </div>
  </section>;
}

function CustomerDetail({ c, data, reload, notify, openBooking, back }) {
  const [f, setF] = useState({ name: c.name, phone: c.phone || "", email: c.email || "", notes: c.notes || "" });
  const bookings = data.bookings.filter(b => isCustomersBooking(c, b)).sort((a, b) => (a.check_in < b.check_in ? 1 : -1));
  const save = async e => {
    e.preventDefault();
    const { error } = await db.update("customers", c.id, { name: f.name.trim(), phone: f.phone.trim() || null, email: f.email.trim() || null, notes: f.notes.trim() || null });
    if (error) return notify("השמירה נכשלה");
    await reload();
    notify("הלקוח עודכן");
  };
  const remove = async () => {
    if (!window.confirm(`למחוק את ${c.name}? ההזמנות שנרשמו יישארו ביומן.`)) return;
    await db.remove("customers", c.id);
    await reload();
    back();
  };
  return <section>
    <button className="adm-link" onClick={back}>כל הלקוחות</button>
    <form className="adm-card" onSubmit={save}>
      <h2>{c.name}</h2>
      <div className="adm-actions">
        {c.phone && <a className="adm-btn" href={`tel:${c.phone}`}><FiPhone /> חיוג</a>}
        {waLink(c.phone) && <a className="adm-btn" href={waLink(c.phone)} target="_blank" rel="noreferrer"><FiMessageCircle /> וואטסאפ</a>}
        <button type="button" className="adm-btn" onClick={() => openBooking({ customer_id: c.id, guest_name: c.name, phone: c.phone })}><FiPlus /> הזמנה ללקוח</button>
      </div>
      <label className="adm-field">שם<input required value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
      <div className="adm-two">
        <label className="adm-field">טלפון<input type="tel" dir="ltr" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></label>
        <label className="adm-field">אימייל<input type="email" dir="ltr" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></label>
      </div>
      <label className="adm-field">הערות<textarea rows="2" value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} /></label>
      <div className="adm-actions"><button className="adm-btn adm-btn-primary">שמירה</button><button type="button" className="adm-btn adm-danger" onClick={remove}>מחיקת לקוח</button></div>
    </form>
    <div className="adm-card">
      <h3>הזמנות ({bookings.length})</h3>
      {bookings.length === 0 && <p className="adm-muted">עוד אין הזמנות.</p>}
      {bookings.map(b => <BookingRow key={b.id} b={b} data={data} onClick={() => openBooking(b)} />)}
    </div>
  </section>;
}
