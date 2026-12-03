// Minimal iCal helpers for Booking.com / Airbnb calendar sync.
const addDays = (s, n) => {
  const d = new Date(s + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// Parse VEVENTs into {uid, start, end, summary}, dates as "YYYY-MM-DD".
function parseIcal(text) {
  const lines = text.replace(/\r?\n[ \t]/g, "").split(/\r?\n/);
  const events = [];
  let cur = null;
  const toDate = v => {
    const m = v.match(/(\d{4})(\d{2})(\d{2})/);
    return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
  };
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") cur = {};
    else if (line === "END:VEVENT") {
      if (cur && cur.start) events.push({ ...cur, end: cur.end && cur.end > cur.start ? cur.end : addDays(cur.start, 1) });
      cur = null;
    } else if (cur) {
      const i = line.indexOf(":");
      if (i < 0) continue;
      const key = line.slice(0, i).split(";")[0];
      const val = line.slice(i + 1);
      if (key === "DTSTART") cur.start = toDate(val);
      else if (key === "DTEND") cur.end = toDate(val);
      else if (key === "SUMMARY") cur.summary = val.replace(/\\,/g, ",").slice(0, 200);
      else if (key === "UID") cur.uid = val.slice(0, 300);
    }
  }
  return events;
}

function buildIcal(bookings) {
  const ymd = d => d.replace(/-/g, "");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const events = bookings.map(b => ["BEGIN:VEVENT", `UID:${b._id}@villarish`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymd(b.check_in)}`, `DTEND;VALUE=DATE:${ymd(b.check_out > b.check_in ? b.check_out : addDays(b.check_in, 1))}`, "SUMMARY:Villa Rish - booked", "END:VEVENT"].join("\r\n"));
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Villa Rish//Calendar//HE", "CALSCALE:GREGORIAN", ...events, "END:VCALENDAR", ""].join("\r\n");
}

module.exports = { parseIcal, buildIcal, addDays };
