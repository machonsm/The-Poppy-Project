// The public measurement ID is configuration, never a credential. A staging
// build must not fall back to production counters if its test ID is missing.
export const isStaging = process.env.NEXT_PUBLIC_SITE_ENV === "staging";
const configuredId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim();
export const gaMeasurementId = configuredId && /^G-[A-Z0-9]+$/.test(configuredId) && !(isStaging && configuredId === "G-ECRT7MG1R3")
  ? configuredId
  : isStaging ? null : "G-ECRT7MG1R3";
export const goatCounterEnabled = !isStaging;

export function hasAnalyticsDebugParameter() {
  return typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("poppy_ga_debug") === "1";
}

export function analyticsDebugEnabled() {
  return isStaging || hasAnalyticsDebugParameter();
}
