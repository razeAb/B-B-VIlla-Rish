import React, { useState } from "react";
import { FiMessageCircle, FiCheck, FiRotateCcw } from "react-icons/fi";
import { api, db, waLink, fmtFull, nights, money, paidFor, guestName, today, addDays, PROPERTIES } from "./lib";

// The villa's location, as on the website's map (Yarka).
const WAZE = "https://waze.com/ul?ll=32.960784,35.218707&navigate=yes";
const GMAPS = "https://www.google.com/maps/dir/?api=1&destination=32.960784,35.218707";

// WhatsApp message templates. The owner edits the texts in the "הודעות וואטסאפ" screen; these are the starting texts.
export const TEMPLATES = [
  { kind: "confirm", label: "אישור הזמנה", for: ["villa"], text: "שלום {שם}, תודה שבחרתם בווילה ריש! 🌿\nההזמנה שלכם אושרה:\nהגעה: {הגעה} החל מ-15:00\nעזיבה: {עזיבה} עד 11:00\n{לילות} לילות\nסה״כ: {מחיר}\nנשמח לארח אתכם!" },
  { kind: "arrival", label: "הוראות הגעה", for: ["villa"], text: `שלום {שם}, מחכים לכם ב-{הגעה}! 😊\nכניסה החל מ-15:00.\nכתובת: וילה ריש, ירכא\nניווט בוויז: ${WAZE}\nניווט בגוגל מפות: ${GMAPS}\nחניה: בתוך המתחם של הווילה\nקבלת מפתח / קוד כניסה: [להשלים]\nלכל שאלה אנחנו כאן: 050-629-0202` },
  { kind: "spa_confirm", label: "אישור תור לספא", for: ["spa"], text: "שלום {שם}, התור שלכם בספא ריש נקבע! 🌿\n{טיפול}\n{הגעה} בשעה {שעה}\nסה״כ: {מחיר}\nלשינויים: 050-629-0202" },
  { kind: "spa_reminder", label: "תזכורת לתור", for: ["spa"], text: `שלום {שם}, מזכירים שמחר ({הגעה}) בשעה {שעה} מחכה לכם {טיפול} בספא ריש. נתראה! 🌿\nכתובת: וילה ריש, ירכא · חניה במקום\nניווט בוויז: ${WAZE}` },
  { kind: "payment", label: "תזכורת תשלום", for: ["villa", "spa"], text: "שלום {שם}, תזכורת קטנה לקראת {הגעה}: נשארה יתרה של {יתרה}.\nאפשר לשלם בביט או בהעברה בנקאית. תודה רבה!" },
  { kind: "review", label: "בקשת ביקורת", for: ["villa", "spa"], text: "שלום {שם}, תודה שבחרתם בנו! 🙏\nנשמח מאוד אם תקדישו דקה לכתוב לנו ביקורת: [להשלים: קישור לביקורת בגוגל]\nמקווים לראותכם שוב!" },
];
export const PLACEHOLDERS = ["{שם}", "{הגעה}", "{עזיבה}", "{לילות}", "{שעה}", "{טיפול}", "{מחיר}", "{יתרה}", "{תקנון}"];
const UNFINISHED = "[להשלים";

