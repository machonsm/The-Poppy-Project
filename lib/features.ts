/**
 * Temporarily hidden sections stay implemented and can be restored by changing
 * the matching flag to true.
 */
export const siteFeatures = {
  mapDownload: true,
  companyMap: true,
  homeInstagram: false
} as const;

export const reportReleaseEnabled = process.env.NEXT_PUBLIC_SITE_ENV === "staging" ||
  process.env.NEXT_PUBLIC_SITE_ENV === "production";

export const interactiveMapSectionId = reportReleaseEnabled ? "mapa" : "firmy";
