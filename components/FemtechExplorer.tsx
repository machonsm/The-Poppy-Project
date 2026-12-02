"use client";

import { ArrowRight, ArrowUpRight, ChevronDown, Search, X } from "lucide-react";
import { useMemo, useRef, useState, type CSSProperties } from "react";
import { femtechCompanies, femtechSectors, femtechCategories, type FemtechCityId, type FemtechCompany, type FemtechSectorId } from "@/data/femtech-companies";
import { polandCities, polandMapViewBox, polandOutlinePath, polandMapAttribution } from "@/data/poland-map";
import type { PoppyLanguage } from "@/components/PoppyChrome";
import { FluidLink } from "@/components/ui/FluidButton";
import { reportReleaseEnabled } from "@/lib/features";
import { femtechSectorColor, femtechMarkerInk } from "@/data/femtech-sector-colors";
import "./femtech-explorer.css";

const copy = {
  pl: {
    title: reportReleaseEnabled ? "Polski FemTech" : "Polski FemTech.", titleAccent: reportReleaseEnabled ? "Interaktywna Mapa" : "Odkryj, kto go tworzy.",
    intro: reportReleaseEnabled ? "Odkryj polskie firmy FemTech na naszej mapie" : "Znajdź firmę na mapie lub liście i przejdź bezpośrednio na jej stronę.",
    companies: "Firmy w bazie", cities: "Miasta w Polsce", search: "Szukaj firmy", searchLabel: "Szukaj w bazie firm", sector: "Obszar zdrowia", allSectors: "Wszystkie obszary", location: "Lokalizacja", allPlaces: "Wszystkie miejsca", unknown: "Brak lokalizacji", clear: "Wyczyść filtry",
    mapLabel: "Mapa polskiego FemTechu", cityButton: "Pokaż firmy w mieście", results: "Lista firm", resultsRegion: "Wyniki wyszukiwania firm", allCompanies: "Cała baza", noResults: "Brak wyników.", noResultsBody: "Zmień obszar, lokalizację lub wyszukiwaną nazwę.",
    website: "Odwiedź stronę", newTab: "otwiera się w nowej karcie", noWebsite: "Brak adresu strony WWW", noLocation: "Brak lokalizacji",
    mapNote: "Większe i ciemniejsze koła oznaczają więcej firm pasujących do filtrów. Punkty wskazują miejscowości, nie adresy siedzib. Przy pustej lokalizacji w bazie przyjmujemy domyślnie Warszawę.",
    source: "Dane z bazy Poppy Project. Szczegóły sprawdzaj bezpośrednio na stronach firm.", missing: "Twojej firmy jeszcze tu nie ma?", add: "Daj nam znać", mapCredit: "Dane mapy"
  },
  en: {
    title: reportReleaseEnabled ? "Polish FemTech" : "Polish FemTech.", titleAccent: reportReleaseEnabled ? "Interactive Map" : "Meet the companies behind it.",
    intro: reportReleaseEnabled ? "Discover Polish FemTech companies on our map" : "Find a company on the map or in the list and go directly to its website.",
    companies: "Companies in the database", cities: "Cities in Poland", search: "Search companies", searchLabel: "Search the company directory", sector: "Health area", allSectors: "All health areas", location: "Location", allPlaces: "All locations", unknown: "Location not supplied", clear: "Clear filters",
    mapLabel: "Polish FemTech company map", cityButton: "Show companies in", results: "Company list", resultsRegion: "Company search results", allCompanies: "The whole directory", noResults: "No results.", noResultsBody: "Try a different health area, location, or search term.",
    website: "Visit website", newTab: "opens in a new tab", noWebsite: "Website not supplied", noLocation: "Location not supplied",
    mapNote: "Larger, darker circles represent more companies matching the filters. Pins represent towns, not office addresses. A missing location in the directory defaults to Warsaw.",
    source: "Data from the Poppy Project directory. Check details directly on company websites.", missing: "Is your company missing?", add: "Let us know", mapCredit: "Map data"
  }
};

type PlaceFilter = "all" | "unknown" | FemtechCityId;
const normalize = (value: string) => value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l");
const companyCount = (count: number, language: PoppyLanguage) => {
  if (language === "en") return `${count} ${count === 1 ? "company" : "companies"}`;
  const noun = count === 1 ? "firma" : count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14) ? "firmy" : "firm";
  return `${count} ${noun}`;
};