// The villa rules. The owner edits them on the messages screen; they are copied into the notes of
// every new villa booking (and of website requests) and can be sent with the {תקנון} placeholder.
// Kept with the templates so they are saved and loaded together.
export const VILLA_RULES = {
  kind: "villa_rules",
  label: "תקנון הווילה",
  text: "הנחיות לאורחי וילה ריש\n\nשלום וברוכים הבאים,\n\nאנו מודים לכם על בחירתכם להתארח בווילה ריש. כדי להבטיח שהייה נעימה ובטוחה לכם ולכל האורחים, אנא עיינו בהנחיות הבאות:\n\n כניסה ועזיבה\n*כניסה* החל מהשעה 15:00.\n*עזיבה* עד השעה 11:00.\n\n כללי התנהגות\n*אירוח אורחים חיצוניים*\n אין להזמין אורחים נוספים למתחם הווילה, כולל לחדרים, לבריכה ולגינה.\n*עישון* \nהעישון (כולל נרגילות) אסור בתוך מבנה הווילה. העישון מותר בגינה החיצונית בלבד.\n*בעלי חיים*\n אין להכניס בעלי חיים למתחם הווילה.\n\n בריכה ובטיחות\n*שעות פעילות* הרחצה בבריכה מותרת עד השעה 21:00 בלבד. בשעה זו מתבצע ניקוי הבריכה.\n*השגחה*\n הרחצה בבריכה וההשגחה על ילדים הינן באחריות האורחים/ההורים בלבד.\n*בטיחות* יש לפעול בהתאם לשילוט הבטיחות סביב הבריכה ולהנחיות שניתנו בעת הקבלה.\n שמירה על השקט\n*חשוב ביותר*\n*שכונה שקטה* הווילה ממוקמת בשכונה שקטה.חל איסור מוחלט על רעש לאחר השעה 21:00, כולל דיבור בקול רם, צעקות והתקהלויות רועשות, גם אם המוזיקה הופסקה אנא כבדו את מנוחת השכנים והימנעו מכל סוג של רעש שעלול להפריע.\n*מוזיקה*  \nהשמעת מוזיקה באמצעות רמקולים אסורה בשטח הבריכה. מוזיקה בעוצמה נעימה שאינה מפריעה לשכנים מותרת עד השעה 21:00 בחוץ ועד השעה 22:00 בתוך הווילה.\n\n \nניקיון ואחריות\n*מטבח* ניקיון הכלים במטבח ופינוי האשפה הינם באחריות האורחים.\n*נזקים* כל נזק שייגרם לציוד ולרכוש בווילה יחויב באמצעות פרטי כרטיס האשראי שנמסרו.\n*צניעות*  חל איסור על יציאה מחוץ למתחם הוילה לכביש ללא חולצה. להקפיד על לבוש הולם \n\n מדיניות ביטולים\n*עד 14 יום לפני ההגעה* החזר כספי מלא.\n*בין 7 ל-14 יום לפני ההגעה* החזר של 50% מהתשלום.\n*פחות מ-7 ימים לפני ההגעה, או אי-הגעה* לא יינתן החזר.\nלביטול יש לפנות אלינו בוואטסאפ או בטלפון 050-629-0202.\nאין באמור כדי לגרוע מזכויות הצרכן לפי חוק הגנת הצרכן.\n\nאנו מאחלים לכם שהייה נעימה ומהנה!\n\nצוות וילה ריש 💐",
};
export const villaRules = data => data.templates?.[VILLA_RULES.kind] ?? VILLA_RULES.text;
// Rules are copied into bookings only once nothing is left to fill in.
export const villaRulesReady = data => { const r = villaRules(data).trim(); return Boolean(r) && !r.includes(UNFINISHED); };

const templateText = (data, kind) => data.templates?.[kind] ?? TEMPLATES.find(t => t.kind === kind)?.text ?? "";
export const templatesFor = b => TEMPLATES.filter(t => t.for.includes(b.property));
export const sentAt = (data, b, kind) => (data.messages || []).find(m => m.booking_id === b.id && m.kind === kind)?.sent_on || null;

export function fillTemplate(text, b, data) {
  const values = {
    "{שם}": (guestName(b, data.customers) || "").split(" ")[0],
    "{הגעה}": fmtFull(b.check_in),
    "{עזיבה}": fmtFull(b.check_out),
    "{לילות}": String(nights(b)),
    "{שעה}": b.start_time || "",
    "{טיפול}": b.service_title || PROPERTIES[b.property],
    "{מחיר}": money(b.price),
    "{יתרה}": money(Math.max(0, Number(b.price) - paidFor(data.payments, b.id))),
    "{תקנון}": villaRules(data),
  };
  return Object.entries(values).reduce((s, [k, v]) => s.split(k).join(v), text);
}

const logSent = async (b, kind, reload) => {
  await db.create("messages", { booking_id: b.id, kind, sent_on: today() });
  await reload();
};

