import React, { useState } from "react";
import { FiChevronRight, FiChevronLeft } from "react-icons/fi";
import { PROPERTIES, SOURCES, MONTHS, METHODS, iso, nights, money, paidFor, fmtFull } from "./lib";
import { BookingRow } from "./AdminApp";

export default function Reports({ data, openBooking }) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [m, setM] = useState(now.getMonth());
  const confirmed = data.bookings.filter(b => b.status === "confirmed");
  const inMonth = (s, y, mm) => s && s.slice(0, 7) === iso(new Date(y, mm, 1)).slice(0, 7);

  const monthBookings = confirmed.filter(b => inMonth(b.check_in, year, m));
  const monthPayments = data.payments.filter(p => inMonth(p.paid_on, year, m));
  const daysInMonth = new Date(year, m + 1, 0).getDate();

  const byProperty = Object.keys(PROPERTIES).map(k => {
    const bks = monthBookings.filter(b => b.property === k);
    return { k, count: bks.length, nights: bks.reduce((s, b) => s + nights(b), 0), revenue: bks.reduce((s, b) => s + Number(b.price), 0) };
  });
  let occupied = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const day = iso(new Date(year, m, d));
    if (confirmed.some(b => b.property === "villa" && b.check_in <= day && day < b.check_out)) occupied++;
  }
  const totalRevenue =byProperty.reduce((s, p) => s + p.revenue, 0);
  const received = monthPayments.reduce((s, p) => s + Number(p.amount), 0);
  const bySource = Object.entries(monthBookings.reduce((acc, b) => ({ ...acc, [b.source]: (acc[b.source] || 0) + Number(b.price) }), {})).sort((a, b) => b[1] - a[1]);
  const byMethod = Object.entries(monthPayments.reduce((acc, p) => ({ ...acc, [p.method || "other"]: (acc[p.method || "other"] || 0) + Number(p.amount) }), {})).sort((a, b) => b[1] - a[1]);

  const yearRows = MONTHS.map((name, i) => ({ name, i, revenue: confirmed.filter(b => inMonth(b.check_in, year, i)).reduce((s, b) => s + Number(b.price), 0), received: data.payments.filter(p => inMonth(p.paid_on, year, i)).reduce((s, p) => s + Number(p.amount), 0) }));
  const maxYear = Math.max(1, ...yearRows.map(r => Math.max(r.revenue, r.received)));
  const yearTotal = yearRows.reduce((s, r) => s + r.revenue, 0);

  const owing = confirmed.map(b => ({ b, balance: Number(b.price) - paidFor(data.payments, b.id) })).filter(x => x.balance > 0).sort((a, b) => (a.b.check_in < b.b.check_in ? -1 : 1));
  const owingTotal = owing.reduce((s, x) => s + x.balance, 0);

  const shift = n => {
    const d = new Date(year, m + n, 1);
    setYear(d.getFullYear());
    setM(d.getMonth());
  };

  return <section>
    <div className="adm-card adm-cal-head adm-month-pick">
      <button onClick={() => shift(-1)} aria-label="חודש קודם"><FiChevronRight /></button>
      <h2>{MONTHS[m]} {year}</h2>
      <button onClick={() => shift(1)} aria-label="חודש הבא"><FiChevronLeft /></button>
    </div>

    <div className="adm-stats">
      <div className="adm-stat"><small>הכנסות מהזמנות</small><strong>{money(totalRevenue)}</strong><span>{monthBookings.length} הזמנות שמתחילות החודש</span></div>
      <div className="adm-stat"><small>כסף שהתקבל</small><strong>{money(received)}</strong><span>{monthPayments.length} תשלומים</span></div>
      {byProperty.map(p => <div className="adm-stat" key={p.k}><small>{PROPERTIES[p.k]}</small><strong>{money(p.revenue)}</strong><span>{p.count} הזמנות{p.k === "villa" ? ` · ${p.nights} לילות · תפוסה ${Math.round((occupied / daysInMonth) * 100)}%` : ""}</span></div>)}
    </div>

    {(bySource.length > 0 || byMethod.length > 0) && <div className="adm-two adm-two-cards">
      {bySource.length > 0 && <div className="adm-card"><h3>לפי מקור</h3>{bySource.map(([k, v]) => <div className="adm-kv" key={k}><span>{SOURCES[k] || k}</span><strong>{money(v)}</strong></div>)}</div>}
      {byMethod.length > 0 && <div className="adm-card"><h3>לפי אמצעי תשלום</h3>{byMethod.map(([k, v]) => <div className="adm-kv" key={k}><span>{METHODS[k] || k}</span><strong>{money(v)}</strong></div>)}</div>}
    </div>}

    <div className="adm-card">
      <div className="adm-day-head"><h3>שנת {year}</h3><span className="adm-muted">סה״כ {money(yearTotal)}</span></div>
      <div className="adm-bars" role="table" aria-label={`הכנסות לפי חודש ב-${year}`}>
        {yearRows.map(r => <button role="row" key={r.i} className={`adm-bar-row ${r.i === m ? "on" : ""}`} onClick={() => setM(r.i)}>
          <span role="cell" className="adm-bar-label">{r.name}</span>
          <span role="cell" className="adm-bar-track"><i style={{ width: `${(r.revenue / maxYear) * 100}%` }} /><b style={{ width: `${(r.received / maxYear) * 100}%` }} /></span>
          <span role="cell" className="adm-bar-val">{r.revenue ? money(r.revenue) : "–"}</span>
        </button>)}
      </div>
      <div className="adm-legend"><span><i className="c-booked" />הכנסות מהזמנות</span><span><i className="c-paid" />התקבל בפועל</span></div>
    </div>

    <div className="adm-card">
      <div className="adm-day-head"><h3>יתרות פתוחות</h3><strong className="adm-owe">{money(owingTotal)}</strong></div>
      {owing.length === 0 && <p className="adm-muted">כל ההזמנות המאושרות שולמו במלואן.</p>}
      {owing.map(({ b }) => <BookingRow key={b.id} b={b} data={data} onClick={() => openBooking(b)} />)}
    </div>

    {monthPayments.length > 0 && <div className="adm-card">
      <h3>תשלומים ב{MONTHS[m]}</h3>
      {monthPayments.map(p => {
        const b = data.bookings.find(x => x.id === p.booking_id);
        return <div className="adm-pay-row" key={p.id}><span>{fmtFull(p.paid_on)}</span><span>{b ? data.customers.find(c => c.id === b.customer_id)?.name || b.guest_name || "" : ""}</span><span>{METHODS[p.method] || p.method}</span><strong>{money(p.amount)}</strong></div>;
      })}
    </div>}
  </section>;
}
