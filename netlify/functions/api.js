// Villa Rish booking calendar API (MongoDB Atlas). Served at /api/* (see public/_redirects).
// Netlify environment variables: MONGODB_URI (required), ADMIN_PASSWORD (required), MONGODB_DB (optional, default "villarish"),
// SPA_DB (optional, default "spa_booking": the spa website's database on the same cluster).
const crypto = require("crypto");
const { MongoClient, ObjectId } = require("mongodb");
const { parseIcal, buildIcal, addDays } = require("../lib/ical");

const URI = process.env.MONGODB_URI;
const PASSWORD = process.env.ADMIN_PASSWORD;
const DB_NAME = process.env.MONGODB_DB || "villarish";
const SPA_DB = process.env.SPA_DB || "spa_booking";
const SECRET = crypto.createHash("sha256").update(`${PASSWORD}|${URI}|villa-rish-session`).digest();
const SESSION_DAYS = 30;

let clientPromise = null;
const db = async () => {
  if (!clientPromise) clientPromise = new MongoClient(URI, { serverSelectionTimeoutMS: 8000 }).connect().catch(e => { clientPromise = null; throw e; });
  return (await clientPromise).db(DB_NAME);
};
const spaDb = async () => {
  await db();
  return (await clientPromise).db(SPA_DB);
};

// Only these fields can be written, per collection.
const FIELDS = {
  customers: { name: "str", phone: "str", email: "str", notes: "str" },
  bookings: { property: "str", customer_id: "str", guest_name: "str", phone: "str", check_in: "date", check_out: "date", start_time: "str", end_time: "str", guests: "num", price: "num", source: "str", status: "str", notes: "str" },
  payments: { booking_id: "str", amount: "num", paid_on: "date", method: "str", note: "str" },
  ical_feeds: { property: "str", source: "str", url: "str" },
  // Which WhatsApp message (kind) was sent for which booking, so reminders know what is still to do.
  messages: { booking_id: "str", kind: "str", sent_on: "date" },
};
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const clean = (col, input) => {
  const out = {};
  for (const [k, type] of Object.entries(FIELDS[col])) {
    if (!(k in input)) continue;
    const v = input[k];
    if (v === null || v === "") out[k] = null;
    else if (type === "num") out[k] = Number.isFinite(Number(v)) ? Number(v) : null;
    else if (type === "date") {
      if (!DATE_RE.test(v)) throw new Error(`bad date: ${k}`);
      out[k] = v;
    } else out[k] = String(v).slice(0, k === "notes" ? 4000 : 2000); // notes can hold the villa rules (up to 3000) plus extra text
  }
  if (col === "bookings") {
    if (out.property && !["villa", "spa"].includes(out.property)) throw new Error("bad property");
    if (out.status && !["pending", "confirmed", "cancelled"].includes(out.status)) throw new Error("bad status");
  }
  if (col === "ical_feeds" && out.url && !/^https:\/\//.test(out.url)) throw new Error("url must start with https://");
  return out;
};

const out = ({ _id, ...rest }) => ({ id: _id, ...rest });
const json = (statusCode, body, headers = {}) => ({ statusCode, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers }, body: JSON.stringify(body) });
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });

// ---------- Spa website bookings (spa_booking database) ----------
// Spa bookings stay in the spa site's own database so its time slots stay correct; this calendar reads and writes them there.
// The spa site's "villa-stay" service occupies the villa, so it counts as a villa booking here.
const TZ = "Asia/Jerusalem";
const VILLA_SLUG = "villa-stay";
const TIME_RE = /^\d{2}:\d{2}$/;
const local = date => {
  const s = new Date(date).toLocaleString("sv-SE", { timeZone: TZ, hourCycle: "h23" });
  return { date: s.slice(0, 10), time: s.slice(11, 16) };
};
// "YYYY-MM-DD" + "HH:MM" in Israel time -> Date.
const fromLocal = (day, time) => {
  const want = Date.parse(`${day}T${time}:00Z`);
  let t = want;
  for (let i = 0; i < 2; i++) {
    const l = local(t);
    t += want - Date.parse(`${l.date}T${l.time}:00Z`);
  }
  return new Date(t);
};
// A villa night runs from 15:00 on arrival day to 11:00 on departure day.
const villaWindow = (inDate, outDate) => ({ start: fromLocal(inDate, "15:00"), end: fromLocal(outDate > inDate ? outDate : addDays(inDate, 1), "11:00") });

const SPA_STATUS_IN = { pending: "pending", confirmed: "confirmed", done: "confirmed", canceled: "cancelled" };
const SPA_STATUS_OUT = { pending: "pending", confirmed: "confirmed", cancelled: "canceled" };
const paidOnline = b => ["captured", "authorized"].includes(b.paymentStatus);

