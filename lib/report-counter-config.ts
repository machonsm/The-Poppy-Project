import { isStaging } from "@/lib/analytics-config";

const configured = process.env.NEXT_PUBLIC_REPORT_COUNTER_URL?.trim();
const approvedOrigin = "https://poppy-report-counter-staging.joinpoppypl.workers.dev";

// Activation is an explicit staging-only build setting, after /health passes.
export const reportCounterBaseUrl = isStaging && configured ? (() => {
  const url = new URL(configured);
  if (url.origin !== approvedOrigin || url.username || url.password || url.search || url.hash || !["", "/"].includes(url.pathname)) throw new Error("Invalid staging report counter URL");
  return url.origin;
})() : null;
