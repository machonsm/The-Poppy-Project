import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import type { EventItem } from "@/data/events";
import { englishLocations } from "@/data/event-locations";
import "./poppy-events.css";



type PoppyEventListProps = {
  events: EventItem[];
  language: "pl" | "en";
  openLabel: string;
};

export function PoppyEventList({ events, language, openLabel }: PoppyEventListProps) {
  const locale = language === "pl" ? "pl-PL" : "en-GB";
  const dateOptions: Intl.DateTimeFormatOptions = { timeZone: "Europe/Warsaw" };
  const fullDate = new Intl.DateTimeFormat(locale, {
    ...dateOptions, day: "numeric", month: "long", year: "numeric"
  });

  return (
    <div className="pp-event-list">
      <div className="pp-events__labels" aria-hidden="true">
        <span>{language === "pl" ? "Data" : "Date"}</span>
        <span>{language === "pl" ? "Wydarzenie" : "Event"}</span>
        <span>{language === "pl" ? "Miejsce" : "Location"}</span>
        <span>↗</span>
      </div>
      {events.map((event) => {
        const start = new Date(event.date);
        const end = event.endDate ? new Date(event.endDate) : null;
        const dateRange = end ? fullDate.formatRange(start, end) : fullDate.format(start);
        const title = language === "en" ? event.titleEn || event.title : event.title;
        const category = language === "en" ? event.categoryEn || event.category : event.category;
        const location = language === "en" ? event.locationEn || englishLocations[event.location] || event.location : event.location;
        const newTab = language === "pl" ? "Otwiera się w nowej karcie" : "Opens in a new tab";

        return (
          <a
            className="pp-event"
            key={event.id ?? `${event.url}-${event.date}`}
            href={event.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={openLabel + ": " + title + ". " + dateRange + ". " + location + ". " + newTab + "."}
          >
            <time className={`pp-event__date${event.ongoing ? " pp-event__date--ongoing" : ""}`} dateTime={event.date} aria-label={dateRange}>
              {event.ongoing ? <>
                <strong aria-hidden="true">{language === "pl" ? "Trwa" : "Open"}</strong>
                <span aria-hidden="true">{language === "pl" ? "do" : "until"}<br />{(end ?? start).toLocaleDateString(locale, { ...dateOptions, year: "numeric" })}</span>
              </> : <>
                <strong aria-hidden="true">{start.toLocaleDateString(locale, { ...dateOptions, day: "2-digit" })}</strong>
                <span aria-hidden="true">{start.toLocaleDateString(locale, { ...dateOptions, month: "short" })}<br />{start.toLocaleDateString(locale, { ...dateOptions, year: "numeric" })}</span>
              </>}
            </time>
            <div className="pp-event__body">
              <h3>{title}</h3>
              <span>{location}</span>
            </div>
            <span className="pp-event__location">{location}</span>
            <span className="pp-event__arrow" aria-hidden="true"><ArrowUpRight size={21} /></span>
            <span className={`pp-event__preview${event.image ? "" : " pp-event__preview--text"}`} aria-hidden="true">
              {event.image ? <Image className={event.imageFit === "contain" ? "pp-event__preview-image--contain" : undefined} src={event.image} alt="" width={490} height={354} sizes="245px" /> : <span className="pp-event__preview-fallback"><small>{category}</small><strong>{title}</strong></span>}
            </span>
          </a>
        );
      })}
    </div>
  );
}