export function FemtechExplorer({ language }: { language: PoppyLanguage }) {
  const c = copy[language];
  const [query, setQuery] = useState("");
  const [sector, setSector] = useState<FemtechSectorId | "all">("all");
  const [category, setCategory] = useState("all");
  const [place, setPlace] = useState<PlaceFilter>("all");
  const mapColor = reportReleaseEnabled && sector !== "all" ? femtechSectorColor(sector) : "#8b1a1a";
  const results = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const sectorLabel = (id: FemtechSectorId) => femtechSectors.find(item => item.id === id)!.label[language];

  const matches = useMemo(() => {
    const search = normalize(query.trim());
    return femtechCompanies.filter(company => {
      if (sector !== "all" && company.sectorId !== sector) return false;
      if (category !== "all" && company.categoryId !== category) return false;
      const healthArea = femtechSectors.find(item => item.id === company.sectorId)!.label;
      return !search || normalize([company.name, company.location?.pl, company.location?.en, healthArea.pl, healthArea.en].filter(Boolean).join(" ")).includes(search);
    }).sort((a, b) => a.name.localeCompare(b.name, language));
  }, [query, sector, category, language]);
  const cityCounts = new Map(polandCities.map(city => [city.id, matches.filter(company => company.cityId === city.id).length]));
  const unknownCount = matches.filter(company => company.cityId === null).length;
  const visibleCompanies = matches.filter(company =>
    place === "all" || (place === "unknown" ? company.cityId === null : company.cityId === place)
  );
  const locationLabel = place === "all" ? c.allCompanies : place === "unknown" ? c.unknown : polandCities.find(city => city.id === place)!.name[language];
  const hasFilters = query.trim() !== "" || sector !== "all" || category !== "all" || place !== "all";
  const cityTotal = new Set(femtechCompanies.map(company => company.cityId).filter(Boolean)).size;

  const reset = () => {
    setQuery(""); setSector("all"); setCategory("all"); setPlace("all");
    requestAnimationFrame(() => searchInput.current?.focus());
  };
  const choosePlace = (next: PlaceFilter, fromMap = false) => {
    setPlace(fromMap && place === next ? "all" : next);
    if (fromMap) requestAnimationFrame(() => {
      if (results.current) window.dispatchEvent(new CustomEvent("poppy-scroll-to", { detail: results.current }));
    });
  };

  const companyRow = (company: FemtechCompany) => {
    const details = <span className="pfe-company__copy">
      <span className="pfe-company__sector" style={reportReleaseEnabled ? { "--sector-color": femtechSectorColor(company.sectorId) } as CSSProperties : undefined}>{sectorLabel(company.sectorId)}</span>
      <span className="pfe-company__name">{company.name}</span>
      <span className="pfe-company__place">{company.location?.[language] ?? c.noLocation}</span>
      {company.assumedLocation && <span className="pfe-company__missing">{language === "pl" ? "Lokalizacja domyślna" : "Default location"}</span>}
      {!company.website && <span className="pfe-company__missing">{c.noWebsite}</span>}
    </span>;
    return <li key={company.id}>{company.website ?
      <a className="pfe-company" data-company-id={company.id} href={company.website} target="_blank" rel="noopener noreferrer" aria-label={`${c.website}: ${company.name} (${c.newTab})`}>
        {details}<span className="pfe-company__arrow" aria-hidden="true"><ArrowUpRight size={20} /></span>
      </a> :
      <div className="pfe-company pfe-company--unlinked" data-company-id={company.id}>{details}</div>
    }</li>;
  };

  return <section className={`pfe pp-section${reportReleaseEnabled ? " pfe--sector-colors pfe--compact" : ""}`} id="firmy" aria-labelledby="pfe-title" style={reportReleaseEnabled ? { "--pfe-map-color": mapColor } as CSSProperties : undefined}>
    <div className="pp-container">
      <div className="pfe-heading">
        <div><h2 id="pfe-title">{c.title}<br />{reportReleaseEnabled ? <span className="pfe-heading__accent">{c.titleAccent}</span> : <em>{c.titleAccent}</em>}</h2><p className="pfe-heading__intro">{c.intro}</p></div>
        <dl className="pfe-stats"><div><dd>{femtechCompanies.length}</dd><dt>{c.companies}</dt></div><div><dd>{cityTotal}</dd><dt>{c.cities}</dt></div></dl>
      </div>
      <div className="pfe-explorer">
        <div className="pfe-controls">
          <label className="pfe-search"><Search size={19} aria-hidden="true" /><span className="sr-only">{c.searchLabel}</span><input ref={searchInput} type="search" value={query} placeholder={c.search} onChange={event => setQuery(event.target.value)} /></label>
          <label className="pfe-select"><span className="pfe-select__sector-label">{c.sector}{reportReleaseEnabled && sector !== "all" && <i className="pfe-sector-swatch" aria-hidden="true" style={{ backgroundColor: mapColor }} />}</span><select value={sector} onChange={event => setSector(event.target.value as FemtechSectorId | "all")}><option value="all">{c.allSectors}</option>{femtechSectors.map(item => <option key={item.id} value={item.id}>{item.label[language]}</option>)}</select><ChevronDown size={15} aria-hidden="true" /></label>
          <label className="pfe-select"><span>{c.location}</span><select value={place} onChange={event => choosePlace(event.target.value as PlaceFilter)}><option value="all">{c.allPlaces}</option>{polandCities.map(city => <option value={city.id} key={city.id}>{city.name[language]} ({cityCounts.get(city.id) ?? 0})</option>)}{unknownCount > 0 && <option value="unknown">{c.unknown} ({unknownCount})</option>}</select><ChevronDown size={15} aria-hidden="true" /></label>
          <label className="pfe-select"><span>{language === "pl" ? "Kategoria" : "Category"}</span><select value={category} onChange={event => setCategory(event.target.value)}><option value="all">{language === "pl" ? "Wszystkie kategorie" : "All categories"}</option>{femtechCategories.map(item => <option key={item.id} value={item.id}>{item.label[language]}</option>)}</select><ChevronDown size={15} aria-hidden="true" /></label>
        </div>
        <div className={`pfe-workspace${hasFilters ? " is-exploring" : ""}`}>
          <div className="pfe-map-panel">
            <div className="pfe-map-heading"><span aria-hidden="true">N ↑</span></div>
            <div className="pfe-map" role="group" aria-label={c.mapLabel}>
              <svg className="pfe-map__outline" viewBox={polandMapViewBox} fill="none" aria-hidden="true" focusable="false">
                <defs><pattern id="pfe-grid" width="34" height="34" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="2.2" fill="currentColor" /></pattern></defs>
                <rect width="600" height="600" fill="url(#pfe-grid)" className="pfe-map__grid" />
                <path className="pfe-map__land" d={polandOutlinePath} />
              </svg>
              {polandCities.map(city => {
                const count = cityCounts.get(city.id) ?? 0;
                // Increase circle area with each additional company, retaining a readable minimum.
                const diameter = count ? Math.sqrt(24 ** 2 + (count - 1) * 72) : 18;
                // Fixed linear scale: 1 company = 10% red, 22 or more = 100%.
                // Mix only the fill so company counts and city labels remain readable.
                const intensity = reportReleaseEnabled
                  ? 10 + (Math.min(22, Math.max(1, count)) - 1) / 21 * 90
                  : count <= 1 ? 70 : count === 2 ? 76 : count <= 5 ? 84 : count <= 10 ? 92 : 100;
                return <button key={city.id} type="button" className={`pfe-pin${place === city.id ? " is-active" : ""}`} data-city={city.id} style={{ left: `${city.x / 6}%`, top: `${city.y / 6}%`, "--pin-size": `${diameter}px`, "--pin-heat": `${intensity}%`, "--pin-ink": reportReleaseEnabled ? femtechMarkerInk(mapColor, intensity) : intensity > 58 ? "var(--bone)" : "var(--poppy)", ...(reportReleaseEnabled ? { "--pin-active-ink": femtechMarkerInk(mapColor, 100) } : {}) } as CSSProperties} disabled={!count} aria-pressed={place === city.id} aria-controls="pfe-results" aria-label={`${c.cityButton} ${city.name[language]}: ${companyCount(count, language)}`} onClick={() => choosePlace(city.id, true)}><span className="pfe-pin__count">{count}</span><span className="pfe-pin__label">{city.name[language]}</span></button>;
              })}
            </div>
            <div className="pfe-map-footer">
              <span><i aria-hidden="true" />{companyCount(matches.length - unknownCount, language)} {language === "pl" ? "na mapie" : "on the map"}</span>
              {unknownCount > 0 && <div className="pfe-map-footer__filters">
                <button type="button" data-place="unknown" aria-pressed={place === "unknown"} onClick={() => choosePlace("unknown", true)}>{c.unknown}<span>{unknownCount}</span><ArrowRight size={15} aria-hidden="true" /></button>
              </div>}
            </div>
          </div>
          <div className="pfe-results-column"><div className="pfe-results" id="pfe-results" ref={results} role="region" aria-label={c.resultsRegion}>
            {(!reportReleaseEnabled || hasFilters) && <div className="pfe-results__header"><div><span>{locationLabel}</span>{!reportReleaseEnabled && <p aria-live="polite" aria-atomic="true">{companyCount(visibleCompanies.length, language)}</p>}</div>{hasFilters && <button type="button" className="pfe-clear" onClick={reset} aria-label={c.clear} title={c.clear}><X size={18} aria-hidden="true" /></button>}</div>}
            {reportReleaseEnabled && <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{companyCount(visibleCompanies.length, language)}</p>}
            {visibleCompanies.length ? <ul className="pfe-company-list" aria-label={c.results} data-lenis-prevent>{visibleCompanies.map(companyRow)}</ul> :
              <div className="pfe-empty"><Search size={28} aria-hidden="true" /><h3>{c.noResults}</h3><p>{c.noResultsBody}</p><button type="button" className="pp-text-link" onClick={reset}>{c.clear}<ArrowRight size={16} aria-hidden="true" /></button></div>}
          </div></div>
        </div>
        <div className="pfe-notes"><p>{c.mapNote}</p><p>{c.source}<span className="pfe-credit">{c.mapCredit}: <a href={polandMapAttribution.outline.url} target="_blank" rel="noopener noreferrer">{polandMapAttribution.outline.label}</a> · <a href={polandMapAttribution.cities.url} target="_blank" rel="noopener noreferrer">{polandMapAttribution.cities.label}</a> (<a href={polandMapAttribution.cities.licenseUrl} target="_blank" rel="noopener noreferrer">{polandMapAttribution.cities.license}</a>)</span></p></div>
      </div>
      <div className="pfe-submit"><span>{c.missing}</span><FluidLink href="#zglos-firme">{c.add}<ArrowUpRight size={18} aria-hidden="true" /></FluidLink></div>
    </div>
  </section>;
}
