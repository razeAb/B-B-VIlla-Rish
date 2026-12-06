import React, { useEffect, useRef, useState } from "react";
import { BrowserRouter as Router, Route, Routes } from "react-router-dom";
import { FiMapPin, FiGrid, FiShare2, FiUsers, FiHome, FiWifi, FiSun, FiCoffee, FiZap, FiCheck, FiPhone, FiChevronLeft, FiChevronRight, FiX, FiHeart, FiShoppingBag, FiGlobe } from "react-icons/fi";
import { TbPool, TbBath, TbBed, TbMassage } from "react-icons/tb";
import ImageManager from "./ImageManager";
import PhotoBrowser from "./PhotoBrowser";
import NearbyGuide from "./NearbyGuide";
import Reviews from "./Reviews";
import SpaSection from "./SpaSection";
import baseSlides from "./slidesData";
import { buildCarouselSlides, IMAGES_UPDATED_EVENT, readAddedImages, readDeletedImages } from "./imageStorage";
import { Arrow, LANGS, LangProvider, useLang } from "./i18n";
import "./App.css";
const AdminApp = React.lazy(() => import("./admin/AdminApp"));
const postJson = (path, body) => fetch(`/api/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true });
const amenityIcons = [TbPool, TbBath, TbBed, FiCoffee, FiWifi, FiZap, FiSun, FiHome, FiHeart, FiShoppingBag];
const factIcons = [FiUsers, TbBed, TbPool];
const navTargets = ["#about", "#amenities", "#experience", "#spa", "#nearby"];
const experienceMedia = [["/images/DSC_6810.jpg", TbPool], ["/images/DSC_6823.jpg", TbMassage], ["/images/img42.jpg", FiSun]];
const featured = ["/images/DSC_6844 (1).jpg", "/images/img49.jpg", "/images/img72.jpg", "/images/DSC_6821.jpg", "/images/img1.jpg"];
function LanguageSwitch() {
  const { lang, setLang, t } = useLang();
  return <label className="lang-switch"><FiGlobe aria-hidden="true" /><span className="visually-hidden">{t("language")}</span>
    <select value={lang} onChange={e => setLang(e.target.value)} aria-label={t("language")}>{LANGS.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}</select>
  </label>;
}
function Home() {
  const { t, dir } = useLang();
  const [slides, setSlides] = useState(baseSlides);
  const [photo, setPhoto] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [arrival, setArrival] = useState("");
  const [departure, setDeparture] = useState("");
  const [guests, setGuests] = useState("2");
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [taken, setTaken] = useState(false);
  useEffect(() => {
    setTaken(false);
    if (!arrival || !departure || departure <= arrival) return;
    let live = true;
    fetch(`/api/available?in=${arrival}&out=${departure}`).then(r => (r.ok ? r.json() : null)).then(r => live && setTaken(r?.available === false)).catch(() => {});
    return () => { live = false; };
  }, [arrival, departure]);
  const dialog = useRef(null);
  const today = new Date().toLocaleDateString("en-CA");
  useEffect(() => {
    const sync = () => setSlides(buildCarouselSlides(baseSlides, readAddedImages(), readDeletedImages()));
    sync();
    window.addEventListener(IMAGES_UPDATED_EVENT, sync);
    return () => window.removeEventListener(IMAGES_UPDATED_EVENT, sync);
  }, []);
  const photos = [...featured.map(src => slides.find(s => s.src === src)).filter(Boolean), ...slides.filter(s => !featured.includes(s.src))];
  const openGallery = (index = 0) => {
    setPhoto(index);
    dialog.current.showModal();
  };
  const next = () => setPhoto((photo + 1) % photos.length);
  const prev = () => setPhoto((photo - 1 + photos.length) % photos.length);
  const shareUrl = window.location.origin + window.location.pathname;
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setNotice(t("copied"));
    } catch {
      setNotice(t("copyFailed"));
    }
  };
  const nativeShare = async () => {
    try {
      await navigator.share({ title: t("brand"), url: shareUrl });
    } catch (error) {
      if (error.name !== "AbortError") setNotice(t("shareFailed"));
    }
  };
  const nav = t("nav");
  const facts = t("facts");
  const amenities = t("amenities");
  const featuredAlts = t("featuredAlts");
  const expCards = t("expCards");
  return <div className="villa-site" dir={dir}>
    <a className="skip-link" href="#about">{t("skip")}</a>
    <header className="site-header"><div className="nav-inner">
      <a className="wordmark" href="/" aria-label={t("homeLabel")}><img className="villa-mark" src="/images/logo-mark.png" alt="" /><span className="wordmark-text">VILLA RISH<small>{t("tagline")}</small></span></a>
      <nav aria-label={t("mainNav")}>{nav.map((label, i) => <a key={navTargets[i]} className={i === 0 ? "active" : undefined} href={navTargets[i]}>{label}</a>)}</nav>
      <LanguageSwitch />
    </div></header>
    <main className="page-shell">
      <section className="listing-heading"><div><h1>{t("h1a")}<br className="mobile-break" /> {t("h1b")}</h1><div className="location-line"><FiMapPin /><span>{t("location")}</span><span className="location-divider">|</span><span className="private-label">{t("privateLabel")}</span></div></div>
        <div className="listing-actions"><button onClick={() => { setShareOpen(!shareOpen); setNotice(""); }} aria-expanded={shareOpen} aria-controls="share-panel"><FiShare2 /> {t("share")}</button></div>
      </section>
      {shareOpen && <section id="share-panel" className="share-panel" aria-label={t("sharePanel")}>
        <div className="share-panel-heading"><strong>{t("shareHeading")}</strong><button type="button" onClick={() => setShareOpen(false)} aria-label={t("shareClose")}><FiX /></button></div>
        <label htmlFor="share-url">{t("shareLink")}</label>
        <input id="share-url" readOnly value={shareUrl} dir="ltr" onFocus={e => e.target.select()} />
        <div className="share-options">
          <button type="button" onClick={copyLink}>{t("copyLink")}</button>
          <a href={`https://wa.me/?text=${encodeURIComponent(t("brand") + " " + shareUrl)}`} target="_blank" rel="noreferrer">{t("shareWhatsapp")} <Arrow /></a>
          {typeof navigator.share === "function" && <button type="button" onClick={nativeShare}>{t("moreOptions")}</button>}
        </div>
      </section>}
      <p className="share-notice" role="status">{notice}</p>
      <section className="photo-hero" aria-label={t("photosLabel")}>
        <div className="photo-grid">{photos.slice(0, 5).map((item, i) => <button className={`photo-tile tile-${i}`} key={item.src} onClick={() => openGallery(i)} aria-label={t("openPhoto", i + 1)}><img src={item.src} alt={featuredAlts[i]} loading={i ? "lazy" : "eager"} fetchpriority={i ? undefined : "high"} /></button>)}</div>
        <div className="photo-tag"><span /> {t("photoTag")}</div>
        {photos.length > 0 && <button className="all-photos" onClick={() => openGallery()}><FiGrid /> {t("allPhotos")} <span>({photos.length})</span></button>}
      </section>
      <div className="content-layout">
        <div className="property-content">
          <section id="about" className="intro-section"><div className="section-kicker">{t("introKicker")}</div><h2>{t("introTitle")}</h2><div className="property-facts">{facts.map((label, i) => { const Icon = factIcons[i]; return <span key={i}><Icon /> {label}</span>; })}</div><p>{t("introP1")}</p><p>{t("introP2")}</p>
          <div className="host-note"><div className="host-monogram">R</div><div><strong>{t("hostTitle")}</strong><span>{t("hostText")}</span></div></div></section>
          <section id="amenities" className="amenities-section"><div className="section-kicker">{t("amenitiesKicker")}</div><h2>{t("amenitiesTitle")}</h2><div className="amenities-grid">{amenities.map((label, i) => { const Icon = amenityIcons[i]; return <div key={i}><Icon /><span>{label}</span></div>; })}</div></section>
        </div>
        <aside id="booking" className="booking-card"><div className="booking-kicker"><span className="status-dot" /> {t("bookingKicker")}</div><h2>{t("bookingTitle")}</h2><p>{t("bookingText")}</p><form action="https://wa.me/972506290202" method="get" target="_blank" onSubmit={e => {
            if (departure <= arrival) {
              e.preventDefault();
              setNotice(t("dateError"));
              return;
            }
            if (taken) {
              e.preventDefault();
              return;
            }
            postJson("request", { name: guestName.trim(), phone: guestPhone.trim(), check_in: arrival, check_out: departure, guests: Number(guests) }).catch(() => {});
          }}>
          <div className="contact-fields"><label>{t("yourName")}<input required autoComplete="name" value={guestName} onChange={e => setGuestName(e.target.value)} /></label><label>{t("yourPhone")}<input required type="tel" dir="ltr" autoComplete="tel" value={guestPhone} onChange={e => setGuestPhone(e.target.value)} /></label></div>
          <div className="date-fields"><label>{t("arrival")}<input aria-label={t("arrival")} type="date" min={today} required value={arrival} onChange={e => {
                  setArrival(e.target.value);
                  if (departure <= e.target.value) setDeparture("");
                }} /></label><label>{t("departure")}<input aria-label={t("departure")} type="date" required min={arrival ? new Date(new Date(arrival).getTime() + 86400000).toISOString().slice(0, 10) : today} value={departure} onChange={e => setDeparture(e.target.value)} /></label></div>
          <label className="guest-field">{t("guests")}<select value={guests} onChange={e => setGuests(e.target.value)} aria-label={t("guestsLabel")}>{Array.from({
                  length: 18
                }, (_, i) => <option value={i + 1} key={i}>{t("guestCount", i + 1)}</option>)}</select></label>
          <input type="hidden" name="text" value={t("bookingMessage", arrival, departure, guests) + (guestName.trim() ? ` (${guestName.trim()})` : "")} />
          {taken && <p className="dates-taken" role="alert">{t("datesTaken")}</p>}
          <button className="primary-button" type="submit" disabled={taken}>{t("bookingButton")} <Arrow /></button>
        </form><span className="booking-help">{t("bookingHelp")}</span><div className="booking-divider" /><a className="phone-link" href="tel:+972506290202"><FiPhone /> <bdi>050-629-0202</bdi><span>{t("letsTalk")}</span></a><div className="booking-bottom"><FiCheck /> {t("bookingBottom")}</div></aside>
      </div>
      <section id="experience" className="experience-section"><div className="section-kicker">{t("expKicker")}</div><div className="section-heading"><h2>{t("expTitle")}</h2><span>{t("expSub")}</span></div><div className="experience-grid">{experienceMedia.map(([src, Icon], i) => <article className="experience-card" key={src}><div className="experience-image"><img src={src} alt={expCards[i][0]} loading="lazy" /><span><Icon /></span></div><h3>{expCards[i][0]}</h3><p>{expCards[i][1]}</p></article>)}</div></section>
      <SpaSection />
      <Reviews />
      <NearbyGuide />
      <section id="location" className="location-section"><div className="location-map"><iframe title={t("mapTitle")} src="https://www.google.com/maps/embed?origin=mfe&pb=!1m3!2m1!1s32.960784,35.218707!6i14!3m1!1siw!5m1!1siw" loading="lazy" referrerPolicy="no-referrer-when-downgrade" /></div><div><div className="section-kicker">{t("locKicker")}</div><h2>{t("locTitle")}</h2><p>{t("locText")}</p><a href="https://www.google.com/maps/dir/?api=1&destination=32.960784,35.218707" target="_blank" rel="noreferrer">{t("directions")} <Arrow /></a></div></section>
    </main>
    <footer className="site-footer"><div><a href="/" className="wordmark"><img className="villa-logo" src="/images/logo-on-dark.png" alt={"Villa Rish — " + t("galleryName")} /></a><p>{t("footerTagline")}</p></div><div className="footer-links"><a href="https://www.booking.com/hotel/il/villa-rish.he.html" target="_blank" rel="noreferrer">Booking.com</a><a href="https://my.weekend.co.il/villa_rish/" target="_blank" rel="noreferrer">Weekend</a><a href="https://www.instagram.com/villarish" target="_blank" rel="noreferrer">Instagram</a><a href="tel:+972506290202">050-629-0202</a></div><small>© {new Date().getFullYear()} Villa Rish & Spa · {t("footerPlace")}</small></footer>
    <div className="mobile-book"><span>{t("mobileTitle")}<small>{t("mobileSub")}</small></span><a href="#booking">{t("checkAvailability")} <Arrow /></a></div>
    <dialog ref={dialog} className="gallery-dialog" onClick={e => {
      if (e.target === dialog.current) dialog.current.close();
    }} onKeyDown={e => {
      if (e.key === "ArrowLeft") dir === "rtl" ? next() : prev();
      if (e.key === "ArrowRight") dir === "rtl" ? prev() : next();
    }}><div className="gallery-toolbar"><span>{t("galleryName")} · {photo + 1} / {photos.length}</span><button aria-label={t("closeGallery")} onClick={() => dialog.current.close()}><FiX /></button></div>{photos.length > 0 && <img src={photos[photo % photos.length].src} alt={t("galleryAlt", photo + 1)} />}<div className="gallery-controls"><button aria-label={t("prevPhoto")} onClick={prev}>{dir === "rtl" ? <FiChevronRight /> : <FiChevronLeft />}</button><button aria-label={t("nextPhoto")} onClick={next}>{dir === "rtl" ? <FiChevronLeft /> : <FiChevronRight />}</button></div></dialog>
  </div>;
}
function App() {
  return <Router><Routes><Route path="/" element={<LangProvider><Home /></LangProvider>} /><Route path="/manage-images" element={<ImageManager />} /><Route path="/photo-browser" element={<PhotoBrowser />} /><Route path="/admin" element={<React.Suspense fallback={null}><AdminApp /></React.Suspense>} /></Routes></Router>;
}
export default App;
