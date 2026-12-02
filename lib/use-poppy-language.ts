"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { hasAnalyticsDebugParameter } from "@/lib/analytics-config";
import { languageFromPath, localizedPath, localizedRoute, type PoppyLanguage } from "@/lib/language-routes";
import { isSiteHome } from "@/lib/site-path";

const languageStorageKey = "poppy-language";

export function rememberPoppyLanguage(language: PoppyLanguage) {
  try {
    window.localStorage.setItem(languageStorageKey, language);
  } catch {
    // The target URL still selects the language when storage is unavailable.
  }
}

export function usePoppyLanguage(initialLanguage: PoppyLanguage = "pl") {
  const router = useRouter();
  const language = useSyncExternalStore<PoppyLanguage>(
    callback => {
      window.addEventListener("popstate", callback);
      return () => window.removeEventListener("popstate", callback);
    },
    (): PoppyLanguage => languageFromPath(window.location.pathname),
    (): PoppyLanguage => initialLanguage
  );

  useEffect(() => {
    document.documentElement.lang = language;
    if (hasAnalyticsDebugParameter()) return;
    // Both home URLs already identify their language. A shared link may reach
    // the page without its fragment, so the redirect must never depend on it.
    if (isSiteHome(window.location.pathname)) {
      rememberPoppyLanguage(language);
      return;
    }
    try {
      const savedLanguage = window.localStorage.getItem(languageStorageKey);
      if ((savedLanguage === "pl" || savedLanguage === "en") && savedLanguage !== language) {
        // A document redirect cannot be cancelled by another component's
        // filter/history update while the static site's target page loads.
        const targetPath = localizedPath(window.location.pathname, savedLanguage);
        window.location.replace(`${targetPath}${window.location.search}${window.location.hash}`);
      }
    } catch {
      // The language encoded in the URL remains authoritative when storage is unavailable.
    }
  }, [language]);

  const setLanguage = useCallback((nextLanguage: PoppyLanguage) => {
    document.documentElement.lang = nextLanguage;
    rememberPoppyLanguage(nextLanguage);
    const targetPath = localizedRoute(window.location.pathname, nextLanguage);
    const target = `${targetPath}${window.location.search}${window.location.hash}`;
    router.push(target);
  }, [router]);

  return [language, setLanguage] as const;
}
