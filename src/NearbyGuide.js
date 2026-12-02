import React, { useState } from "react";
import { FiCompass, FiCoffee, FiShoppingBag, FiPhone } from "react-icons/fi";
import { nearbyPlaces } from "./nearbyPlaces";
import { Arrow, useLang } from "./i18n";

const categories = [
  { id: "activities", Icon: FiCompass },
  { id: "shops", Icon: FiShoppingBag },
  { id: "food", Icon: FiCoffee },
];

function PlaceCard({ place, Icon }) {
  const { t } = useLang();
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <article className="nearby-card">
      <div className="nearby-image">
        {imageFailed ? (
          <div className="nearby-image-fallback" role="img" aria-label={place.title}><Icon /></div>
        ) : (
          <img src={place.image} alt={place.title} loading="lazy" onError={() => setImageFailed(true)} />
        )}
        <span className="nearby-category-icon"><Icon /></span>
      </div>
      <div className="nearby-card-body">
        <h3>{place.title}</h3>
        <p>{place.description}</p>
        <div className="nearby-card-links">
          <a href={place.wazeLink} target="_blank" rel="noreferrer" aria-label={t("wazeLabel", place.title)}>{t("waze")} <Arrow /></a>
          {place.phone && <a href={`tel:${place.phone}`} aria-label={t("callLabel", place.title)}><FiPhone /> {t("call")}</a>}
        </div>
      </div>
    </article>
  );
}

export default function NearbyGuide() {
  const { t, place: translate } = useLang();
  const labels = t("categories");
  const [category, setCategory] = useState("activities");
  const selected = categories.find(item => item.id === category);
  const places = nearbyPlaces.filter(place => place.category === category).map(translate);
  return (
    <section id="nearby" className="nearby-section" aria-labelledby="nearby-title">
      <div className="section-kicker">{t("nearbyKicker")}</div>
      <div className="section-heading">
        <h2 id="nearby-title">{t("nearbyTitle")}</h2>
        <span>{t("nearbySub")}</span>
      </div>
      <div className="nearby-filters" role="group" aria-label={t("nearbyFilters")}>
        {categories.map(({ id, Icon }) => (
          <button key={id} type="button" aria-pressed={category === id} onClick={() => setCategory(id)}>
            <Icon /> {labels[id]}<span>{nearbyPlaces.filter(place => place.category === id).length}</span>
          </button>
        ))}
      </div>
      <p className="nearby-count" aria-live="polite">{t("placesCount", places.length)} · {labels[selected.id]}</p>
      <div className="nearby-grid">
        {places.map(place => <PlaceCard key={place.id} place={place} Icon={selected.Icon} />)}
      </div>
    </section>
  );
}