// How long a booking occupies the spa. Mirrors spaBlockMinutes in the spa site's backend/utils/packageSlots.js:
// packages (category "group") take one 3-hour spa window, even when they include the suite (6 hours, a night).
const spaBlockMinutes = s => (s.category === "group" ? 180 : s.durationMin);
const spaServices = async sd => (await sd.collection("services").find({}, { projection: { slug: 1, title: 1, "translations.he.title": 1, category: 1, durationMin: 1, priceAmount: 1, isActive: 1, sortOrder: 1 } }).sort({ sortOrder: 1 }).toArray()).map(s => ({ id: String(s._id), slug: s.slug, title: s.translations?.he?.title || s.title, category: s.category, duration: s.durationMin, price: s.priceAmount, active: s.isActive !== false, block: spaBlockMinutes(s) }));

const spaOut = (b, services) => {
  const svc = services.find(s => s.id === String(b.serviceId)) || {};
  const start = local(b.startUtc);
  const end = local(b.endUtc);
  const villa = svc.slug === VILLA_SLUG;
  return {
    id: `spa_${b._id}`,
    origin: "spa",
    property: villa ? "villa" : "spa",
    service_id: String(b.serviceId),
    service_title: svc.title || "",
    customer_id: b.villaCustomerId || null,
    guest_name: b.customerName || "",
    phone: b.phone || "",
    email: b.customerEmail || "",
    check_in: start.date,
    check_out: villa ? (end.date > start.date ? end.date : addDays(start.date, 1)) : start.date,
    start_time: villa ? null : start.time,
    end_time: villa ? null : end.time,
    guests: b.participants || null,
    price: Number(b.totalAmount) || 0,
    source: b.paymentId ? "spa_site" : b.villaSource || "direct",
    status: SPA_STATUS_IN[b.status] || "confirmed",
    notes: b.note || null,
    paid_online: paidOnline(b),
    created_at: b.createdAt,
  };
};

// Card payments taken on the spa site, shown alongside the payments recorded by hand.
const spaPaymentsOut = bookings => bookings.filter(paidOnline).map(b => ({ id: `online_${b._id}`, booking_id: `spa_${b._id}`, amount: Number(b.totalAmount) || 0, paid_on: local(b.createdAt || b.startUtc).date, method: "online", readonly: true }));

// Anything that would overlap a spa booking at [start, end). Mirrors the spa site: all spa services share one complex,
// the villa stay only conflicts with itself and with villa bookings in this calendar.
async function spaClash(d, sd, svc, start, end, excludeId) {
  const services = await spaServices(sd);
  const ids = svc.slug === VILLA_SLUG ? [svc.id] : services.filter(s => s.category !== "other").map(s => s.id);
  const filter = { serviceId: { $in: ids.map(id => new ObjectId(id)) }, status: { $ne: "canceled" }, startUtc: { $lt: end }, endUtc: { $gt: start } };
  if (excludeId) filter._id = { $ne: excludeId };
  if (await sd.collection("bookings").findOne(filter)) return true;
  if (svc.slug !== VILLA_SLUG) return false;
  const inDate = local(start).date;
  const outDate = local(end).date > inDate ? local(end).date : addDays(inDate, 1);
  return !(await isFree(d, "villa", inDate, outDate, { skipSpa: true }));
}

const spaId = id => (/^spa_[0-9a-f]{24}$/.test(id || "") ? new ObjectId(id.slice(4)) : null);