// Opens WhatsApp with the filled-in template and remembers that it was sent.
export function WaButton({ b, kind, data, reload, label }) {
  const link = waLink(b.phone);
  if (!link) return null;
  const tpl = TEMPLATES.find(t => t.kind === kind);
  const text = fillTemplate(templateText(data, kind), b, data);
  const sent = sentAt(data, b, kind);
  const click = e => {
    if (text.includes(UNFINISHED) && !window.confirm("בהודעה יש עוד פרטים שלא הושלמו ([להשלים]). אפשר לערוך את התבנית במסך \"הודעות וואטסאפ\".\n\nלפתוח בכל זאת?")) return e.preventDefault();
    logSent(b, kind, reload);
  };
  return <a className={`adm-btn adm-wa ${sent ? "is-sent" : ""}`} href={`${link}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" onClick={click} title={sent ? `נשלח ב-${fmtFull(sent)}` : undefined}>
    {sent ? <FiCheck /> : <FiMessageCircle />} {label || tpl?.label}
  </a>;
}

// For reminders handled another way (a phone call, already paid, etc.).
export function DoneButton({ b, kind, reload }) {
  return <button className="adm-icon" onClick={() => logSent(b, kind, reload)} aria-label="סימון כבוצע" title="סימון כבוצע"><FiCheck /></button>;
}

// Booking dialog section: every message that fits the booking, with a ✓ on the ones already sent.
export function BookingMessages({ booking, data, reload }) {
  if (!booking.id || !waLink(booking.phone) || booking.status === "cancelled") return null;
  return <div className="adm-group">
    <h3>הודעות וואטסאפ</h3>
    <div className="adm-actions">{templatesFor(booking).map(t => <WaButton key={t.kind} b={booking} kind={t.kind} data={data} reload={reload} />)}</div>
    <p className="adm-muted">ההודעה נפתחת בוואטסאפ מוכנה לשליחה. ✓ = כבר נשלחה.</p>
  </div>;
}

// Screen for editing the template texts.
export default function Messages({ data, reload, notify }) {
  const [texts, setTexts] = useState(() => ({ ...Object.fromEntries(TEMPLATES.map(t => [t.kind, templateText(data, t.kind)])), [VILLA_RULES.kind]: villaRules(data) }));
  const [busy, setBusy] = useState(false);
  const save = async e => {
    e.preventDefault();
    setBusy(true);
    const { error } = await api("templates", { method: "PUT", body: texts });
    setBusy(false);
    if (error) return notify("השמירה נכשלה");
    await reload();
    notify("ההודעות נשמרו");
  };
  return <form onSubmit={save}>
    <h2 className="adm-title">הודעות וואטסאפ</h2>
    <p className="adm-card adm-muted">אלה ההודעות שנפתחות בוואטסאפ מכרטיס ההזמנה ומהתזכורות בדף הבית. המילים בסוגריים מסולסלים מתמלאות לבד לפי ההזמנה: {PLACEHOLDERS.join(" ")}. כדאי להשלים את כל מה שמסומן [להשלים].</p>
    {TEMPLATES.map(t => <div className="adm-card" key={t.kind}>
      <div className="adm-day-head"><h3>{t.label} <small className="adm-muted">· {t.for.map(p => PROPERTIES[p]).join(" ו")}</small></h3>
        <button type="button" className="adm-icon" onClick={() => setTexts({ ...texts, [t.kind]: t.text })} aria-label={`החזרת הנוסח המקורי של ${t.label}`} title="החזרת הנוסח המקורי"><FiRotateCcw /></button></div>
      <textarea className="adm-template" rows="7" value={texts[t.kind]} onChange={e => setTexts({ ...texts, [t.kind]: e.target.value })} aria-label={t.label} />
      {texts[t.kind].includes(UNFINISHED) && <p className="adm-error">יש כאן עוד פרטים להשלים</p>}
    </div>)}
    <div className="adm-card">
      <div className="adm-day-head"><h3>{VILLA_RULES.label} <small className="adm-muted">· נכנס להערות של כל הזמנת וילה חדשה</small></h3>
        <button type="button" className="adm-icon" onClick={() => setTexts({ ...texts, [VILLA_RULES.kind]: VILLA_RULES.text })} aria-label="החזרת הנוסח המקורי של התקנון" title="החזרת הנוסח המקורי"><FiRotateCcw /></button></div>
      <textarea className="adm-template" rows="9" value={texts[VILLA_RULES.kind]} onChange={e => setTexts({ ...texts, [VILLA_RULES.kind]: e.target.value })} aria-label={VILLA_RULES.label} />
      {texts[VILLA_RULES.kind].includes(UNFINISHED)
        ? <p className="adm-error">התקנון ייכנס להערות רק אחרי שתשלימי את כל מה שמסומן [להשלים]</p>
        : <p className="adm-muted">נכנס אוטומטית להערות של הזמנת וילה חדשה ושל בקשות מהאתר. אפשר לערוך אותו בכל הזמנה. כדי לשלוח אותו ללקוח, הוסיפי {"{תקנון}"} לאחת ההודעות.</p>}
    </div>
    <div className="adm-actions adm-sticky"><button className="adm-btn adm-btn-primary" disabled={busy}>{busy ? "שומרת…" : "שמירת ההודעות"}</button></div>
  </form>;
}

// ---------- Home screen reminders ----------
export function Reminders({ data, reload, openBooking, go }) {
  const t = today();
  const tomorrow = addDays(t, 1);
  const live = data.bookings.filter(b => b.status === "confirmed");
  const name = b => guestName(b, data.customers);
  const items = [];
  const add = (key, tone, text, sub, actions, b) => items.push({ key, tone, text, sub, actions, b });
  const wa = (b, kind) => <WaButton b={b} kind={kind} data={data} reload={reload} />;
  const done = (b, kind) => <DoneButton b={b} kind={kind} reload={reload} />;

  const pending = data.bookings.filter(b => b.status === "pending");
  if (pending.length) add("pending", "warn", `${pending.length} בקשות מחכות לאישור`, "", <button className="adm-btn" onClick={() => go("pending")}>לבקשות</button>);

  for (const b of live.filter(b => b.property === "villa" && (b.check_in === t || b.check_in === tomorrow))) {
    const when = b.check_in === t ? "היום" : "מחר";
    add(`in-${b.id}`, "info", `מגיעים ${when}: ${name(b)}`, `${nights(b)} לילות${b.guests ? ` · ${b.guests} אורחים` : ""}`, !sentAt(data, b, "arrival") && wa(b, "arrival"), b);
  }
  for (const x of data.blocks.filter(x => x.property === "villa" && (x.start_date === t || x.start_date === tomorrow))) {
    const src = data.feeds.find(f => f.id === x.feed_id)?.source || "יומן חיצוני";
    add(`bin-${x.id}`, "info", `הגעה ${x.start_date === t ? "היום" : "מחר"} מ-${src}`, `עד ${fmtFull(x.end_date)}`);
  }
  const departures = [...live.filter(b => b.property === "villa" && b.check_out === t).map(b => name(b)), ...data.blocks.filter(x => x.property === "villa" && x.end_date === t).map(x => data.feeds.find(f => f.id === x.feed_id)?.source || "אורחים")];
  if (departures.length) add("out", "clean", `עזיבה היום (${departures.join(", ")}): לתאם ניקיון`, "עזיבה עד 11:00");

  const spaToday = live.filter(b => b.property === "spa" && b.check_in === t);
  if (spaToday.length) add("spa-today", "info", `היום בספא: ${spaToday.length} תורים`, spaToday.map(b => `${b.start_time || ""} ${name(b)}`).join(" · "));
  for (const b of live.filter(b => b.property === "spa" && b.check_in === tomorrow && !sentAt(data, b, "spa_reminder"))) {
    add(`spa-rem-${b.id}`, "todo", `תזכורת לתור מחר: ${name(b)}`, `${b.service_title || ""} · ${b.start_time || ""}`, <>{wa(b, "spa_reminder")}{done(b, "spa_reminder")}</>, b);
  }

  // A confirmation for new bookings. Card payments on the spa site already got a confirmation email.
  const recent = new Date(Date.now() - 3 * 86400000).toISOString();
  for (const b of live.filter(b => b.created_at > recent && b.check_in >= t && !b.paid_online)) {
    const kind = b.property === "spa" ? "spa_confirm" : "confirm";
    if (!sentAt(data, b, kind) && waLink(b.phone)) add(`conf-${b.id}`, "todo", `לשלוח אישור הזמנה: ${name(b)}`, fmtFull(b.check_in), <>{wa(b, kind)}{done(b, kind)}</>, b);
  }

  for (const b of live.filter(b => b.check_in <= addDays(t, 7) && b.check_out >= addDays(t, -60))) {
    const balance = Number(b.price) - paidFor(data.payments, b.id);
    if (balance > 0) add(`pay-${b.id}`, "money", `יתרה פתוחה: ${name(b)} · ${money(balance)}`, `${b.service_title || PROPERTIES[b.property]} · ${fmtFull(b.check_in)}`, !sentAt(data, b, "payment") && wa(b, "payment"), b);
  }

  const visitEnded = b => (b.property === "villa" ? b.check_out <= t : b.check_in < t);
  for (const b of live.filter(b => visitEnded(b) && b.check_out >= addDays(t, -3))) {
    if (!sentAt(data, b, "review") && waLink(b.phone)) add(`rev-${b.id}`, "todo", `לבקש ביקורת: ${name(b)}`, `${b.property === "villa" ? "עזבו" : "היו בספא"} ${fmtFull(b.property === "villa" ? b.check_out : b.check_in)}`, <>{wa(b, "review")}{done(b, "review")}</>, b);
  }

  const broken = data.feeds.filter(f => f.last_error);
  if (broken.length) add("sync", "warn", `הסנכרון עם ${broken.map(f => f.source).join(", ")} נכשל`, broken[0].last_error, <button className="adm-btn" onClick={() => go("sync")}>לבדיקה</button>);

  return <section className="adm-card">
    <h3>לטיפול היום</h3>
    {items.length === 0 && <p className="adm-muted">הכול מטופל. אין משימות פתוחות 🎉</p>}
    {items.map(i => <div className={`adm-rem r-${i.tone}`} key={i.key}>
      <button className="adm-rem-main" onClick={i.b ? () => openBooking(i.b) : undefined} disabled={!i.b}><strong>{i.text}</strong>{i.sub && <small>{i.sub}</small>}</button>
      {i.actions && <span className="adm-rem-act">{i.actions}</span>}
    </div>)}
  </section>;
}
