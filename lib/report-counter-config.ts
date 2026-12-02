const configured = process.env.NEXT_PUBLIC_REPORT_COUNTER_URL?.trim();
const environment = process.env.NEXT_PUBLIC_SITE_ENV;
const approvedOrigin = environment === "staging" ? "https://poppy-report-counter-staging.joinpoppypl.workers.dev" :
  environment === "production" ? "https://poppy-report-counter.joinpoppypl.workers.dev" : null;

// Activation is explicit and limited to the Worker for this site's environment.
export const reportCounterBaseUrl = approvedOrigin && configured ? (() => {
  const url = new URL(configured);
  if (url.origin !== approvedOrigin || url.username || url.password || url.search || url.hash || !["", "/"].includes(url.pathname)) throw new Error("Invalid report counter URL");
  return url.origin;
})() : null;
