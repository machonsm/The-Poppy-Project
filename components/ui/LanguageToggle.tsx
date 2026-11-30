"use client";

import { useRef } from "react";
import type { PoppyLanguage } from "@/components/PoppyChrome";
import "./language-toggle.css";

export function LanguageToggle({ language, onChange }: { language: PoppyLanguage; onChange: (language: PoppyLanguage) => void }) {
  const choices = useRef<(HTMLButtonElement | null)[]>([]);
  const languages = ["pl", "en"] as const;

  return <div className="pp-language-toggle">
      <div className="pp-language-toggle__choices" role="radiogroup" aria-label={language === "pl" ? "Język strony" : "Website language"} data-language={language}>
        <span className="pp-language-toggle__indicator" aria-hidden="true" />
        {languages.map((value, index) => <button key={value} ref={element => { choices.current[index] = element; }} type="button" role="radio"
          aria-checked={language === value} aria-label={value === "pl" ? "Polski" : "English"} lang={value} tabIndex={language === value ? 0 : -1}
          onClick={() => onChange(value)} onKeyDown={event => {
            if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
            event.preventDefault();
            const next = event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - index;
            onChange(languages[next]); choices.current[next]?.focus();
          }}>{value === "pl" ? "PL" : "ENG"}</button>)}
      </div>
  </div>;
}
