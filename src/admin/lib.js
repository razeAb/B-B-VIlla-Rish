const TOKEN_KEY = "villa-rish-admin-token";
const readToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

// Calls the calendar server (netlify/functions/api.js). Always resolves to { data, error, status }.
export async function api(path, { method = "GET", body } = {}) {
  try {
    const token = readToken();
    const res = await fetch(`/api/${path}`, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => null);
    if (res.status === 401 && path !== "login") {
      logout();
      window.location.reload();
    }
    return res.ok ? { data, error: null, status: res.status } : { data: null, error: data?.error || `שגיאה ${res.status}`, status: res.status };
  } catch (e) {
    return { data: null, error: "אין חיבור לשרת", status: 0 };
  }
}
export const hasToken = () => !!readToken();
export async function login(password) {
  const r = await api("login", { method: "POST", body: { password } });
  if (r.data?.token) {
    try {
      localStorage.setItem(TOKEN_KEY, r.data.token);
    } catch {}
  }
  return r;
}
export function logout() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {}
}
export const db = {
  create: (col, row) => api(col, { method: "POST", body: row }),
  update: (col, id, row) => api(`${col}/${id}`, { method: "PATCH", body: row }),
  remove: (col, id) => api(`${col}/${id}`, { method: "DELETE" }),
};

export const PROPERTIES = { villa: "וילה", spa: "ספא" };
export const SOURCES = { direct: "ישיר", phone: "טלפון", whatsapp: "וואטסאפ", website: "אתר הווילה", spa_site: "אתר הספא", booking: "Booking", airbnb: "Airbnb", other: "אחר" };
export const STATUSES = { pending: "ממתינה", confirmed: "מאושרת", cancelled: "בוטלה" };
export const METHODS = { cash: "מזומן", bit: "ביט", transfer: "העברה בנקאית", credit: "אשראי", check: "צ׳ק", online: "אשראי באתר", other: "אחר" };
export const MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
export const WEEKDAYS = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"];

// Dates are kept as "YYYY-MM-DD" strings, in local time.
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const parse = s => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (s, n) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
export const today = () => iso(new Date());
export const nights = b => Math.max(0, Math.round((parse(b.check_out) - parse(b.check_in)) / 86400000));
export const fmtDate = s => (s ? `${parse(s).getDate()}.${parse(s).getMonth() + 1}` : "");
export const fmtFull = s => (s ? parse(s).toLocaleDateString("he-IL", { weekday: "short", day: "numeric", month: "numeric", year: "2-digit" }) : "");
export const money = n => "₪" + Math.round(Number(n) || 0).toLocaleString("he-IL");

// Does booking/block cover this calendar day? Villa: nights (check-out day is free). Spa: its own day.
export const coversDay = (b, day) => (b.check_out > b.check_in ? b.check_in <= day && day < b.check_out : b.check_in === day);
export const overlaps = (aIn, aOut, bIn, bOut) => {
  const ao = aOut > aIn ? aOut : addDays(aIn, 1);
  const bo = bOut > bIn ? bOut : addDays(bIn, 1);
  return aIn < bo && bIn < ao;
};

export const waLink = phone => {
  let p = (phone || "").replace(/\D/g, "");
  if (p.startsWith("0")) p = "972" + p.slice(1);
  return p ? `https://wa.me/${p}` : null;
};

export const paidFor = (payments, bookingId) => payments.filter(p => p.booking_id === bookingId).reduce((s, p) => s + Number(p.amount), 0);

// Spa bookings live in the spa website's database and are saved through their own endpoint.
export const bookingCol = b => (b.origin === "spa" ? "spa_bookings" : "bookings");
export const VILLA_SLUG = "villa-stay";
export const API_ERRORS = { paid_online: "ההזמנה שולמה באשראי באתר הספא. ביטול והחזר כספי עושים מניהול הספא באתר הספא.", taken: "השעה הזאת כבר תפוסה", name_phone_required: "בהזמנת ספא חובה למלא שם וטלפון" };
export const errorText = e => API_ERRORS[e] || e;
const phoneKey = p => (p || "").replace(/\D/g, "").slice(-9);
// Bookings made on the spa website have no customer card, so match them by phone number too.
export const isCustomersBooking = (c, b) => b.customer_id === c.id || (!b.customer_id && phoneKey(c.phone).length === 9 && phoneKey(c.phone) === phoneKey(b.phone));
export const timePlus = (hhmm, min) => {
  if (!hhmm) return "";
  const [h, m] = hhmm.split(":").map(Number);
  const t = (h * 60 + m + Number(min || 0)) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};
export const guestName = (b, customers) => customers.find(c => c.id === b.customer_id)?.name || b.guest_name || "ללא שם";
