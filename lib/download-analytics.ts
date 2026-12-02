import { hasAnalyticsConsent } from "@/lib/cookie-consent";
import { isStaging } from "@/lib/analytics-config";

// Deliberately separate our report event from GA's automatic file_download event.
// The document's language is explicit; it is not inferred from the page/browser.
export function trackDownloadClick(event: MouseEvent) {
  if (event.defaultPrevented || event.button !== 0 || !hasAnalyticsConsent()) return;
  const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[data-download-id]") : null;
  if (!link) return;
  const { downloadId, downloadKind, documentLanguage } = link.dataset;
  if (!downloadId || !/^[a-z0-9-]+$/.test(downloadId) ||
    (downloadKind !== "report" && downloadKind !== "map") ||
    (documentLanguage !== "pl" && documentLanguage !== "en")) return;
  const w = window as Window & { gtag?: (...args: unknown[]) => void };
  if (!w.gtag) return;
  const url = new URL(link.href, location.href);
  // Exclude query strings/fragments from analytics, including any access tokens.
  url.search = "";
  url.hash = "";
  w.gtag("event", downloadKind === "report" ? "report_download" : "map_download", {
    ...(isStaging ? { debug_mode: true } : {}),
    resource_id: downloadId,
    document_language: documentLanguage,
    download_placement: link.dataset.downloadPlacement || "unspecified",
    file_name: link.dataset.downloadFilename || link.download || url.pathname.split("/").pop(),
    link_url: url.href,
    transport_type: "beacon"
  });
}
