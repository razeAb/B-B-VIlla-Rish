import React from "react";
import { FiStar } from "react-icons/fi";
import { Arrow, useLang } from "./i18n";

// Paste real guest quotes here, e.g. { quote: "...", name: "מיכל", source: "Booking.com" }.
// While the list is empty the section shows only the links to the review sites.
const reviews = [];

const sources = [
  ["Booking.com", "https://www.booking.com/hotel/il/villa-rish.he.html#tab-reviews"],
  ["Weekend", "https://my.weekend.co.il/villa_rish/"],
  ["Airbnb", "https://www.airbnb.com/rooms/957656057730689955/reviews"],
];

export default function Reviews() {
  const { t } = useLang();
  return (
    <section id="reviews" className="reviews-section" aria-labelledby="reviews-title">
      <div className="section-kicker">{t("reviewsKicker")}</div>
      <div className="section-heading">
        <h2 id="reviews-title">{t("reviewsTitle")}</h2>
        <span className="reviews-links">
          {sources.map(([label, href]) => <a key={label} href={href} target="_blank" rel="noreferrer"><FiStar /> {t("reviewsOn", label)} <Arrow /></a>)}
        </span>
      </div>
      {reviews.length > 0 && (
        <div className="reviews-grid">
          {reviews.map(({ quote, name, source }) => (
            <figure className="review-card" key={name + quote.slice(0, 20)}>
              <blockquote>“{quote}”</blockquote>
              <figcaption>{name}<span>{source}</span></figcaption>
            </figure>
          ))}
        </div>
      )}
    </section>
  );
}
