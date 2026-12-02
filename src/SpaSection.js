import React from "react";
import { FiInstagram } from "react-icons/fi";
import { Arrow, useLang } from "./i18n";

const SPA_URL = "https://sparish.netlify.app/";
const photos = ["/images/spa/spa1.jpg", "/images/spa/spa2.jpg", "/images/spa/spa3.jpg", "/images/spa/spa4.jpg", "/images/spa/spa5.jpg"];

export default function SpaSection() {
  const { t } = useLang();
  const alts = t("spaAlts");
  return <section id="spa" className="spa-section" aria-labelledby="spa-title">
    <div className="spa-intro">
      <div>
        <div className="section-kicker">{t("spaKicker")}</div>
        <h2 id="spa-title">{t("spaTitle")}</h2>
      </div>
      <p>{t("spaText")}</p>
    </div>
    <div className="spa-mosaic">{photos.map((src, i) => <figure className={`spa-tile spa-tile-${i}`} key={src}><img src={src} alt={alts[i]} loading="lazy" /></figure>)}</div>
    <div className="spa-cta">
      <div className="spa-perk"><strong>10%</strong><span>{t("spaPerk")}<small>{t("spaPerkNote")}</small></span></div>
      <div className="spa-cta-links">
        <a className="spa-button" href={SPA_URL} target="_blank" rel="noreferrer">{t("spaButton")} <Arrow /></a>
        <a className="spa-secondary" href="https://www.instagram.com/sparish__" target="_blank" rel="noreferrer"><FiInstagram /> <bdi dir="ltr">@sparish__</bdi></a>
      </div>
    </div>
  </section>;
}
