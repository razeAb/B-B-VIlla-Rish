import React, { useState } from "react";
import { FiChevronRight, FiChevronLeft, FiPlus } from "react-icons/fi";
import { PROPERTIES, MONTHS, WEEKDAYS, iso, today, coversDay, fmtFull, guestName } from "./lib";
import { BookingRow } from "./AdminApp";

export default function Calendar({ data, openBooking }) {
  const now = new Date();
  const [month, setMonth] = useState(new Date(now.getFullYear(), now.getMonth(), 1));
  const [property, setProperty] = useState("villa");
  const [day, setDay] = useState(today());

  const shift = n => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  const first = iso(month);
  const last = iso(new Date(month.getFullYear(), month.getMonth() + 1, 0));
  const cells = [];
  for (let i = 0; i < month.getDay(); i++) cells.push(null);
  for (let d = 1; d <= new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate(); d++) cells.push(iso(new Date(month.getFullYear(), month.getMonth(), d)));

  const bookings = data.bookings.filter(b => b.property === property && b.status !== "cancelled");
  const blocks = data.blocks.filter(b => b.property === property);
  const feedSource = id => data.feeds.find(f => f.id === id)?.source || "חיצוני";
  const itemsOn = d => ({ bks: bookings.filter(b => coversDay(b, d)), blk: blocks.filter(b => coversDay({ check_in: b.start_date, check_out: b.end_date }, d)) });
  const t = today();
  const monthList = bookings.filter(b => b.check_in <= last && (b.check_out > first || b.check_in >= first));
  const sel = itemsOn(day);

  return <section>
    <div className="adm-seg" role="tablist">{Object.entries(PROPERTIES).map(([k, v]) => <button key={k} role="tab" aria-selected={property === k} className={property === k ? "on" : ""} onClick={() => setProperty(k)}>{v}</button>)}</div>
    <div className="adm-card adm-cal">
      <div className="adm-cal-head">
        <button onClick={() => shift(-1)} aria-label="חודש קודם"><FiChevronRight /></button>
        <h2>{MONTHS[month.getMonth()]} {month.getFullYear()}</h2>
        <button onClick={() => shift(1)} aria-label="חודש הבא"><FiChevronLeft /></button>
      </div>
      <div className="adm-cal-grid">
        {WEEKDAYS.map(w => <div key={w} className="adm-cal-wd">{w}</div>)}
        {cells.map((d, i) => {
          if (!d) return <div key={"e" + i} />;
          const { bks, blk } = itemsOn(d);
          const b = bks[0];
          const cls = b ? (b.status === "pending" ? "c-pending" : "c-booked") : blk.length ? "c-blocked" : "";
          const starts = bks.find(x => x.check_in === d);
          return <button key={d} className={`adm-cal-day ${cls} ${d === t ? "is-today" : ""} ${d === day ? "is-sel" : ""}`} onClick={() => setDay(d)} aria-label={fmtFull(d)}>
            <span className="n">{Number(d.slice(8))}</span>
            {property === "spa" && bks.length > 0 ? <span className="lbl">{bks.length} טיפולים</span> : starts ? <span className="lbl">{guestName(starts, data.customers).split(" ")[0]}</span> : !b && blk[0] && blk[0].start_date === d ? <span className="lbl">{feedSource(blk[0].feed_id)}</span> : null}
          </button>;
        })}
      </div>
      <div className="adm-legend"><span><i className="c-booked" />מאושרת</span><span><i className="c-pending" />ממתינה</span><span><i className="c-blocked" />Booking / Airbnb</span></div>
    </div>

    <div className="adm-card">
      <div className="adm-day-head"><h3>{fmtFull(day)}</h3><button className="adm-btn adm-btn-primary" onClick={() => openBooking({ property, check_in: day })}><FiPlus /> הזמנה ביום הזה</button></div>
      {sel.bks.length === 0 && sel.blk.length === 0 && <p className="adm-muted">פנוי</p>}
      {sel.bks.map(b => <BookingRow key={b.id} b={b} data={data} onClick={() => openBooking(b)} />)}
      {sel.blk.map(x => <div key={x.id} className="adm-row is-static"><span className="adm-dot s-blocked" /><span className="adm-row-main"><strong>תפוס ב-{feedSource(x.feed_id)}</strong><small>{fmtFull(x.start_date)} עד {fmtFull(x.end_date)}{x.summary ? ` · ${x.summary}` : ""}</small></span></div>)}
    </div>

    <div className="adm-card">
      <h3>כל ההזמנות ב{MONTHS[month.getMonth()]}</h3>
      {monthList.length === 0 && <p className="adm-muted">אין הזמנות בחודש הזה.</p>}
      {monthList.map(b => <BookingRow key={b.id} b={b} data={data} onClick={() => openBooking(b)} />)}
    </div>
  </section>;
}