const sign = payload => {
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${data}.${crypto.createHmac("sha256", SECRET).update(data).digest("base64url")}`;
};
const verify = token => {
  const [data, sig] = String(token || "").split(".");
  if (!data || !sig) return false;
  const expect = crypto.createHmac("sha256", SECRET).update(data).digest("base64url");
  if (sig.length !== expect.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return false;
  try {
    return JSON.parse(Buffer.from(data, "base64url").toString()).exp > Date.now();
  } catch {
    return false;
  }
};
const sameText = (a, b) => {
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
};

const icalToken = async d => {
  const s = await d.collection("settings").findOne({ _id: "ical_token" });
  if (s) return s.value;
  const value = crypto.randomBytes(16).toString("hex");
  await d.collection("settings").updateOne({ _id: "ical_token" }, { $setOnInsert: { value } }, { upsert: true });
  return (await d.collection("settings").findOne({ _id: "ical_token" })).value;
};

const isFree = async (d, property, inDate, outDate, { skipSpa = false } = {}) => {
  const end = outDate > inDate ? outDate : addDays(inDate, 1);
  const booked = await d.collection("bookings").findOne({ property, status: "confirmed", check_in: { $lt: end }, $or: [{ check_out: { $gt: inDate } }, { check_out: inDate, check_in: inDate }] });
  if (booked) return false;
  if (await d.collection("external_blocks").findOne({ property, start_date: { $lt: end }, end_date: { $gt: inDate } })) return false;
  if (property !== "villa" || skipSpa) return true;
  // Villa stays sold on the spa website.
  const sd = await spaDb();
  const villa = await sd.collection("services").findOne({ slug: VILLA_SLUG }, { projection: { _id: 1 } });
  if (!villa) return true;
  const w = villaWindow(inDate, end);
  return !(await sd.collection("bookings").findOne({ serviceId: villa._id, status: { $ne: "canceled" }, startUtc: { $lt: w.end }, endUtc: { $gt: w.start } }));
};

async function syncFeeds(d, feeds) {
  const results = [];
  for (const feed of feeds) {
    try {
      const res = await fetch(feed.url, { headers: { "User-Agent": "VillaRishCalendar/1.0" }, redirect: "follow", signal: AbortSignal.timeout(10000) });
      const text = await res.text();
      if (!res.ok) throw new Error(`הקישור החזיר שגיאה ${res.status}`);
      if (!text.includes("BEGIN:VCALENDAR")) throw new Error("זה לא קישור של יומן iCal");
      const from = addDays(today(), -60);
      const events = parseIcal(text).filter(e => e.end >= from).slice(0, 2000);
      await d.collection("external_blocks").deleteMany({ feed_id: feed._id });
      if (events.length) await d.collection("external_blocks").insertMany(events.map(e => ({ _id: crypto.randomUUID(), feed_id: feed._id, property: feed.property, start_date: e.start, end_date: e.end, summary: e.summary || null, uid: e.uid || null })));
      await d.collection("ical_feeds").updateOne({ _id: feed._id }, { $set: { last_synced: new Date().toISOString(), last_error: null } });
      results.push({ id: feed._id, ok: true, count: events.length });
    } catch (e) {
      await d.collection("ical_feeds").updateOne({ _id: feed._id }, { $set: { last_error: String(e.message || e).slice(0, 300) } });
      results.push({ id: feed._id, ok: false });
    }
  }
  return results;
}

exports.handler = async event => {
  if (!URI || !PASSWORD) return json(503, { error: "not_configured" });
  const route = (event.path.split(/\/api\//)[1] || "").replace(/\/+$/, "");
  const [resource, id] = route.split("/");
  const method = event.httpMethod;
  const q = event.queryStringParameters || {};
  let body = {};
  if (event.body) {
    if (event.body.length > 100000) return json(413, { error: "too large" });
    try {
      body = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, "base64").toString() : event.body);
    } catch {
      return json(400, { error: "bad json" });
    }
  }

  try {
    const d = await db();

    // ---------- Public ----------
    if (resource === "available" && method === "GET") {
      if (!DATE_RE.test(q.in || "") || !DATE_RE.test(q.out || "")) return json(400, { error: "bad dates" });
      return json(200, { available: await isFree(d, q.property === "spa" ? "spa" : "villa", q.in, q.out) });
    }

    if (resource === "request" && method === "POST") {
      const name = String(body.name || "").trim().slice(0, 100);
      const phone = String(body.phone || "").trim().slice(0, 30);
      const guests = Math.min(30, Math.max(1, parseInt(body.guests, 10) || 1));
      const { check_in, check_out } = body;
      if (!name || !phone || !DATE_RE.test(check_in || "") || !DATE_RE.test(check_out || "") || check_out <= check_in || check_in < today() || check_in > addDays(today(), 800)) return json(400, { error: "bad request" });
      const recent = await d.collection("bookings").countDocuments({ source: "website", status: "pending", created_at: { $gt: new Date(Date.now() - 3600000).toISOString() } });
      if (recent > 30) return json(429, { error: "too many requests" });
      // The villa rules (edited on the admin messages screen) go into the notes, once nothing is left to fill in.
      const rules = String((await d.collection("settings").findOne({ _id: "wa_templates" }))?.value?.villa_rules || "").trim();
      const notes = rules && !rules.includes("[להשלים") ? rules : null;
      await d.collection("bookings").insertOne({ _id: crypto.randomUUID(), property: "villa", customer_id: null, guest_name: name, phone, check_in, check_out, guests, price: 0, source: "website", status: "pending", notes, created_at: new Date().toISOString() });
      return json(201, { ok: true });
    }

    if (resource === "ical" && method === "GET") {
      const property = q.property === "spa" ? "spa" : "villa";
      if (!q.token || !sameText(q.token, await icalToken(d))) return { statusCode: 403, body: "Forbidden" };
      const bookings = await d.collection("bookings").find({ property, status: "confirmed", check_out: { $gte: addDays(today(), -30) } }).toArray();
      if (property === "villa") {
        const sd = await spaDb();
        const services = await spaServices(sd);
        const villa = services.find(s => s.slug === VILLA_SLUG);
        if (villa) {
          const stays = await sd.collection("bookings").find({ serviceId: new ObjectId(villa.id), status: { $ne: "canceled" }, endUtc: { $gte: new Date(Date.now() - 30 * 86400000) } }).toArray();
          bookings.push(...stays.map(b => spaOut(b, services)).map(b => ({ _id: b.id, check_in: b.check_in, check_out: b.check_out })));
        }
      }
      return { statusCode: 200, headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "max-age=300" }, body: buildIcal(bookings) };
    }

    if (resource === "login" && method === "POST") {
      const attempts = d.collection("login_attempts");
      const since = new Date(Date.now() - 15 * 60000);
      if ((await attempts.countDocuments({ at: { $gt: since } })) >= 10) return json(429, { error: "too_many_attempts" });
      if (!sameText(body.password || "", PASSWORD)) {
        await attempts.insertOne({ at: new Date() });
        await new Promise(r => setTimeout(r, 800));
        return json(401, { error: "wrong_password" });
      }
      await attempts.deleteMany({ at: { $lt: since } });
      return json(200, { token: sign({ exp: Date.now() + SESSION_DAYS * 86400000 }) });
    }

    // ---------- Admin only ----------
    if (!verify((event.headers.authorization || "").replace(/^Bearer /, ""))) return json(401, { error: "unauthorized" });

    if (resource === "data" && method === "GET") {
      const sd = await spaDb();
      const [bookings, customers, payments, feeds, blocks, token, services, spaBookings, messages, templates] = await Promise.all([
        d.collection("bookings").find().sort({ check_in: 1 }).toArray(),
        d.collection("customers").find().sort({ name: 1 }).toArray(),
        d.collection("payments").find().sort({ paid_on: 1 }).toArray(),
        d.collection("ical_feeds").find().toArray(),
        d.collection("external_blocks").find().toArray(),
        icalToken(d),
        spaServices(sd),
        sd.collection("bookings").find().sort({ startUtc: 1 }).toArray(),
        d.collection("messages").find().toArray(),
        d.collection("settings").findOne({ _id: "wa_templates" }),
      ]);
      const all = [...bookings.map(out), ...spaBookings.map(b => spaOut(b, services))].sort((a, b) => (a.check_in < b.check_in ? -1 : a.check_in > b.check_in ? 1 : (a.start_time || "") < (b.start_time || "") ? -1 : 1));
      return json(200, { bookings: all, customers: customers.map(out), payments: [...payments.map(out), ...spaPaymentsOut(spaBookings)], feeds: feeds.map(out), blocks: blocks.map(out), token, services, messages: messages.map(out), templates: templates?.value || null });
    }

    if (resource === "templates" && method === "PUT") {
      const value = {};
      for (const [k, v] of Object.entries(body || {}).slice(0, 20)) if (/^[a-z_]{1,30}$/.test(k)) value[k] = String(v || "").slice(0, 3000);
      await d.collection("settings").updateOne({ _id: "wa_templates" }, { $set: { value } }, { upsert: true });
      return json(200, { ok: true });
    }

    if (resource === "spa_bookings") {
      const sd = await spaDb();
      const col = sd.collection("bookings");
      const services = await spaServices(sd);
      const current = id ? await col.findOne({ _id: spaId(id) || "none" }) : null;
      if (id && !current) return json(404, { error: "not found" });

      if (method === "DELETE" && current) {
        if (current.paymentId && current.paymentStatus !== "refunded") return json(409, { error: "paid_online" });
        await col.deleteOne({ _id: current._id });
        await d.collection("payments").deleteMany({ booking_id: id });
        await d.collection("messages").deleteMany({ booking_id: id });
        return json(200, { ok: true });
      }
      if (!["POST", "PATCH"].includes(method) || (method === "POST") === Boolean(id)) return json(404, { error: "not found" });

      const svc = services.find(s => s.id === String(body.service_id || current?.serviceId || ""));
      if (!svc) return json(400, { error: "bad service" });
      const name = body.guest_name !== undefined ? String(body.guest_name || "").trim().slice(0, 100) : current?.customerName;
      const phone = body.phone !== undefined ? String(body.phone || "").trim().slice(0, 30) : current?.phone;
      if (!name || !phone) return json(400, { error: "name_phone_required" });
      const status = body.status !== undefined ? SPA_STATUS_OUT[body.status] : current?.status || "confirmed";
      if (!status) return json(400, { error: "bad status" });
      if (current && current.paymentId && current.paymentStatus !== "refunded" && status === "canceled" && current.status !== "canceled") return json(409, { error: "paid_online" });

      let start = current?.startUtc;
      let end = current?.endUtc;
      const day = body.check_in || (current && local(current.startUtc).date);
      const time = body.start_time || (current ? local(current.startUtc).time : svc.slug === VILLA_SLUG ? "15:00" : null);
      if (!DATE_RE.test(day || "") || !TIME_RE.test(time || "")) return json(400, { error: "bad date or time" });
      const moved = !current || String(current.serviceId) !== svc.id || day !== local(current.startUtc).date || time !== local(current.startUtc).time;
      if (moved) {
        start = fromLocal(day, time);
        end = new Date(start.getTime() + svc.block * 60000);
      }
      const reviving = current && current.status === "canceled" && status !== "canceled";
      if (status !== "canceled" && (moved || reviving) && !body.force && (await spaClash(d, sd, svc, start, end, current?._id))) return json(409, { error: "taken" });

      const email = body.email !== undefined ? String(body.email || "").trim().slice(0, 200) : current?.customerEmail;
      const set = {
        serviceId: new ObjectId(svc.id),
        customerName: name,
        phone,
        startUtc: start,
        endUtc: end,
        status,
        note: body.notes !== undefined ? String(body.notes || "").slice(0, 2000) : current?.note || "",
        totalAmount: body.price !== undefined ? Number(body.price) || 0 : current?.totalAmount || 0,
        villaCustomerId: body.customer_id !== undefined ? body.customer_id || null : current?.villaCustomerId || null,
        villaSource: body.source !== undefined ? String(body.source || "direct").slice(0, 30) : current?.villaSource || "direct",
        updatedAt: new Date(),
        ...(email ? { customerEmail: email } : {}),
      };
      if (current) {
        await col.updateOne({ _id: current._id }, { $set: set, ...(email ? {} : { $unset: { customerEmail: "" } }) });
        return json(200, spaOut(await col.findOne({ _id: current._id }), services));
      }
      const doc = { _id: new ObjectId(), ...set, marketingOptIn: false, paymentStatus: "none", currency: "ILS", addOns: [], createdAt: new Date(), __v: 0 };
      await col.insertOne(doc);
      return json(201, spaOut(doc, services));
    }

    if (resource === "sync" && method === "POST") {
      const filter = body.ids?.length ? { _id: { $in: body.ids.map(String) } } : {};
      return json(200, { results: await syncFeeds(d, await d.collection("ical_feeds").find(filter).toArray()) });
    }

    if (FIELDS[resource]) {
      const col = d.collection(resource);
      if (method === "POST" && !id) {
        const doc = { _id: crypto.randomUUID(), ...clean(resource, body), created_at: new Date().toISOString() };
        if (resource === "customers" && !doc.name) return json(400, { error: "name required" });
        if (resource === "bookings" && (!doc.check_in || !doc.check_out || !doc.property)) return json(400, { error: "missing fields" });
        if (resource === "payments" && (!doc.booking_id || !doc.amount)) return json(400, { error: "missing fields" });
        if (resource === "ical_feeds" && !doc.url) return json(400, { error: "url required" });
        await col.insertOne(doc);
        return json(201, out(doc));
      }
      if (method === "PATCH" && id) {
        const r = await col.findOneAndUpdate({ _id: id }, { $set: clean(resource, body) }, { returnDocument: "after" });
        return r ? json(200, out(r)) : json(404, { error: "not found" });
      }
      if (method === "DELETE" && id) {
        await col.deleteOne({ _id: id });
        if (resource === "bookings") await d.collection("payments").deleteMany({ booking_id: id });
        if (resource === "bookings") await d.collection("messages").deleteMany({ booking_id: id });
        if (resource === "customers") await d.collection("bookings").updateMany({ customer_id: id }, { $set: { customer_id: null } });
        if (resource === "ical_feeds") await d.collection("external_blocks").deleteMany({ feed_id: id });
        return json(200, { ok: true });
      }
    }
    return json(404, { error: "not found" });
  } catch (e) {
    const userError = /bad |must start|BSONError|input must be/.test(e.message);
    if (!userError) console.error(e);
    return json(userError ? 400 : 500, { error: String(e.message || e) });
  }
};
